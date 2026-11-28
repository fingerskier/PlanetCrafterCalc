import { describe, it, expect } from 'vitest'
import { defaultState, sanitize, encodeShare, decodeShare, load, save, createStore, looksLikeState, isEmpty, mergeShared } from '../../src/lib/state.js'

describe('state', () => {
  it('sanitize drops junk and clamps', () => {
    const s = sanitize({ world: { heat: -5, oxygen: 'x', pressure: 3 }, current: { a: 2.7, b: -1, c: 'z', d: 0.4 }, settings: { mode: 'weird', globalFactor: -2 } })
    expect(s.world.heat).toBe(0)
    expect(s.world.oxygen).toBe(0)
    expect(s.world.pressure).toBe(3)
    expect(s.current).toEqual({ a: 2 })
    expect(s.settings.mode).toBe('auto')
    expect(s.settings.globalFactor).toBe(1)
  })
  it('keeps fractional boosts and valid overrides only', () => {
    const s = sanitize({ boostCurrent: { a: { heat: 2.5, oxygen: -1 }, b: { heat: 0 }, c: 3 }, rocketValues: { r: 50, q: -1 }, overrides: { h: { energy: -2, out: { heat: 3, bogus: 1 } }, bad: 5, empty: {}, arr: [] } })
    expect(s.boostCurrent).toEqual({ a: { heat: 2.5 }, b: { heat: 0 } })
    expect(s.rocketValues).toEqual({ r: 50 })
    expect(s.overrides).toEqual({ h: { energy: -2, out: { heat: 3 } } })
  })
  it('looksLikeState rejects unrelated JSON', () => {
    expect(looksLikeState({ name: 'package', version: '1' })).toBe(false)
    expect(looksLikeState([1, 2])).toBe(false)
    expect(looksLikeState(defaultState())).toBe(true)
    expect(looksLikeState({ v: 1, current: {} })).toBe(true)
  })
  it('isEmpty counts local corrections too', () => {
    const s = defaultState()
    expect(isEmpty(s)).toBe(true)
    s.world.heat = 1
    expect(isEmpty(s)).toBe(false)
    const t = defaultState(); t.overrides = { a: { energy: 1 } }
    expect(isEmpty(t)).toBe(false)
    const u = defaultState(); u.rocketValues = { r: 2 }
    expect(isEmpty(u)).toBe(false)
  })
  it('share round-trips plan but not overrides or layout mode', () => {
    const s = defaultState()
    s.current = { heaterT1: 3 }
    s.world.heat = 1e6
    s.overrides = { x: { energy: 1 } }
    s.rocketValues = { r: 50 }
    s.boostPlanned = { h: { pressure: 5 } }
    s.settings.mode = 'detailed'
    s.settings.planet = 'toxicity'
    const back = decodeShare(encodeShare(s))
    expect(back.current).toEqual({ heaterT1: 3 })
    expect(back.world.heat).toBe(1e6)
    expect(back.overrides).toEqual({})
    expect(back.rocketValues).toEqual({})
    expect(back.boostPlanned).toEqual({ h: { pressure: 5 } })
    expect(back.settings.mode).toBe('auto')
    expect(back.settings.planet).toBe('toxicity')
  })
  it('mergeShared keeps local overrides and mode', () => {
    const local = defaultState(); local.overrides = { a: { energy: 1 } }; local.settings.mode = 'simple'
    const shared = defaultState(); shared.current = { b: 1 }
    const m = mergeShared(local, shared)
    expect(m.current).toEqual({ b: 1 })
    expect(m.overrides).toEqual({ a: { energy: 1 } })
    expect(m.settings.mode).toBe('simple')
  })
  it('decodeShare returns null on garbage or non-plan JSON', () => {
    expect(decodeShare('!!!')).toBeNull()
    expect(decodeShare(btoa('{"a":1}'))).toBeNull()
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
