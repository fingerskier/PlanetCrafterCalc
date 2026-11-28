// Build src/data/machines.json from the community game-data dump, cross-checked against
// web research. Run when a new dump is published:
//   curl -sLO https://raw.githubusercontent.com/rizeabovedataworks/planetcraftercompaniondata/main/data_v15.json
//   node scripts/import-game-data.mjs data_v15.json [research.json] [planner-items.json] [pindrop.json] > src/data/machines.json
// pindrop.json (optional): {machines:[{id, slots, only, not}]} extracted from the pindrop.gg terraformation
//   calculator (game files, build 2.103): item slots and planet restrictions per machine.
// research.json (optional): [{key, research:{entries:[{name, energyKW, heat, heatUnit, ...sources}]}}]
// planner-items.json (optional): mikehauck/planet-crafter-planner items.json (blueprint planet tags)
import { readFileSync } from 'node:fs'

const DUMP_URL = 'https://raw.githubusercontent.com/rizeabovedataworks/planetcraftercompaniondata/main/data_v15.json'
const STATS = ['oxygen', 'heat', 'pressure', 'plants', 'insects', 'animals', 'purification']
const UNLOCK_LADDER = {
  Oxygen: ['ppq', 'ppt', 'ppb', 'ppm'], Heat: ['pK', 'nK', 'µK', 'mK'], Pressure: ['nPa', 'µPa', 'mPa', 'Pa'],
  Biomass: ['g', 'kg', 't', 'kt', 'Mt', 'Gt', 'Tt'], Plants: ['g', 'kg', 't', 'kt', 'Mt', 'Gt'], Insects: ['g', 'kg', 't', 'kt', 'Mt', 'Gt'],
  Animals: ['g', 'kg', 't', 'kt', 'Mt', 'Gt'], Purification: ['Pu', 'kPu', 'MPu', 'GPu', 'TPu', 'PPu', 'EPu', 'ZPu'],
  Terraformation: ['Ti', 'kTi', 'MTi', 'GTi', 'TTi', 'PTi', 'ETi', 'ZTi', 'YTi', 'RTi', 'QTi'],
}

export function scaled(type, v) {
  const lad = UNLOCK_LADDER[type]
  if (!lad) return `${type} ${v}`
  const i = v > 0 ? Math.min(lad.length - 1, Math.floor(Math.log10(v) / 3 + 1e-9)) : 0
  return `${+(v / 1000 ** i).toPrecision(4)} ${lad[i]}`
}

const REQ_STAT = { Terraformation: 'ti', Oxygen: 'oxygen', Heat: 'heat', Pressure: 'pressure', Biomass: 'biomass', Plants: 'plants', Insects: 'insects', Animals: 'animals', Purification: 'purification' }
/**
 * Machine-readable unlock: {stat, value} for world-unit thresholds, {kind} otherwise.
 * `planet` (blueprint home) limits the threshold to that planet; elsewhere it's a blueprint.
 */
export function unlockReq(type, value, planet) {
  const req = REQ_STAT[type] ? { stat: REQ_STAT[type], value } : { kind: type === 'Null' ? 'blueprint' : type === 'SystemTerraformation' ? 'systemTi' : type, value }
  return planet ? { ...req, planet: planet.toLowerCase() } : req
}

export function unlockText(type, value) {
  if (type === 'Null') return 'blueprint / microchip'
  if (type === 'Terraformation' && !value) return 'start'
  if (type === 'SystemTerraformation') return `System Ti ${value.toExponential(2)}`
  return `${type === 'Terraformation' ? 'Terraformation' : type} ${scaled(type, value)}`
}

// Keep a machine family in one category even when one tier's largest output differs.
const CATEGORY_OVERRIDE = { OreExtractor2: 'heat' }

const cap = w => w[0].toUpperCase() + w.slice(1)
const norm = s => s.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]/g, '')
const F = {
  heat: { pK: 1, nK: 1e3, µK: 1e6 }, oxygen: { ppq: 1, ppt: 1e3, ppb: 1e6 }, pressure: { nPa: 1, µPa: 1e3 },
  bio: { g: 1, kg: 1e3, t: 1e6 },
}
function researchIndex(research) {
  const idx = new Map()
  for (const c of research ?? []) for (const e of c.research?.entries ?? []) {
    const keys = [norm(e.name)]
    const m = e.name.match(/^(.*?)\s*\b(T\d)\b\s*(.*)$/i)
    if (m) keys.push(norm(`${m[2]}${m[1]}${m[3]}`), norm(`${m[1]}${m[3]}`))
    for (const k of new Set(keys)) idx.set(k, [...(idx.get(k) ?? []), e])
  }
  return idx
}
function agrees(e, s) {
  const u = (kind, unit) => F[kind][String(unit ?? '').replace(/\/s.*$/, '').trim()] ?? 1
  const close = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b))
  if (e.energyKW == null || !close(e.energyKW, s.energy)) return false
  for (const [k, kind, unit] of [['heat', 'heat', e.heatUnit], ['oxygen', 'oxygen', e.oxygenUnit], ['pressure', 'pressure', e.pressureUnit], ['plants', 'bio', e.biomassUnit], ['insects', 'bio', e.biomassUnit], ['animals', 'bio', e.biomassUnit]]) {
    if (e[k] != null && !close(e[k] * u(kind, unit), s[k])) return false
  }
  return true
}

