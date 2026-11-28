import { describe, it, expect } from 'vitest'
import { defaultState, sanitize, encodeShare, decodeShare, load, save, createStore } from '../../src/lib/state.js'

describe('state', () => {
  it('sanitize drops junk and clamps', () => {
    const s = sanitize({ world: { heat: -5, oxygen: 'x', pressure: 3 }, current: { a: 2.7, b: -1, c: 'z' }, settings: { mode: 'weird', globalFactor: -2 } })
    expect(s.world.heat).toBe(0)
    expect(s.world.oxygen).toBe(0)
    expect(s.world.pressure).toBe(3)
    expect(s.current).toEqual({ a: 2 })
    expect(s.settings.mode).toBe('auto')
    expect(s.settings.globalFactor).toBe(1)
  })
  it('sanitize keeps valid overrides only', () => {
    const s = sanitize({ overrides: { h: { energy: -2, out: { heat: 3, bogus: 1 } }, bad: 5, empty: {} } })
    expect(s.overrides).toEqual({ h: { energy: -2, out: { heat: 3 } } })
  })
  it('share round-trips without overrides', () => {
    const s = defaultState()
    s.current = { heaterT1: 3 }
    s.world.heat = 1e6
    s.overrides = { x: { energy: 1 } }
    const back = decodeShare(encodeShare(s))
    expect(back.current).toEqual({ heaterT1: 3 })
    expect(back.world.heat).toBe(1e6)
    expect(back.overrides).toEqual({})
  })
  it('decodeShare returns null on garbage', () => {
    expect(decodeShare('!!!')).toBeNull()
  })
  it('load/save via storage', () => {
    const mem = new Map()
    const st = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) }
    const s = defaultState(); s.planned = { a: 4 }
    save(s, st)
    expect(load(st).planned).toEqual({ a: 4 })
    mem.set('pccalc.state.v1', '{bad json')
    expect(load(st)).toEqual(defaultState())
  })
  it('store notifies', () => {
    const seen = []
    const store = createStore(defaultState(), s => seen.push(s.current.a))
    store.subscribe(s => seen.push('sub' + s.current.a))
    store.update(s => { s.current.a = 1 })
    expect(seen).toEqual([1, 'sub1'])
  })
})
