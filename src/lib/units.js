// Unit ladders: each stat has a base unit (factor 1) and larger display units.
// Values in the engine are always in base units (per second for rates).

/** @typedef {{unit:string, factor:number}} Step */

/** Pick the largest ladder step whose factor <= |value|. */
export function pickStep(ladder, value) {
  const a = Math.abs(value)
  let best = ladder[0]
  for (const s of ladder) if (a >= s.factor) best = s
  return best
}

/** Format a base-unit value with auto-scaled unit. */
export function format(ladder, value, { digits = 2, suffix = '' } = {}) {
  if (value == null || !Number.isFinite(value)) return '—'
  if (value === 0) return `0 ${ladder[0].unit}${suffix}`
  const s = pickStep(ladder, value)
  const v = value / s.factor
  const d = Math.abs(v) >= 100 ? Math.max(0, digits - 1) : digits
  return `${v.toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: 0 })} ${s.unit}${suffix}`
}

/** Convert a number expressed in `unit` into base units. Unknown unit -> base. */
export function toBase(ladder, value, unit) {
  const s = ladder.find(x => x.unit === unit) ?? ladder[0]
  return value * s.factor
}

/** Express a base value in a given unit. */
export function fromBase(ladder, value, unit) {
  const s = ladder.find(x => x.unit === unit) ?? ladder[0]
  return value / s.factor
}

/**
 * Parse "12.5 kTi" / "3 µK" / "7" against a ladder. Returns base value or NaN.
 * A bare number is read in `defaultUnit` (base unit if omitted).
 */
export function parse(ladder, text, defaultUnit) {
  const m = String(text).trim().replace(/,/g, '').match(/^(-?\d*\.?\d+(?:e[+-]?\d+)?)\s*(\S*)$/i)
  if (!m) return NaN
  const n = Number(m[1])
  if (!m[2]) return n * (ladder.find(x => x.unit === defaultUnit)?.factor ?? 1)
  const s = ladder.find(x => x.unit.toLowerCase() === m[2].toLowerCase()) ??
    ladder.find(x => x.unit.replace('µ', 'u').toLowerCase() === m[2].toLowerCase())
  return s ? n * s.factor : NaN
}

/** Human duration from seconds. */
export function formatDuration(sec) {
  if (sec == null || !Number.isFinite(sec)) return '∞'
  if (sec <= 0) return 'reached'
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600)
  const m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60)
  if (d) return `${d}d ${h}h`
  if (h) return `${h}h ${m}m`
  if (m) return `${m}m ${s}s`
  return `${s}s`
}