export function build(dump, research, planner, pindrop) {
  const idx = researchIndex(research)
  const planet = Object.fromEntries((planner ?? []).map(p => [p.id, p.planet]))
  const pd = Object.fromEntries((pindrop?.machines ?? []).map(m => [m.id, m]))
  const out = []
  for (const x of dump) {
    const s = x.stats ?? {}
    if (!s.energy && !STATS.some(k => s[k])) continue
    const o = Object.fromEntries(STATS.filter(k => s[k]).map(k => [k, s[k]]))
    const p = pd[x.id]
    const planets = p && (p.only.length || p.not.length) ? { only: p.only, not: p.not } : undefined
    // A planet-restricted machine is built there, so its threshold applies there; otherwise the
    // planner tag only says where the blueprint is found.
    const home = planets ? null : planet[x.id] || null
    const terra = STATS.reduce((a, k) => a + (k === 'purification' ? 0 : (s[k] ?? 0)), 0)
    let category
    if (CATEGORY_OVERRIDE[x.id]) category = CATEGORY_OVERRIDE[x.id]
    else if (s.energy > 0) category = 'energy'
    else if (s.purification) category = 'purification'
    else if (!terra) category = 'base'
    else {
      const top = ['oxygen', 'heat', 'pressure', 'plants', 'insects', 'animals'].sort((a, b) => (s[b] ?? 0) - (s[a] ?? 0))[0]
      category = ['plants', 'insects', 'animals'].includes(top) ? 'biomass' : top
    }
    const cands = idx.get(norm(x.displayName)) ?? []
    const r = cands.find(e => agrees(e, s)) ?? cands[0]
    const corroborated = !!r && agrees(r, s)
    const name = x.displayName.replace(/^t(\d)/, 'T$1')
    out.push({
      id: x.id, name, category, energy: s.energy ?? 0, out: o,
      unlock: !home ? unlockText(x.unlockType, x.unlockValue)
        : x.unlockType === 'Null' ? `blueprint (found on ${home})`
          : `${home}: ${unlockText(x.unlockType, x.unlockValue)}; blueprint elsewhere`,
      unlockReq: unlockReq(x.unlockType, x.unlockValue, home),
      ...(p ? { slots: p.slots } : {}),
      ...(planets ? { planets } : {}),
      notes: [home ? `Blueprint from ${home}.` : '',
        planets?.only.length ? `Only on ${planets.only.map(cap).join(', ')}.` : '',
        planets?.not.length ? `Not on ${planets.not.map(cap).join(', ')}.` : '', r && !corroborated ? 'Web sources disagree with the game files; game files used.' : ''].filter(Boolean).join(' '),
      sources: [DUMP_URL, ...(corroborated ? (r.sources ?? []).filter(u => /^https?:\/\//.test(u)).slice(0, 2) : [])],
      confidence: corroborated ? 'high' : 'medium',
    })
  }
  const order = ['energy', 'heat', 'oxygen', 'pressure', 'biomass', 'purification', 'base']
  const ti = m => Object.entries(m.out).reduce((a, [k, v]) => a + (k === 'purification' ? 0 : v), 0)
  out.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) ||
    (a.category === 'energy' ? a.energy - b.energy : a.category === 'base' ? b.energy - a.energy : ti(a) - ti(b) || (a.out.purification ?? 0) - (b.out.purification ?? 0)) ||
    a.name.localeCompare(b.name))
  return out
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const read = p => (p ? JSON.parse(readFileSync(p, 'utf8')) : null)
  const [dump, research, planner, pindrop] = process.argv.slice(2).map(read)
  const machines = build(dump, research, planner, pindrop)
  const meta = {
    gameVersion: 'The Planet Crafter v2.103',
    source: DUMP_URL,
    note: 'Base rates come from game files (community dump of v2.103), and match pindrop.gg\'s independent read of build 2.103 for every machine both cover. "high" means independent web sources agree too; "medium" means only the game files were checked.',
  }
  process.stdout.write(JSON.stringify({ meta, machines }, null, 1) + '\n')
}
