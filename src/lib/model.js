// Pure calculation engine. No DOM, no storage. All stat values in base units.

export const OUTPUT_STATS = ['oxygen', 'heat', 'pressure', 'plants', 'insects', 'animals']
export const DERIVED_STATS = ['biomass', 'ti']
export const ALL_STATS = [...OUTPUT_STATS, ...DERIVED_STATS]

/** Merge user overrides ({[machineId]: {energy?, out?:{stat:n}}}) onto catalog machines. */
export function applyOverrides(machines, overrides = {}) {
  return machines.map(m => {
    const o = overrides[m.id]
    if (!o) return m
    return {
      ...m,
      energy: o.energy ?? m.energy,
      out: { ...m.out, ...(o.out ?? {}) },
      overridden: true,
    }
  })
}

/** Biomass and Ti from the six output stats, using catalog.ti weights. */
export function derive(stats, tiRule) {
  const plants = stats.plants ?? 0, insects = stats.insects ?? 0, animals = stats.animals ?? 0
  const biomass = plants + insects + animals
  const w = tiRule?.weights ?? { oxygen: 1, heat: 1, pressure: 1, biomass: 1 }
  const ti = (w.oxygen ?? 0) * (stats.oxygen ?? 0) + (w.heat ?? 0) * (stats.heat ?? 0) +
    (w.pressure ?? 0) * (stats.pressure ?? 0) + (w.biomass ?? 0) * biomass
  return { ...stats, biomass, ti }
}

/**
 * Per-stat multiplier from user-owned modifiers.
 * modifier def: {id, stats:[...], mode:'additivePercent'|'multiplicative'|'flatPercent', value}
 *  additivePercent: each unit adds value% (summed);  multiplicative: (1+value/100)^count.
 * Plus a global terraformation speed factor (custom games).
 */
export function statMultipliers(modDefs = [], modCounts = {}, globalFactor = 1) {
  const add = Object.fromEntries(OUTPUT_STATS.map(s => [s, 0]))
  const mul = Object.fromEntries(OUTPUT_STATS.map(s => [s, 1]))
  for (const d of modDefs) {
    const n = Number(modCounts[d.id] ?? 0)
    if (!n || d.value == null) continue
    for (const s of d.stats) {
      if (!(s in add)) continue
      if (d.mode === 'multiplicative') mul[s] *= Math.pow(1 + d.value / 100, n)
      else add[s] += (d.value / 100) * n
    }
  }
  return Object.fromEntries(OUTPUT_STATS.map(s => [s, (1 + add[s]) * mul[s] * globalFactor]))
}

/**
 * Totals for a set of machine counts.
 * opts.haltWhenUnpowered: if net energy < 0, energy-consuming machines produce nothing.
 */
export function computeTotals(machines, counts, { tiRule, modDefs, modCounts, globalFactor = 1, haltWhenUnpowered = true } = {}) {
  let produced = 0, consumed = 0
  const raw = Object.fromEntries(OUTPUT_STATS.map(s => [s, 0]))
  const consumerRaw = Object.fromEntries(OUTPUT_STATS.map(s => [s, 0]))
  const rows = []
  for (const m of machines) {
    const n = Number(counts[m.id] ?? 0)
    if (!n) continue
    const e = (m.energy ?? 0) * n
    if (e >= 0) produced += e; else consumed -= e
    const out = {}
    for (const s of OUTPUT_STATS) {
      const v = (m.out?.[s] ?? 0) * n
      out[s] = v
      raw[s] += v
      if ((m.energy ?? 0) < 0) consumerRaw[s] += v
    }
    rows.push({ id: m.id, name: m.name, count: n, energy: e, out })
  }
  const net = produced - consumed
  const powered = net >= 0
  const mult = statMultipliers(modDefs, modCounts, globalFactor)
  const effective = {}
  for (const s of OUTPUT_STATS) {
    const base = !powered && haltWhenUnpowered ? raw[s] - consumerRaw[s] : raw[s]
    effective[s] = base * mult[s]
  }
  return {
    energy: { produced, consumed, net, powered },
    multipliers: mult,
    rawRates: derive(raw, tiRule),
    rates: derive(effective, tiRule),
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

/** First unreached stage (by Ti or other stat). */
export function nextStage(etas) {
  return etas.filter(e => !e.reached).sort((a, b) => a.seconds - b.seconds)[0] ?? null
}

/** Machine's effective per-second contribution to a stat, including multipliers. */
export function machineContribution(machine, stat, tiRule, mult) {
  const o = Object.fromEntries(OUTPUT_STATS.map(s => [s, (machine.out?.[s] ?? 0) * (mult?.[s] ?? 1)]))
  return derive(o, tiRule)[stat] ?? 0
}

/**
 * How many more of `machine` are needed so `stat` reaches `target` within `seconds`,
 * given current world value and current rate. Returns {count, energy} or null if impossible.
 */
export function machinesNeeded({ machine, stat, target, seconds, current, rate, tiRule, mult }) {
  const needRate = Math.max(0, (target - current) / seconds)
  const gap = needRate - rate
  if (gap <= 0) return { count: 0, energy: 0, needRate }
  const per = machineContribution(machine, stat, tiRule, mult)
  if (!(per > 0)) return null
  const count = Math.ceil(gap / per)
  return { count, energy: count * (machine.energy ?? 0), needRate }
}

/** Generators of a type needed to cover an energy deficit. */
export function generatorsNeeded(netKW, generator) {
  if (netKW >= 0) return 0
  if (!(generator?.energy > 0)) return null
  return Math.ceil(-netKW / generator.energy)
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

/**
 * Project world values forward `seconds` at constant rates.
 */
export function project(world, rates, seconds, tiRule) {
  const next = {}
  for (const s of OUTPUT_STATS) next[s] = (world[s] ?? 0) + (rates[s] ?? 0) * seconds
  return derive(next, tiRule)
}
