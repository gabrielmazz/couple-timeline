import { describe, expect, it } from 'vitest'
import { displayCoordinates, parseCoordinates, validCoordinates } from './locations'

describe('memory locations', () => {
  it('accepts decimal commas, zero and coordinate boundaries', () => {
    expect(parseCoordinates('-24,95', '-53.45')).toEqual({ latitude: -24.95, longitude: -53.45 })
    expect(parseCoordinates('0','0')).toEqual({ latitude: 0, longitude: 0 })
    expect(validCoordinates(90,-180)).toBe(true)
  })
  it('rejects missing, out of range and non-finite values', () => {
    for (const pair of [['','0'], ['-91','1'], ['90','181'], ['NaN','0'], ['0','Infinity']]) {
      expect(parseCoordinates(pair[0],pair[1])).toBeNull()
    }
    expect(validCoordinates('24',23)).toBe(false)
  })
  it('clamps only displayed latitude for Mercator projection', () => {
    expect(displayCoordinates({latitude:90,longitude:-180})).toEqual([-180,85.051129])
  })
})
