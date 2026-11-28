// Convert research output (per-category entries with display units) into src/data/machines.json.
// Usage: node scripts/normalize-research.mjs research.json corrections.json > src/data/machines.json
// research.json: [{key, research:{entries,facts,gaps}, verifications:[...]}]
// corrections.json: {[id]: {drop?:true, energy?, out?:{...base units}, confidence?, notes?, sources?:[...], name?, unlock?}}
import { readFileSync } from 'node:fs'

const LADDER = {
  heat: { pK: 1, nK: 1e3, µK: 1e6, uK: 1e6, mK: 1e9, K: 1e12 },
  oxygen: { ppq: 1, ppt: 1e3, ppb: 1e6, ppm: 1e9 },
  pressure: { nPa: 1, µPa: 1e3, uPa: 1e3, mPa: 1e6, Pa: 1e9 },
  bio: { g: 1, kg: 1e3, t: 1e6, kt: 1e9 },
}
const CONF = { low: 0, medium: 1, high: 2 }

function factor(kind, unit, id) {
  if (!unit) return 1
  const u = unit.replace(/\/s$/, '').trim()
  const f = LADDER[kind][u]
  if (f == null) throw new Error(`${id}: unknown ${kind} unit "${unit}"`)
  return f
}

export function normalize(research, corrections = {}) {
  const byId = new Map()
  for (const cat of research) {
    for (const e of cat.research?.entries ?? []) {
      const out = {}
      const put = (stat, v, kind, unit) => { if (v != null && v !== 0) out[stat] = +(v * factor(kind, unit, e.id)).toPrecision(12) }
      put('heat', e.heat, 'heat', e.heatUnit)
      put('oxygen', e.oxygen, 'oxygen', e.oxygenUnit)
      put('pressure', e.pressure, 'pressure', e.pressureUnit)
      put('plants', e.plants, 'bio', e.biomassUnit)
      put('insects', e.insects, 'bio', e.biomassUnit)
      put('animals', e.animals, 'bio', e.biomassUnit)
      const m = {
        id: e.id, name: e.name, tier: e.tier ?? null, energy: e.energyKW, out,
        unlock: e.unlock ?? null, notes: e.notes ?? '', sources: e.sources ?? [], confidence: e.confidence, from: cat.key,
      }
      const prev = byId.get(e.id)
      if (!prev || CONF[m.confidence] > CONF[prev.confidence]) {
        if (prev) m.sources = [...new Set([...m.sources, ...prev.sources])]
        byId.set(e.id, m)
      } else prev.sources = [...new Set([...prev.sources, ...m.sources])]
    }
  }
  for (const [id, c] of Object.entries(corrections)) {
    if (c.drop) { byId.delete(id); continue }
    const m = byId.get(id) ?? { id, out: {}, sources: [], notes: '', confidence: 'low' }
    Object.assign(m, { ...c, out: c.out ? { ...m.out, ...c.out } : m.out, sources: [...new Set([...(m.sources ?? []), ...(c.sources ?? [])])] })
    for (const k of Object.keys(m.out)) if (m.out[k] == null || m.out[k] === 0) delete m.out[k]
    byId.set(id, m)
  }
  const ti = m => (m.out.oxygen ?? 0) + (m.out.heat ?? 0) + (m.out.pressure ?? 0) + (m.out.plants ?? 0) + (m.out.insects ?? 0) + (m.out.animals ?? 0)
  const machines = [...byId.values()].map(m => {
    let category = m.category
    if (!category) {
      if (m.energy > 0) category = 'energy'
      else if (!ti(m)) category = 'base'
      else {
        const g = { heat: m.out.heat ?? 0, oxygen: m.out.oxygen ?? 0, pressure: m.out.pressure ?? 0, biomass: (m.out.plants ?? 0) + (m.out.insects ?? 0) + (m.out.animals ?? 0) }
        category = Object.entries(g).sort((a, b) => b[1] - a[1])[0][0]
      }
    }
    const { from, ...rest } = m
    return { ...rest, category }
  })
  const order = ['energy', 'heat', 'oxygen', 'pressure', 'biomass', 'base']
  machines.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || ti(a) - ti(b) || (a.energy ?? 0) - (b.energy ?? 0) || a.name.localeCompare(b.name))
  return machines
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const research = JSON.parse(readFileSync(process.argv[2], 'utf8'))
  const corrections = process.argv[3] ? JSON.parse(readFileSync(process.argv[3], 'utf8')) : {}
  const meta = JSON.parse(readFileSync(new URL('../src/data/meta.json', import.meta.url), 'utf8'))
  process.stdout.write(JSON.stringify({ meta, machines: normalize(research, corrections) }, null, 1) + '\n')
}
