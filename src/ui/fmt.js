import { format, formatDuration } from '../lib/units.js'

export const STAT_ORDER = ['ti', 'oxygen', 'heat', 'pressure', 'biomass', 'plants', 'insects', 'animals']
export const OUT_ORDER = ['oxygen', 'heat', 'pressure', 'plants', 'insects', 'animals', 'purification']

export const statOrder = vm => (vm.planet.purification ? [...STAT_ORDER, 'purification'] : STAT_ORDER)

export function fmtStat(catalog, stat, v, suffix = '') {
  return format(catalog.stats[stat].ladder, v, { suffix })
}
export const fmtRate = (catalog, stat, v) => fmtStat(catalog, stat, v, '/s')
export const fmtKWAbs = v => fmtKW(Math.abs(v)).replace(/^\+/, '')
export function fmtKW(v) {
  if (v == null || !Number.isFinite(v)) return '—'
  const a = Math.abs(v)
  const s = a >= 1000 ? `${(v / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })} MW` : `${v.toLocaleString(undefined, { maximumFractionDigits: 2 })} kW`
  return v > 0 ? `+${s}` : s
}
export const fmtEta = formatDuration
export const signed = n => (n > 0 ? `+${n}` : String(n))
export const fmtX = n => `×${+Number(n).toPrecision(4)}`

/** Compact one-line output summary for a machine, e.g. "Heat 0.3 pK/s · O₂ 1 ppq/s". */
export function outputSummary(catalog, m, { star = false } = {}) {
  return OUT_ORDER.filter(s => m.out[s])
    .map(s => `${catalog.stats[s].short}${star && m.boostStat === s ? '*' : ''} ${fmtRate(catalog, s, m.out[s])}`).join(' · ')
}
