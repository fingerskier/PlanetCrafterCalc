// Normalize raw data JSON into the shape the engine expects.
import { OUTPUT_STATS } from './model.js'

export const CATEGORY_ORDER = ['energy', 'heat', 'oxygen', 'pressure', 'biomass', 'base']
export const CATEGORY_LABEL = {
  energy: 'Power', heat: 'Heat', oxygen: 'Oxygen', pressure: 'Pressure', biomass: 'Biomass', base: 'Base & industry',
}

export function buildCatalog({ stats, machines, modifiers, stages }) {
  const ms = machines.machines.map(m => ({
    id: m.id,
    name: m.name,
    category: CATEGORY_ORDER.includes(m.category) ? m.category : 'base',
    tier: m.tier ?? null,
    energy: m.energy ?? 0,
    energyKnown: m.energy != null,
    out: Object.fromEntries(OUTPUT_STATS.map(s => [s, m.out?.[s] ?? 0])),
    unlock: m.unlock ?? null,
    notes: m.notes ?? '',
    sources: m.sources ?? [],
    confidence: m.confidence ?? 'low',
  }))
  const ids = new Set()
  for (const m of ms) {
    if (ids.has(m.id)) throw new Error(`duplicate machine id ${m.id}`)
    ids.add(m.id)
  }
  return {
    meta: machines.meta ?? {},
    stats: stats.stats,
    tiRule: stats.tiRule,
    machines: ms,
    byId: Object.fromEntries(ms.map(m => [m.id, m])),
    modifiers: modifiers.modifiers ?? [],
    stages: [...stages.stages].sort((a, b) => a.threshold - b.threshold),
  }
}
