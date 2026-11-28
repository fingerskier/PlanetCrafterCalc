import { format, formatDuration } from '../lib/units.js'

export const STAT_ORDER = ['ti', 'oxygen', 'heat', 'pressure', 'biomass', 'plants', 'insects', 'animals']

export function fmtStat(catalog, stat, v, suffix = '') {
  return format(catalog.stats[stat].ladder, v, { suffix })
}
export const fmtRate = (catalog, stat, v) => fmtStat(catalog, stat, v, '/s')
export function fmtKW(v) {
  if (v == null || !Number.isFinite(v)) return '—'
  const a = Math.abs(v)
  const s = a >= 1000 ? `${(v / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })} MW` : `${v.toLocaleString(undefined, { maximumFractionDigits: 2 })} kW`
  return v > 0 ? `+${s}` : s
}
export const fmtEta = formatDuration
export function signed(n) { return n > 0 ? `+${n}` : String(n) }

/** Compact one-line output summary for a machine, e.g. "Heat 0.3 pK/s · O₂ 1 ppq/s". */
export function outputSummary(catalog, m) {
  const parts = []
  for (const s of ['oxygen', 'heat', 'pressure', 'plants', 'insects', 'animals']) {
    if (m.out[s]) parts.push(`${catalog.stats[s].short} ${fmtRate(catalog, s, m.out[s])}`)
  }
  return parts.join(' · ')
}
