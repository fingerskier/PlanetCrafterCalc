// View-model: everything both layouts render, computed once per state change.
import { applyOverrides, computeTotals, derive, stageEtas, nextStage, planDelta, machinesNeeded, generatorsNeeded } from '../lib/model.js'

export function viewModel(state, catalog) {
  const machines = applyOverrides(catalog.machines, state.overrides)
  const byId = Object.fromEntries(machines.map(m => [m.id, m]))
  const opts = mods => ({
    tiRule: catalog.tiRule,
    modDefs: catalog.modifiers,
    modCounts: mods,
    globalFactor: state.settings.globalFactor,
    haltWhenUnpowered: state.settings.haltWhenUnpowered,
  })
  const now = computeTotals(machines, state.current, opts(state.modsCurrent))
  const plan = computeTotals(machines, state.planned, opts(state.modsPlanned))
  const world = derive(state.world, catalog.tiRule)
  const etasNow = stageEtas(catalog.stages, world, now.rates)
  const etasPlan = stageEtas(catalog.stages, world, plan.rates)
  const delta = planDelta(state.current, state.planned)

  const target = catalog.stages.find(s => s.id === state.settings.targetStage) ?? nextStage(etasPlan) ?? null
  const generators = machines.filter(m => m.category === 'energy' && m.energy > 0)
  const energyFix = generators.map(g => ({ machine: g, count: generatorsNeeded(plan.energy.net, g) }))

  let solver = null
  if (target) {
    const seconds = Math.max(1, state.settings.targetHours * 3600)
    const candidates = machines.filter(m => {
      const c = derive(m.out, catalog.tiRule)[target.stat]
      return c > 0
    })
    solver = {
      target,
      seconds,
      rows: candidates.map(m => ({
        machine: m,
        need: machinesNeeded({
          machine: m, stat: target.stat, target: target.threshold, seconds,
          current: world[target.stat] ?? 0, rate: plan.rates[target.stat] ?? 0,
          tiRule: catalog.tiRule, mult: plan.multipliers,
        }),
      })).filter(r => r.need).sort((a, b) => a.need.count - b.need.count || a.need.energy - b.need.energy),
    }
  }

  return { machines, byId, now, plan, world, etasNow, etasPlan, nextNow: nextStage(etasNow), nextPlan: nextStage(etasPlan), delta, target, energyFix, solver }
}
