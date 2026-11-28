// View-model: everything both layouts render, computed once per state change.
import { isUnlocked } from '../lib/catalog.js'
import { EPS } from '../lib/model.js'
import { applyOverrides, computeTotals, derive, stageEtas, nextStage, planDelta, machinesNeeded, generatorsNeeded } from '../lib/model.js'

export function viewModel(state, catalog) {
  const st = state.settings
  const planet = catalog.planet(st.planet)
  const machines = applyOverrides(catalog.machines, state.overrides)
    .filter(m => planet.purification || m.category !== 'purification')
  const includePurification = planet.purification && state.world.purification > 0
  const rocketDefs = catalog.modifiers.map(d => (state.rocketValues[d.id] > 0 ? { ...d, value: state.rocketValues[d.id], overridden: true } : d))
  const opts = (mods, boosts) => ({
    tiRule: catalog.tiRule, energyRule: catalog.energyRule, boosts,
    rocketDefs, rocketCounts: mods,
    pace: st.globalFactor, powerFactor: st.powerFactor, halt: st.haltWhenUnpowered, includePurification,
  })
  const now = computeTotals(machines, state.current, opts(state.modsCurrent, state.boostCurrent))
  const plan = computeTotals(machines, state.planned, opts(state.modsPlanned, state.boostPlanned))
  const world = derive(state.world, catalog.tiRule, { includePurification })

  const stages = [...planet.stages]
  if (st.customTargetTi > 0) stages.push({ id: 'custom', name: 'Custom target', stat: 'ti', threshold: st.customTargetTi, confidence: 'high' })
  stages.sort((a, b) => a.threshold - b.threshold)
  const etasNow = stageEtas(stages, world, now.rates)
  const etasPlan = stageEtas(stages, world, plan.rates)
  const delta = planDelta(state.current, state.planned)

  const chosen = stages.find(s => s.id === st.targetStage)
  const target = (chosen && world[chosen.stat] < chosen.threshold ? chosen : null) ?? nextStage(etasPlan)
  const generators = machines.filter(m => m.energy > 0)
  const energyFix = generators
    .map(g => ({ machine: g, count: generatorsNeeded(plan.energy.net, g, state.boostPlanned[g.id]?.energy), unlocked: isUnlocked(g, world, planet.id) }))
    .filter(f => f.count && f.unlocked !== false)
    .sort((a, b) => a.count - b.count)

  let solver = null
  if (target) {
    const seconds = Math.max(1, st.targetHours * 3600)
    const ctx = { tiRule: catalog.tiRule, mult: plan.multipliers, boosts: state.boostPlanned, pace: st.globalFactor, powerFactor: st.powerFactor, includePurification: planet.purification }
    const base = plan.potentialRates[target.stat] ?? 0 // assume the plan is powered; energy is reported separately
    const current = world[target.stat] ?? 0
    const needRate = Math.max(0, (target.threshold - current) / seconds)
    solver = {
      target, seconds, needRate, onTrack: base >= needRate,
      onlyUnlocked: st.solverUnlockedOnly,
      rows: base >= needRate ? [] : machines.filter(m => !st.solverUnlockedOnly || isUnlocked(m, world, planet.id) === true).map(m => {
        const need = machinesNeeded({ machine: m, stat: target.stat, target: target.threshold, seconds, current, rate: base, ...ctx })
        if (!need || !need.count) return null
        const netAfter = plan.energy.net + need.energy
        return { machine: m, need, netAfter, powered: netAfter >= EPS }
      }).filter(Boolean).sort((a, b) => b.powered - a.powered || a.need.count - b.need.count || b.need.energy - a.need.energy),
    }
  }

  const locked = Object.fromEntries(machines.map(m => [m.id, isUnlocked(m, world, planet.id)]))
  return { planet, machines, locked, rocketDefs, now, plan, world, includePurification, etasNow, etasPlan, nextNow: nextStage(etasNow), nextPlan: nextStage(etasPlan), delta, target, chosenTarget: chosen?.id ?? null, energyFix, solver }
}
