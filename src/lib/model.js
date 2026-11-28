// Pure calculation engine. No DOM, no storage. All stat values in base units (per second for rates).
// Game rules (see docs/DATA.md for sources):
//  - machine output   = base × pace × M[stat] (M = per-stat seed/larva/fuse multiplier, replaces ×1)
//  - planet increase  = Σ positive machine output × R + Σ negative output (R = Σ rockets for that stat, or 1)
//  - energy           = Σ generator output × M; machines run only if production > consumption
//  - on power cutoff  = oxygen, heat, pressure, purification generation drop to 0 planet-wide
//  - Ti               = O2 + Heat + Pressure + Biomass (+ Purification once world purification > 0)

export const OUTPUT_STATS = ['oxygen', 'heat', 'pressure', 'plants', 'insects', 'animals', 'purification']
export const DERIVED_STATS = ['biomass', 'ti']
export const ALL_STATS = [...OUTPUT_STATS, ...DERIVED_STATS]
export const EPS = 1e-6 // kW; game sums floats, so treat |net| below this as exactly balanced

/** Merge user overrides ({[machineId]: {energy?, out?:{stat:n}}}) onto catalog machines. */
export function applyOverrides(machines, overrides = {}) {
  return machines.map(m => {
    const o = overrides[m.id]
    if (!o) return m
    return { ...m, energy: o.energy ?? m.energy, out: { ...m.out, ...(o.out ?? {}) }, overridden: true }
  })
}

/**
 * Biomass and Ti from output stats.
 * opts.includePurification: add purification to Ti (game does this once world purification > 0).
 */
export function derive(stats, tiRule, { includePurification = false } = {}) {
  const biomass = (stats.plants ?? 0) + (stats.insects ?? 0) + (stats.animals ?? 0)
  const w = tiRule?.weights ?? { oxygen: 1, heat: 1, pressure: 1, biomass: 1, purification: 1 }
  let ti = (w.oxygen ?? 0) * (stats.oxygen ?? 0) + (w.heat ?? 0) * (stats.heat ?? 0) +
    (w.pressure ?? 0) * (stats.pressure ?? 0) + (w.biomass ?? 0) * biomass
  if (includePurification) ti += (w.purification ?? 0) * (stats.purification ?? 0)
  return { ...stats, biomass, ti }
}

/** Planet-wide multiplier per stat from launched rockets: Σ(count × value), or 1 when none. */
export function rocketMultipliers(defs = [], counts = {}) {
  const sum = Object.fromEntries(OUTPUT_STATS.map(s => [s, 0]))
  for (const d of defs) {
    const n = Number(counts[d.id] ?? 0)
    if (!n || d.value == null) continue
    for (const s of d.stats) if (s in sum) sum[s] += d.value * n
  }
  return Object.fromEntries(OUTPUT_STATS.map(s => [s, sum[s] > 0 ? sum[s] : 1]))
}

/**
 * Per-machine multiplier M for one stat; boosts = {machineId: {stat: M}}.
 * Absent = ×1. An explicit 0 models an empty machine (e.g. a Vegetube with no seed):
 * it still draws power but produces nothing for that stat.
 */
export function machineMult(m, stat, boosts) {
  const b = Number(boosts?.[m.id]?.[stat])
  return b >= 0 && Number.isFinite(b) && boosts[m.id][stat] != null ? b : 1
}

/**
 * Totals for a set of machine counts.
 * opts: tiRule, energyRule, boosts {id:M}, rocketDefs, rocketCounts, pace, powerFactor, halt, includePurification
 */
