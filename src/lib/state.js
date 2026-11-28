// App state: plain JSON, persisted to localStorage, shareable via URL hash.
import { OUTPUT_STATS } from './model.js'

export const STATE_VERSION = 1
const KEY = 'pccalc.state.v1'

export function defaultState() {
  return {
    v: STATE_VERSION,
    world: Object.fromEntries(OUTPUT_STATS.map(s => [s, 0])),
    current: {},          // machineId -> count (built today)
    planned: {},          // machineId -> count (target build)
    modsCurrent: {},      // modifierId -> count
    modsPlanned: {},
    overrides: {},        // machineId -> {energy?, out?}
    settings: { mode: 'auto', globalFactor: 1, haltWhenUnpowered: true, targetStage: null, targetHours: 2, solverMachine: null },
  }
}

/** Coerce untrusted JSON into a valid state (drops unknown keys, non-finite numbers). */
export function sanitize(input) {
  const d = defaultState()
  if (!input || typeof input !== 'object') return d
  const num = (x, f = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : f)
  const counts = o => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {})
    .filter(([k, v]) => typeof k === 'string' && Number.isFinite(v) && v > 0).map(([k, v]) => [k, Math.floor(v)]))
  for (const s of OUTPUT_STATS) d.world[s] = Math.max(0, num(input.world?.[s]))
  d.current = counts(input.current)
  d.planned = counts(input.planned)
  d.modsCurrent = counts(input.modsCurrent)
  d.modsPlanned = counts(input.modsPlanned)
  if (input.overrides && typeof input.overrides === 'object') {
    for (const [id, o] of Object.entries(input.overrides)) {
      if (!o || typeof o !== 'object') continue
      const e = {}
      if (Number.isFinite(o.energy)) e.energy = o.energy
      if (o.out && typeof o.out === 'object') {
        e.out = {}
        for (const s of OUTPUT_STATS) if (Number.isFinite(o.out[s])) e.out[s] = o.out[s]
      }
      if (Object.keys(e).length) d.overrides[id] = e
    }
  }
  const st = input.settings ?? {}
  if (['auto', 'simple', 'detailed'].includes(st.mode)) d.settings.mode = st.mode
  d.settings.globalFactor = num(st.globalFactor, 1) > 0 ? num(st.globalFactor, 1) : 1
  if (typeof st.haltWhenUnpowered === 'boolean') d.settings.haltWhenUnpowered = st.haltWhenUnpowered
  if (typeof st.targetStage === 'string') d.settings.targetStage = st.targetStage
  if (num(st.targetHours) > 0) d.settings.targetHours = st.targetHours
  if (typeof st.solverMachine === 'string') d.settings.solverMachine = st.solverMachine
  return d
}

export function load(storage = globalThis.localStorage) {
  try { return sanitize(JSON.parse(storage?.getItem(KEY) ?? 'null')) } catch { return defaultState() }
}

export function save(state, storage = globalThis.localStorage) {
  try { storage?.setItem(KEY, JSON.stringify(state)) } catch { /* quota / private mode */ }
}

// base64url of UTF-8 JSON
export function encodeShare(state) {
  const { overrides, ...rest } = state
  const bytes = new TextEncoder().encode(JSON.stringify(rest))
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function decodeShare(str) {
  try {
    const b64 = str.replace(/-/g, '+').replace(/_/g, '/')
    const bin = atob(b64 + '==='.slice((b64.length + 3) % 4))
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0))
    return sanitize(JSON.parse(new TextDecoder().decode(bytes)))
  } catch { return null }
}

/** Minimal observable store. */
export function createStore(initial, onChange = () => {}) {
  let state = initial
  const subs = new Set()
  return {
    get: () => state,
    update(fn) {
      const next = structuredClone(state)
      fn(next)
      state = next
      onChange(state)
      for (const s of subs) s(state)
    },
    replace(next) { state = next; onChange(state); for (const s of subs) s(state) },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn) },
  }
}
