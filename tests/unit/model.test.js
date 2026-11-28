import { describe, it, expect } from 'vitest'
import {
  computeTotals, derive, rocketMultipliers, machineMult, timeTo, stageEtas, nextStage,
  machinesNeeded, generatorsNeeded, planDelta, applyOverrides, project, machineContribution,
} from '../../src/lib/model.js'

// Fixture data — deliberately not the shipped catalog.
const M = [
  { id: 'gen', name: 'Gen', energy: 10, out: {}, boostStat: 'energy' },
  { id: 'heater', name: 'Heater', energy: -4, out: { heat: 5, pressure: 1 }, boostStat: 'heat' },
  { id: 'tube', name: 'Tube', energy: -3, out: { oxygen: 2, plants: 1 }, boostStat: 'oxygen' },
  { id: 'pot', name: 'Pot', energy: 0, out: { oxygen: 7, plants: 7 }, boostStat: 'oxygen' },
  { id: 'farm', name: 'Farm', energy: -1, out: { insects: 3 }, boostStat: 'insects' },
  { id: 'purifier', name: 'Purifier', energy: -1, out: { purification: 4 }, boostStat: 'purification' },
]
const TI = { weights: { oxygen: 1, heat: 1, pressure: 1, biomass: 1, purification: 1 } }
const ROCKETS = [
  { id: 'o1', stats: ['oxygen'], value: 10 },
  { id: 'o2', stats: ['oxygen'], value: 60 },
  { id: 'x', stats: ['heat'], value: null },
]

describe('derive', () => {
  it('sums biomass and Ti; purification only when included', () => {
    const s = { oxygen: 1, heat: 2, pressure: 3, plants: 4, insects: 5, animals: 6, purification: 100 }
    expect(derive(s, TI).biomass).toBe(15)
    expect(derive(s, TI).ti).toBe(21)
    expect(derive(s, TI, { includePurification: true }).ti).toBe(121)
  })
})

describe('rocketMultipliers', () => {
  it('sums rockets of a stat and replaces ×1 (not 1+…)', () => {
    const m = rocketMultipliers(ROCKETS, { o1: 2, o2: 1 })
    expect(m.oxygen).toBe(80)
    expect(m.heat).toBe(1)
  })
  it('ignores unknown values and zero counts', () => {
    expect(rocketMultipliers(ROCKETS, { x: 3, o1: 0 }).heat).toBe(1)
    expect(rocketMultipliers(ROCKETS, { x: 3, o1: 0 }).oxygen).toBe(1)
  })
})

describe('machineMult', () => {
  it('is per stat and only when > 0', () => {
    expect(machineMult(M[1], 'heat', { heater: { heat: 5 } })).toBe(5)
    expect(machineMult(M[1], 'pressure', { heater: { heat: 5 } })).toBe(1)
    expect(machineMult(M[1], 'pressure', { heater: { pressure: 5 } })).toBe(5)
    expect(machineMult(M[1], 'heat', { heater: { heat: 0 } })).toBe(0)
    expect(machineMult(M[1], 'heat', { heater: { heat: -2 } })).toBe(1)
    expect(machineMult(M[1], 'heat', {})).toBe(1)
  })
})

