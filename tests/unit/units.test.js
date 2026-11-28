import { describe, it, expect } from 'vitest'
import { format, parse, toBase, fromBase, pickStep, formatDuration } from '../../src/lib/units.js'

const L = [{ unit: 'pK', factor: 1 }, { unit: 'nK', factor: 1e3 }, { unit: 'µK', factor: 1e6 }]

describe('units', () => {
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
  it('converts both ways', () => {
    expect(toBase(L, 2, 'µK')).toBe(2e6)
    expect(fromBase(L, 2e6, 'nK')).toBe(2000)
  })
  it('parses numbers with units, including u for µ', () => {
    expect(parse(L, '3 µK')).toBe(3e6)
    expect(parse(L, '3uK')).toBe(3e6)
    expect(parse(L, '1,200')).toBe(1200)
    expect(parse(L, '4 parsecs')).toBeNaN()
    expect(parse(L, 'abc')).toBeNaN()
    expect(parse(L, '2', 'nK')).toBe(2000)
    expect(parse(L, '1e3', 'nK')).toBe(1e6)
    expect(parse(L, '2 pK', 'nK')).toBe(2)
  })
  it('formats durations', () => {
    expect(formatDuration(0)).toBe('reached')
    expect(formatDuration(Infinity)).toBe('∞')
    expect(formatDuration(59)).toBe('59s')
    expect(formatDuration(3661)).toBe('1h 1m')
    expect(formatDuration(90000)).toBe('1d 1h')
  })
})
