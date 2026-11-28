import { describe, it, expect } from 'vitest'
import {
  computeTotals, derive, statMultipliers, timeTo, stageEtas, nextStage,
  machinesNeeded, generatorsNeeded, planDelta, applyOverrides, project,
} from '../../src/lib/model.js'

// Fixture data — deliberately not the shipped catalog.
const M = [
  { id: 'gen', name: 'Gen', energy: 10, out: {} },
  { id: 'heater', name: 'Heater', energy: -4, out: { heat: 5 } },
  { id: 'tube', name: 'Tube', energy: -3, out: { oxygen: 2, plants: 1 } },
  { id: 'free', name: 'Free spreader', energy: 0, out: { plants: 7 } },
]
const TI = { weights: { oxygen: 1, heat: 1, pressure: 1, biomass: 1 } }

describe('derive', () => {
  it('sums biomass and Ti', () => {
    const d = derive({ oxygen: 1, heat: 2, pressure: 3, plants: 4, insects: 5, animals: 6 }, TI)
    expect(d.biomass).toBe(15)
    expect(d.ti).toBe(21)
  })
  it('respects weights', () => {
    expect(derive({ oxygen: 10, heat: 10 }, { weights: { oxygen: 2, heat: 0 } }).ti).toBe(20)
  })
})

describe('computeTotals', () => {
  it('balances energy and rates when powered', () => {
    const r = computeTotals(M, { gen: 1, heater: 1, tube: 2 }, { tiRule: TI })
    expect(r.energy).toEqual({ produced: 10, consumed: 10, net: 0, powered: true })
    expect(r.rates.heat).toBe(5)
    expect(r.rates.oxygen).toBe(4)
    expect(r.rates.ti).toBe(5 + 4 + 2)
  })
  it('halts consumers on deficit but keeps zero-energy machines', () => {
    const r = computeTotals(M, { gen: 1, heater: 2, tube: 1, free: 1 }, { tiRule: TI })
    expect(r.energy.net).toBe(-1)
    expect(r.energy.powered).toBe(false)
    expect(r.rates.heat).toBe(0)
    expect(r.rates.plants).toBe(7)
    expect(r.rawRates.heat).toBe(10)
  })
  it('can ignore deficit', () => {
    const r = computeTotals(M, { heater: 1 }, { tiRule: TI, haltWhenUnpowered: false })
    expect(r.rates.heat).toBe(5)
  })
  it('applies multipliers', () => {
    const r = computeTotals(M, { gen: 1, heater: 1 }, {
      tiRule: TI, modDefs: [{ id: 'f', stats: ['heat'], mode: 'additivePercent', value: 10 }], modCounts: { f: 3 }, globalFactor: 2,
    })
    expect(r.rates.heat).toBeCloseTo(5 * 1.3 * 2)
  })
  it('ignores zero and missing counts', () => {
    expect(computeTotals(M, { heater: 0 }, { tiRule: TI }).rows).toHaveLength(0)
  })
})

describe('statMultipliers', () => {
  it('compounds multiplicative mods', () => {
    const m = statMultipliers([{ id: 'r', stats: ['oxygen'], mode: 'multiplicative', value: 100 }], { r: 2 })
    expect(m.oxygen).toBe(4)
    expect(m.heat).toBe(1)
  })
  it('skips mods with null value', () => {
    expect(statMultipliers([{ id: 'x', stats: ['heat'], value: null }], { x: 5 }).heat).toBe(1)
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
})

describe('solvers', () => {
  it('machinesNeeded rounds up and reports energy', () => {
    const r = machinesNeeded({ machine: M[1], stat: 'ti', target: 1000, seconds: 10, current: 0, rate: 0, tiRule: TI })
    expect(r.count).toBe(20)
    expect(r.energy).toBe(-80)
  })
  it('machinesNeeded returns 0 when already fast enough, null when machine cannot help', () => {
    expect(machinesNeeded({ machine: M[1], stat: 'heat', target: 10, seconds: 10, current: 0, rate: 5 }).count).toBe(0)
    expect(machinesNeeded({ machine: M[0], stat: 'heat', target: 10, seconds: 10, current: 0, rate: 0 })).toBeNull()
  })
  it('generatorsNeeded', () => {
    expect(generatorsNeeded(-25, M[0])).toBe(3)
    expect(generatorsNeeded(5, M[0])).toBe(0)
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
    expect(h.out.heat).toBe(1)
    expect(h.overridden).toBe(true)
  })
  it('project advances world linearly', () => {
    const p = project({ heat: 1, oxygen: 0 }, { heat: 2, oxygen: 1 }, 10, TI)
    expect(p.heat).toBe(21)
    expect(p.ti).toBe(31)
  })
})