describe('computeTotals', () => {
  it('needs a strict surplus: exactly balanced is unpowered', () => {
    const r = computeTotals(M, { gen: 1, heater: 1, tube: 2 }, { tiRule: TI })
    expect(r.energy.net).toBe(0)
    expect(r.energy.powered).toBe(false)
    expect(r.rates.heat).toBe(0)
    expect(r.potentialRates.heat).toBe(5)
  })
  it('float noise around zero counts as balanced', () => {
    const ms = [{ id: 'w', energy: 1.2, out: {} }, { id: 'a', energy: -1, out: {} }, { id: 'b', energy: -0.3, out: {} }]
    const r = computeTotals(ms, { w: 3, a: 3, b: 2 }, {})
    expect(r.energy.net).toBe(0)
  })
  it('powered: rates flow, Ti sums', () => {
    const r = computeTotals(M, { gen: 2, heater: 1, tube: 2 }, { tiRule: TI })
    expect(r.energy).toEqual({ produced: 20, consumed: 10, net: 10, powered: true })
    expect(r.rates.heat).toBe(5)
    expect(r.rates.oxygen).toBe(4)
    expect(r.rates.ti).toBe(5 + 1 + 4 + 2)
  })
  it('cutoff zeroes O2/heat/pressure everywhere (even zero-energy pots) but not biomass', () => {
    const r = computeTotals(M, { heater: 1, pot: 1, farm: 1 }, { tiRule: TI })
    expect(r.energy.powered).toBe(false)
    expect(r.rates.oxygen).toBe(0)
    expect(r.rates.heat).toBe(0)
    expect(r.rates.plants).toBe(7)
    expect(r.rates.insects).toBe(3)
  })
  it('halt=false ignores the cutoff', () => {
    expect(computeTotals(M, { heater: 1 }, { tiRule: TI, halt: false }).rates.heat).toBe(5)
  })
  it('applies M, pace and rockets; M boosts only its stat; pace never scales energy', () => {
    const r = computeTotals(M, { gen: 1, tube: 1 }, {
      tiRule: TI, boosts: { tube: { oxygen: 5 }, gen: { energy: 2 } }, pace: 2, rocketDefs: ROCKETS, rocketCounts: { o1: 1 },
    })
    expect(r.energy.produced).toBe(20)
    expect(r.rates.oxygen).toBe(2 * 2 * 5 * 10)
    expect(r.rates.plants).toBe(1 * 2)
  })
  it('×0 models an empty machine: still draws power, produces nothing', () => {
    const r = computeTotals(M, { gen: 1, tube: 1 }, { tiRule: TI, boosts: { tube: { oxygen: 0 } } })
    expect(r.energy.consumed).toBe(3)
    expect(r.rates.oxygen).toBe(0)
    expect(r.rates.plants).toBe(1)
  })
  it('a pressure fuse on a heater boosts pressure only', () => {
    const r = computeTotals(M, { gen: 1, heater: 1 }, { tiRule: TI, boosts: { heater: { pressure: 5 } } })
    expect(r.rates.heat).toBe(5)
    expect(r.rates.pressure).toBe(5)
  })
  it('rockets multiply only the increase, not negative outputs', () => {
    const ms = [{ id: 'g', energy: 10, out: {} }, { id: 'a', energy: -1, out: { oxygen: 10 } }, { id: 'b', energy: -1, out: { oxygen: -5 } }]
    const r = computeTotals(ms, { g: 1, a: 1, b: 1 }, { tiRule: TI, rocketDefs: ROCKETS, rocketCounts: { o1: 1 } })
    expect(r.rates.oxygen).toBe(95)
  })
  it('purification joins Ti as soon as it is being produced', () => {
    const r = computeTotals(M, { gen: 1, purifier: 1 }, { tiRule: TI })
    expect(r.rates.purification).toBe(4)
    expect(r.rates.ti).toBe(4)
  })
  it('power factor scales consumption only', () => {
    const r = computeTotals(M, { gen: 1, heater: 1 }, { powerFactor: 2 })
    expect(r.energy.consumed).toBe(8)
    expect(r.energy.produced).toBe(10)
  })
  it('ignores zero/negative/missing counts', () => {
    expect(computeTotals(M, { heater: 0, tube: -2 }, { tiRule: TI }).rows).toHaveLength(0)
  })
})

