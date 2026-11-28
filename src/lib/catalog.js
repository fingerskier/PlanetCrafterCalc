// Normalize raw data JSON into the shape the engine expects.
import { OUTPUT_STATS } from './model.js'

export const CATEGORY_ORDER = ['energy', 'heat', 'oxygen', 'pressure', 'biomass', 'purification', 'base']
export const CATEGORY_LABEL = {
  energy: 'Power', heat: 'Heat', oxygen: 'Oxygen', pressure: 'Pressure', biomass: 'Biomass',
  purification: 'Purification (Toxicity)', base: 'Base & industry',
}

/**
 * true / false for world-unit unlocks; null when it depends on a blueprint, the system Ti,
 * or a threshold that only applies on another planet (blueprint home).
 */
export function isUnlocked(m, world, planetId) {
  const r = m.unlockReq
  if (!r) return null
  if (r.planet && r.planet !== planetId) return null
  if (r.stat) return (world[r.stat] ?? 0) >= r.value
  return null
}

/** Stats a machine's × multipliers can apply to (its outputs, or energy for generators). */
export function boostableStats(m) {
  if (m.energy > 0) return ['energy']
  return OUTPUT_STATS.filter(s => m.out[s])
}

/** Can this machine be built on the planet? (game prefabs restrict some machines to/from planets) */
export function availableOn(m, planetId) {
  const p = m.planets
  if (!p) return true
  if (p.only?.length && !p.only.includes(planetId)) return false
  return !p.not?.includes(planetId)
}

export function buildCatalog({ stats, machines, modifiers, planets, contents }) {
  const ms = machines.machines.map(m => ({
    id: m.id,
    name: m.name,
    category: CATEGORY_ORDER.includes(m.category) ? m.category : 'base',
    energy: m.energy ?? 0,
    out: Object.fromEntries(OUTPUT_STATS.map(s => [s, m.out?.[s] ?? 0])),
    unlock: m.unlock ?? null,
    unlockReq: m.unlockReq ?? null,
    planets: m.planets ?? null,
    slots: m.slots ?? null,
    notes: m.notes ?? '',
    sources: m.sources ?? [],
    confidence: m.confidence ?? 'low',
  }))
  const ids = new Set()
  for (const m of ms) {
    if (ids.has(m.id)) throw new Error(`duplicate machine id ${m.id}`)
    ids.add(m.id)
  }
  const ps = planets.planets.map(p => ({ ...p, stages: [...p.stages].sort((a, b) => a.threshold - b.threshold) }))
  return {
    meta: machines.meta ?? {},
    stats: stats.stats,
    tiRule: stats.tiRule,
    energyRule: stats.energyRule,
    machines: ms,
    byId: Object.fromEntries(ms.map(m => [m.id, m])),
    modifiers: modifiers.modifiers ?? [],
    fuseNotes: modifiers.fuseNotes ?? '',
    contents: contents?.items ?? [],
    contentsSource: contents?.source ?? null,
    planets: ps,
    planet: id => ps.find(p => p.id === id) ?? ps[0],
  }
}
