// Unit ladders: each stat has a base unit (factor 1) and larger display units.
// Values in the engine are always in base units (per second for rates).

/** Pick the largest ladder step whose factor <= |value|. */
export function pickStep(ladder, value) {
  const a = Math.abs(value)
  let best = ladder[0]
  for (const s of ladder) if (a >= s.factor) best = s
  return best
}

function num(v, digits) {
  const a = Math.abs(v)
  const opts = a < 1 ? { maximumSignificantDigits: 3 } : { maximumFractionDigits: a >= 100 ? Math.max(0, digits - 1) : digits }
  return v.toLocaleString(undefined, opts)
}

/** Format a base-unit value with auto-scaled unit. Non-zero values never render as 0. */
export function format(ladder, value, { digits = 2, suffix = '' } = {}) {
  if (value == null || !Number.isFinite(value)) return '—'
  if (value === 0) return `0 ${ladder[0].unit}${suffix}`
  const s = pickStep(ladder, value)
  return `${num(value / s.factor, digits)} ${s.unit}${suffix}`
}

export function toBase(ladder, value, unit) {
  return value * (ladder.find(x => x.unit === unit) ?? ladder[0]).factor
}
export function fromBase(ladder, value, unit) {
  return value / (ladder.find(x => x.unit === unit) ?? ladder[0]).factor
}

/**
 * Parse a user-typed number. Accepts "1,234.5", "1.234,5", "1,5" (decimal comma), "1e6", " 12 ".
 * A single comma with exactly three digits after it and no dot is a thousands separator.
 */
export function parseNumber(text) {
  let s = String(text ?? '').trim().replace(/\s+/g, '')
  if (!s) return NaN
  const hasDot = s.includes('.'), commas = (s.match(/,/g) ?? []).length
  if (commas && hasDot) {
    s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  } else if (commas === 1 && !/^-?\d{1,3},\d{3}$/.test(s)) s = s.replace(',', '.')
  else if (commas) s = s.replace(/,/g, '')
  return /^-?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s) ? Number(s) : NaN
}

function findUnit(ladder, u) {
  const exact = ladder.find(x => x.unit === u) ?? ladder.find(x => x.unit === u.replace(/^u/, 'µ'))
  if (exact) return exact
  const lc = u.replace(/^u/, 'µ').toLowerCase()
  const ci = ladder.filter(x => x.unit.toLowerCase() === lc)
  // Case-insensitive only if unambiguous and the SI prefix letter's case matches (MPa ≠ mPa).
  return ci.length === 1 && ci[0].unit[0] === u.replace(/^u/, 'µ')[0] ? ci[0] : null
}

/**
 * Parse "12.5 kTi" / "3 µK" / "7" against a ladder. Returns base value or NaN.
 * A bare number is read in `defaultUnit` (base unit if omitted).
 */
export function parse(ladder, text, defaultUnit) {
  const m = String(text ?? '').trim().match(/^([-+\d.,eE]+?)\s*([a-zA-Zµ%]*)$/)
  if (!m) return NaN
  const n = parseNumber(m[1])
  if (!Number.isFinite(n)) return NaN
  if (!m[2]) return n * (ladder.find(x => x.unit === defaultUnit)?.factor ?? 1)
  const s = findUnit(ladder, m[2])
  return s ? n * s.factor : NaN
}

/** Human duration from seconds. */
export function formatDuration(sec) {
  if (sec == null || !Number.isFinite(sec)) return '∞'
  if (sec <= 0) return 'reached'
  const y = Math.floor(sec / 31557600)
  if (y >= 1) return y >= 1000 ? '>1000y' : `${y}y ${Math.floor((sec % 31557600) / 86400)}d`
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600)
  const m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60)
  if (d) return `${d}d ${h}h`
  if (h) return `${h}h ${m}m`
  if (m) return `${m}m ${s}s`
  return `${Math.max(1, s)}s`
}
