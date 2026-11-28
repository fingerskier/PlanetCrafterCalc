// App state: plain JSON, persisted to localStorage, shareable via URL hash.
import { OUTPUT_STATS } from './model.js'

export const STATE_VERSION = 2
const KEY = 'pccalc.state.v1'

export function defaultState() {
  return {
    v: STATE_VERSION,
    world: Object.fromEntries(OUTPUT_STATS.map(s => [s, 0])),
    current: {},          // machineId -> count (built today)
    planned: {},          // machineId -> count (target build)
    boostCurrent: {},     // machineId -> {stat: M} (seed/larva/fuse multiplier per stat), absent = ×1
    boostPlanned: {},
    rocketValues: {},     // rocketId -> × per rocket (local correction of shipped value)
    modsCurrent: {},      // rocketId -> launched count
    modsPlanned: {},
    overrides: {},        // machineId -> {energy?, out?}
    settings: {
      mode: 'auto', planet: 'prime', globalFactor: 1, powerFactor: 1, haltWhenUnpowered: true,
      targetStage: null, targetHours: 2, customTargetTi: null, solverUnlockedOnly: true,
    },
  }
}

const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o)

/** True when parsed JSON plausibly is a saved plan (not some other JSON file). */
export function looksLikeState(input) {
  return isObj(input) && (input.v === 1 || input.v === STATE_VERSION) && ['world', 'current', 'planned'].some(k => isObj(input[k]))
}

/** Is there anything worth losing? */
export function isEmpty(state) {
  return ['current', 'planned', 'boostCurrent', 'boostPlanned', 'modsCurrent', 'modsPlanned', 'overrides', 'rocketValues']
    .every(k => !Object.keys(state[k] ?? {}).length) && !OUTPUT_STATS.some(s => state.world[s] > 0)
}

/** Coerce untrusted JSON into a valid state (drops unknown keys, non-finite numbers). */
export function sanitize(input) {
  const d = defaultState()
  if (!isObj(input)) return d
  const num = (x, f = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : f)
  const map = (o, fn) => Object.fromEntries(Object.entries(isObj(o) ? o : {})
    .filter(([, v]) => typeof v === 'number' && Number.isFinite(v) && v > 0).map(([k, v]) => [k, fn(v)]))
  for (const s of OUTPUT_STATS) d.world[s] = Math.max(0, num(input.world?.[s]))
  d.current = map(input.current, Math.floor)
  d.planned = map(input.planned, Math.floor)
  d.modsCurrent = map(input.modsCurrent, Math.floor)
  d.modsPlanned = map(input.modsPlanned, Math.floor)
  // Boosts keep an explicit 0 (empty machine); other maps drop non-positive values.
  const nonNeg = o => Object.fromEntries(Object.entries(isObj(o) ? o : {})
    .filter(([, v]) => typeof v === 'number' && Number.isFinite(v) && v >= 0))
  const boosts = o => Object.fromEntries(Object.entries(isObj(o) ? o : {})
    .map(([id, b]) => [id, nonNeg(b)]).filter(([, b]) => Object.keys(b).length))
  d.boostCurrent = boosts(input.boostCurrent)
  d.boostPlanned = boosts(input.boostPlanned)
  d.rocketValues = map(input.rocketValues, v => v)
  for (const k of ['current', 'planned', 'modsCurrent', 'modsPlanned']) for (const [id, v] of Object.entries(d[k])) if (!v) delete d[k][id]
  if (isObj(input.overrides)) {
    for (const [id, o] of Object.entries(input.overrides)) {
      if (!isObj(o)) continue
      const e = {}
      if (Number.isFinite(o.energy)) e.energy = o.energy
      if (isObj(o.out)) {
        const out = {}
        for (const s of OUTPUT_STATS) if (Number.isFinite(o.out[s])) out[s] = o.out[s]
        if (Object.keys(out).length) e.out = out
      }
      if (Object.keys(e).length) d.overrides[id] = e
    }
  }
  const st = isObj(input.settings) ? input.settings : {}
  if (['auto', 'simple', 'detailed'].includes(st.mode)) d.settings.mode = st.mode
  if (typeof st.planet === 'string') d.settings.planet = st.planet
  for (const k of ['globalFactor', 'powerFactor', 'targetHours']) if (num(st[k]) > 0) d.settings[k] = st[k]
  if (num(st.customTargetTi) > 0) d.settings.customTargetTi = st.customTargetTi
  for (const k of ['haltWhenUnpowered', 'solverUnlockedOnly']) if (typeof st[k] === 'boolean') d.settings[k] = st[k]
  if (typeof st.targetStage === 'string') d.settings.targetStage = st.targetStage
  return d
}

export function load(storage = globalThis.localStorage) {
  try { return sanitize(JSON.parse(storage?.getItem(KEY) ?? 'null')) } catch { return defaultState() }
}

export function save(state, storage = globalThis.localStorage) {
  try { storage?.setItem(KEY, JSON.stringify(state)) } catch { /* quota / private mode */ }
}

// Share links carry the plan, not device preferences or local data corrections (overrides, rocket values).
export function encodeShare(state) {
  const { overrides, rocketValues, settings, ...rest } = state
  const { mode, ...shared } = settings
  const bytes = new TextEncoder().encode(JSON.stringify({ ...rest, settings: shared }))
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function decodeShare(str) {
  try {
    const b64 = str.replace(/-/g, '+').replace(/_/g, '/')
    const bin = atob(b64 + '==='.slice((b64.length + 3) % 4))
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0))
    const obj = JSON.parse(new TextDecoder().decode(bytes))
    return looksLikeState(obj) ? sanitize(obj) : null
  } catch { return null }
}

/** Apply a shared plan onto local state: keep local overrides and layout mode. */
export function mergeShared(local, shared) {
  return { ...shared, overrides: local.overrides, rocketValues: local.rocketValues, settings: { ...shared.settings, mode: local.settings.mode } }
}

/** Minimal observable store. */
export function createStore(initial, onChange = () => {}) {
  let state = initial
  const subs = new Set()
  const emit = () => { onChange(state); for (const s of subs) s(state) }
  return {
    get: () => state,
    update(fn) { const next = structuredClone(state); fn(next); state = next; emit() },
    replace(next) { state = next; emit() },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn) },
  }
}
