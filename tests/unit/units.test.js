import { describe, it, expect } from 'vitest'
import { format, parse, parseNumber, toBase, fromBase, pickStep, formatDuration } from '../../src/lib/units.js'

const L = [{ unit: 'pK', factor: 1 }, { unit: 'nK', factor: 1e3 }, { unit: 'µK', factor: 1e6 }]
const P = [{ unit: 'nPa', factor: 1 }, { unit: 'µPa', factor: 1e3 }, { unit: 'mPa', factor: 1e6 }, { unit: 'Pa', factor: 1e9 }]
const T = [{ unit: 'Ti', factor: 1 }, { unit: 'kTi', factor: 1e3 }, { unit: 'MTi', factor: 1e6 }]

describe('format', () => {
  it('picks the largest step not exceeding the value', () => {
    expect(pickStep(L, 999).unit).toBe('pK')
    expect(pickStep(L, 1000).unit).toBe('nK')
    expect(pickStep(L, 5e9).unit).toBe('µK')
    expect(pickStep(L, -2500).unit).toBe('nK')
  })
  it('formats with auto scale', () => {
    expect(format(L, 1500)).toMatch(/^1\.5 nK$/)
    expect(format(L, 0)).toBe('0 pK')
    expect(format(L, NaN)).toBe('—')
    expect(format(L, 2, { suffix: '/s' })).toBe('2 pK/s')
  })
  it('never shows a tiny non-zero value as 0', () => {
    expect(format(L, 0.0012)).toBe('0.0012 pK')
    expect(format(L, -0.0004)).toMatch(/^-0\.0004 pK$/)
  })
})

describe('parseNumber', () => {
  it('handles separators and exponents', () => {
    expect(parseNumber('1,200')).toBe(1200)
    expect(parseNumber('1,5')).toBe(1.5)
    expect(parseNumber('1.234,5')).toBe(1234.5)
    expect(parseNumber('1,234.5')).toBe(1234.5)
    expect(parseNumber('1e6')).toBe(1e6)
    expect(parseNumber(' 3 ')).toBe(3)
    expect(parseNumber('-2')).toBe(-2)
  })
  it('rejects junk', () => {
    expect(parseNumber('')).toBeNaN()
    expect(parseNumber('abc')).toBeNaN()
    expect(parseNumber('1-2')).toBeNaN()
    expect(parseNumber('5e')).toBeNaN()
  })
})

describe('parse with units', () => {
  it('reads units, u for µ, and default unit for bare numbers', () => {
    expect(parse(L, '3 µK')).toBe(3e6)
    expect(parse(L, '3uK')).toBe(3e6)
    expect(parse(L, '2', 'nK')).toBe(2000)
    expect(parse(L, '1e3', 'nK')).toBe(1e6)
    expect(parse(L, '2 pK', 'nK')).toBe(2)
    expect(parse(L, '1,5 nK')).toBe(1500)
  })
  it('accepts unambiguous case slips but not prefix case changes', () => {
    expect(parse(T, '5 kti')).toBe(5000)
    expect(parse(P, '2 MPa')).toBeNaN()
    expect(parse(P, '2 mPa')).toBe(2e6)
  })
  it('rejects unknown units and junk', () => {
    expect(parse(L, '4 parsecs')).toBeNaN()
    expect(parse(L, 'abc')).toBeNaN()
  })
  it('converts both ways', () => {
    expect(toBase(L, 2, 'µK')).toBe(2e6)
    expect(fromBase(L, 2e6, 'nK')).toBe(2000)
  })
})

describe('formatDuration', () => {
  it('formats', () => {
    expect(formatDuration(0)).toBe('reached')
    expect(formatDuration(Infinity)).toBe('∞')
    expect(formatDuration(0.2)).toBe('1s')
    expect(formatDuration(59)).toBe('59s')
    expect(formatDuration(3661)).toBe('1h 1m')
    expect(formatDuration(90000)).toBe('1d 1h')
    expect(formatDuration(31557600 * 2)).toBe('2y 0d')
    expect(formatDuration(1e12)).toBe('>1000y')
  })
})
