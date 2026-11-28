import { describe, it, expect } from 'vitest'
import stats from '../../src/data/stats.json'
import machines from '../../src/data/machines.json'
import modifiers from '../../src/data/modifiers.json'
import planets from '../../src/data/planets.json'
import { buildCatalog, isUnlocked, boostableStats } from '../../src/lib/catalog.js'
import { OUTPUT_STATS, computeTotals } from '../../src/lib/model.js'
import { unlockText } from '../../scripts/import-game-data.mjs'

const cat = buildCatalog({ stats, machines, modifiers, planets })

describe('shipped data', () => {
  it('builds a catalog with unique ids and sources everywhere', () => {
    expect(cat.machines.length).toBeGreaterThan(100)
    for (const m of cat.machines) {
      expect(m.sources.length, m.id).toBeGreaterThan(0)
      expect(['high', 'medium', 'low']).toContain(m.confidence)
      for (const k of Object.keys(machines.machines.find(x => x.id === m.id).out)) expect(OUTPUT_STATS).toContain(k)
    }
  })
  it('spot-checks game-file values', () => {
    const b = cat.byId
    expect([b.Heater1.energy, b.Heater1.out.heat]).toEqual([-1, 0.3])
    expect([b.Heater5.energy, b.Heater5.out.heat, b.Heater5.out.pressure]).toEqual([-360.5, 4530, 280])
    expect([b.Vegetube1.energy, b.Vegetube1.out.oxygen]).toEqual([-0.35, 0.15])
    expect([b.Drill0.energy, b.Drill0.out.pressure]).toEqual([-0.5, 0.2])
    expect(b.EnergyGenerator6.energy).toBe(1485)
    expect(b.TreeSpreader2.out.oxygen).toBe(7750)
  })
  it('every stat has an ascending ×1000 ladder starting at the base unit', () => {
    for (const [k, s] of Object.entries(cat.stats)) {
      expect(s.ladder[0].factor, k).toBe(1)
      s.ladder.forEach((l, i) => expect(l.factor).toBe(1000 ** i))
    }
    // label counts from the game's WorldUnit tables
    const n = Object.fromEntries(Object.entries(cat.stats).map(([k, s]) => [k, s.ladder.length]))
    expect(n).toEqual({ ti: 11, oxygen: 4, heat: 4, pressure: 4, biomass: 7, plants: 6, insects: 6, animals: 6, purification: 8 })
  })
  it('planet stages are Ti thresholds in ascending order with unique ids', () => {
    for (const p of cat.planets) {
      const ids = p.stages.map(s => s.id)
      expect(new Set(ids).size, p.id).toBe(ids.length)
      p.stages.forEach((s, i) => { expect(s.stat).toBe('ti'); if (i) expect(s.threshold).toBeGreaterThan(p.stages[i - 1].threshold) })
    }
  })
  it('modifiers reference real stats', () => {
    for (const d of cat.modifiers) for (const s of d.stats) expect(OUTPUT_STATS).toContain(s)
  })
  it('a starter base is powered and terraforms', () => {
    const r = computeTotals(cat.machines, { EnergyGenerator1: 3, Heater1: 1, Vegetube1: 1, Drill0: 1 }, { tiRule: cat.tiRule, energyRule: cat.energyRule })
    expect(r.energy.powered).toBe(true)
    expect(r.rates.ti).toBeCloseTo(0.3 + 0.15 + 0.2)
  })
})

describe('unlocks', () => {
  it('blueprints from another planet are unknown elsewhere, threshold-checked at home', () => {
    const b = cat.byId
    expect(isUnlocked(b.Heater1, {}, 'prime')).toBe(true)
    expect(isUnlocked(b.Heater2, { oxygen: 0 }, 'prime')).toBe(false)
    expect(isUnlocked(b.WindTurbine1, {}, 'prime')).toBe(null)
    expect(isUnlocked(b.WindTurbine1, {}, 'aqualis')).toBe(true)
    expect(isUnlocked(b.Fireplace, {}, 'prime')).toBe(null)
  })
  it('boostable stats follow outputs', () => {
    expect(boostableStats(cat.byId.Heater5)).toEqual(['heat', 'pressure'])
    expect(boostableStats(cat.byId.EnergyGenerator1)).toEqual(['energy'])
  })
})

describe('importer', () => {
  it('formats unlocks', () => {
    expect(unlockText('Terraformation', 0)).toBe('start')
    expect(unlockText('Null', 0)).toBe('blueprint / microchip')
    expect(unlockText('Oxygen', 1850)).toBe('Oxygen 1.85 ppt')
    expect(unlockText('Heat', 1.85e9)).toBe('Heat 1.85 mK')
    expect(unlockText('Terraformation', 2.5e9)).toBe('Terraformation 2.5 GTi')
  })
})