export function computeTotals(machines, counts, opts = {}) {
  const { tiRule, energyRule, boosts = {}, rocketDefs, rocketCounts, pace = 1, powerFactor = 1, halt = true, includePurification = false } = opts
  let produced = 0, consumed = 0
  const pos = Object.fromEntries(OUTPUT_STATS.map(s => [s, 0]))
  const neg = Object.fromEntries(OUTPUT_STATS.map(s => [s, 0]))
  const rows = []
  for (const m of machines) {
    const n = Number(counts[m.id] ?? 0)
    if (!(n > 0)) continue
    const base = m.energy ?? 0
    const e = base > 0 ? base * n * machineMult(m, 'energy', boosts) : base * n * powerFactor
    if (e > 0) produced += e; else consumed -= e
    const out = {}
    for (const s of OUTPUT_STATS) {
      const v = (m.out?.[s] ?? 0) * n * pace * machineMult(m, s, boosts)
      out[s] = v
      if (v > 0) pos[s] += v; else neg[s] += v
    }
    rows.push({ id: m.id, name: m.name, count: n, energy: e, out })
  }
  const net = Math.abs(produced - consumed) < EPS ? 0 : produced - consumed
  const powered = net >= EPS
  const mult = rocketMultipliers(rocketDefs, rocketCounts)
  const halted = new Set(energyRule?.haltsStats ?? ['oxygen', 'heat', 'pressure', 'purification'])
  const potential = {}, effective = {}
  for (const s of OUTPUT_STATS) {
    potential[s] = pos[s] * mult[s] + neg[s] // rockets multiply only the increase
    effective[s] = !powered && halt && halted.has(s) ? 0 : potential[s]
  }
  // The game adds purification to Ti once the planet's purification is above 0, which happens
  // within a tick of any purifier running.
  const d = { includePurification: includePurification || effective.purification > 0 }
  return {
    energy: { produced, consumed, net, powered },
    multipliers: mult,
    potentialRates: derive(potential, tiRule, d), // as if powered
    rates: derive(effective, tiRule, d),
    rows,
  }
}

/** Seconds until `current` reaches `target` at `rate` (per second). Infinity if never; 0 if reached. */
export function timeTo(current, target, rate) {
  if (current >= target) return 0
  if (!(rate > 0)) return Infinity
  return (target - current) / rate
}

/** ETA for every stage given current world values and per-second rates. */
export function stageEtas(stages, world, rates) {
  return stages.map(st => {
    const cur = world[st.stat] ?? 0
    const r = rates[st.stat] ?? 0
    return { ...st, current: cur, rate: r, seconds: timeTo(cur, st.threshold, r), reached: cur >= st.threshold }
  })
}

/** Soonest unreached stage. */
export function nextStage(etas) {
  return etas.filter(e => !e.reached).sort((a, b) => a.seconds - b.seconds || a.threshold - b.threshold)[0] ?? null
}

/** One machine's planet-wide contribution to `stat` per second (incl. pace, M and rockets). */
export function machineContribution(machine, stat, { tiRule, mult, boosts, pace = 1, includePurification = false } = {}) {
  const o = Object.fromEntries(OUTPUT_STATS.map(s => {
    const v = (machine.out?.[s] ?? 0) * pace * machineMult(machine, s, boosts)
    return [s, v > 0 ? v * (mult?.[s] ?? 1) : v]
  }))
  return derive(o, tiRule, { includePurification })[stat] ?? 0
}

/**
 * How many more of `machine` are needed so `stat` reaches `target` within `seconds`,
 * on top of `rate` (use the powered/potential rate). Returns {count, energy, needRate} or null.
 */
export function machinesNeeded({ machine, stat, target, seconds, current, rate, ...ctx }) {
  const needRate = Math.max(0, (target - current) / seconds)
  const gap = needRate - rate
  if (gap <= 0) return { count: 0, energy: 0, needRate }
  const per = machineContribution(machine, stat, ctx)
  if (!(per > 0)) return null
  const count = Math.ceil(gap / per - 1e-9)
  return { count, energy: count * (machine.energy ?? 0) * (machine.energy < 0 ? (ctx.powerFactor ?? 1) : 1), needRate }
}

/** Generators of a type needed to restore a surplus (game needs production strictly > consumption). */
export function generatorsNeeded(netKW, generator, boost = 1) {
  if (netKW >= EPS) return 0
  const per = (generator?.energy ?? 0) * (boost > 0 ? boost : 1)
  if (!(per > 0)) return null
  let k = Math.max(1, Math.ceil((EPS - netKW) / per))
  while (k > 1 && netKW + (k - 1) * per >= EPS) k--
  while (netKW + k * per < EPS) k++
  return k
}

/** Count deltas planned - current (non-zero only). */
export function planDelta(current, planned) {
  const ids = new Set([...Object.keys(current), ...Object.keys(planned)])
  const out = {}
  for (const id of ids) {
    const d = Number(planned[id] ?? 0) - Number(current[id] ?? 0)
    if (d) out[id] = d
  }
  return out
}

/** Project world values forward `seconds` at constant rates. */
export function project(world, rates, seconds, tiRule, opts) {
  const next = {}
  for (const s of OUTPUT_STATS) next[s] = (world[s] ?? 0) + (rates[s] ?? 0) * seconds
  return derive(next, tiRule, opts)
}