describe('time & stages', () => {
  it('timeTo handles reached, stalled, and normal', () => {
    expect(timeTo(10, 5, 1)).toBe(0)
    expect(timeTo(0, 5, 0)).toBe(Infinity)
    expect(timeTo(0, 10, 2)).toBe(5)
  })
  it('stageEtas and nextStage', () => {
    const st = [{ id: 'a', stat: 'ti', threshold: 100 }, { id: 'b', stat: 'ti', threshold: 1000 }, { id: 'z', stat: 'ti', threshold: 1 }]
    const e = stageEtas(st, { ti: 50 }, { ti: 10 })
    expect(e.find(x => x.id === 'z').reached).toBe(true)
    expect(nextStage(e).id).toBe('a')
    expect(nextStage(e).seconds).toBe(5)
  })
  it('nextStage with zero rate still returns the lowest unreached stage', () => {
    const e = stageEtas([{ id: 'b', stat: 'ti', threshold: 1000 }, { id: 'a', stat: 'ti', threshold: 100 }], { ti: 0 }, { ti: 0 })
    expect(nextStage(e).id).toBe('a')
  })
})

describe('solvers', () => {
  it('machineContribution includes pace, M and rockets', () => {
    expect(machineContribution(M[2], 'ti', { tiRule: TI, pace: 2, boosts: { tube: { oxygen: 3 } }, mult: { oxygen: 10 } })).toBe(2 * 2 * 3 * 10 + 1 * 2)
  })
  it('machinesNeeded rounds up and reports energy', () => {
    const r = machinesNeeded({ machine: M[1], stat: 'ti', target: 1200, seconds: 10, current: 0, rate: 0, tiRule: TI })
    expect(r.count).toBe(20)
    expect(r.energy).toBe(-80)
  })
  it('machinesNeeded: exact division does not over-round', () => {
    expect(machinesNeeded({ machine: M[1], stat: 'heat', target: 100, seconds: 10, current: 0, rate: 0 }).count).toBe(2)
  })
  it('machinesNeeded returns 0 when fast enough, null when machine cannot help', () => {
    expect(machinesNeeded({ machine: M[1], stat: 'heat', target: 10, seconds: 10, current: 0, rate: 5 }).count).toBe(0)
    expect(machinesNeeded({ machine: M[0], stat: 'heat', target: 10, seconds: 10, current: 0, rate: 0 })).toBeNull()
  })
  it('generatorsNeeded restores a strict surplus', () => {
    expect(generatorsNeeded(-25, M[0])).toBe(3)
    expect(generatorsNeeded(-20, M[0])).toBe(3)
    expect(generatorsNeeded(0, M[0])).toBe(1)
    expect(generatorsNeeded(5, M[0])).toBe(0)
    expect(generatorsNeeded(-20, M[0], 2)).toBe(2)
    // 6 × 0.35 + 0.3 sums to 2.3999999999999995; 2 turbines (2.4) would land exactly on balance
    const ms = [{ id: 'v', energy: -0.35, out: {} }, { id: 'l', energy: -0.3, out: {} }]
    const net = computeTotals(ms, { v: 6, l: 1 }).energy.net
    const k = generatorsNeeded(net, { energy: 1.2 })
    expect(k).toBe(3)
    expect(computeTotals([...ms, { id: 'w', energy: 1.2, out: {} }], { v: 6, l: 1, w: k }).energy.powered).toBe(true)
    expect(generatorsNeeded(-5, M[1])).toBeNull()
  })
})

describe('plan & overrides', () => {
  it('planDelta lists non-zero differences', () => {
    expect(planDelta({ a: 1, b: 2 }, { a: 3, b: 2, c: 1 })).toEqual({ a: 2, c: 1 })
  })
  it('applyOverrides merges energy and outputs', () => {
    const [h] = applyOverrides([M[1]], { heater: { energy: -9, out: { heat: 1 } } })
    expect(h.energy).toBe(-9)
    expect(h.out).toEqual({ heat: 1, pressure: 1 })
    expect(h.overridden).toBe(true)
  })
  it('project advances world linearly', () => {
    const p = project({ heat: 1, oxygen: 0 }, { heat: 2, oxygen: 1 }, 10, TI)
    expect(p.heat).toBe(21)
    expect(p.ti).toBe(31)
  })
})
