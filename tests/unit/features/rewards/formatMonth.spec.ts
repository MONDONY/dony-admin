import { describe, it, expect } from 'vitest'
import { formatMonthFr } from '@/features/rewards/lib/formatMonth'

describe('formatMonthFr', () => {
  it('YYYY-MM en français, sans passer par un fuseau horaire', () => {
    expect(formatMonthFr('2027-01')).toBe('janvier 2027')
    expect(formatMonthFr('2026-12')).toBe('décembre 2026')
    expect(formatMonthFr('2026-08')).toBe('août 2026')
  })
  it('valeur illisible : rendue telle quelle', () => {
    expect(formatMonthFr('2027-13')).toBe('2027-13')
    expect(formatMonthFr('janvier')).toBe('janvier')
    expect(formatMonthFr('')).toBe('')
  })
})
