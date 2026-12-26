import { describe, expect, it } from 'vitest'
import { customPeriod, presetPeriod } from '@/features/supervision/lib/period'

const now = new Date(2026, 11, 26, 12, 0)

describe('période', () => {
  it('durée toute faite : elle finit maintenant', () => {
    const p = presetPeriod('24h', now)
    expect(p.to).toEqual(now)
    expect(p.from).toEqual(new Date(2026, 11, 25, 12, 0))
    expect(p.preset).toBe('24h')
  })

  it('jour et heures ; une fin avant le début passe au lendemain ; jamais après maintenant', () => {
    expect(customPeriod('2026-12-24', '18:00', '20:00', now)).toEqual({ from: new Date(2026, 11, 24, 18), to: new Date(2026, 11, 24, 20), preset: null })
    expect(customPeriod('2026-12-24', '22:00', '02:00', now)!.to).toEqual(new Date(2026, 11, 25, 2))
    expect(customPeriod('2026-12-26', '10:00', '20:00', now)!.to).toEqual(now)
  })

  it('période à venir ou illisible : rien', () => {
    expect(customPeriod('2026-12-26', '18:00', '20:00', now)).toBeNull()
    expect(customPeriod('', '18:00', '20:00', now)).toBeNull()
  })
})
