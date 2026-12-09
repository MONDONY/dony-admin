import { describe, it, expect } from 'vitest'
import {
  BANNER_CARD_OVERLAP, BANNER_HEIGHT, BANNER_WIDTH, VITRINE_REJECT_REASONS, bannerObjectPosition, isAlreadyHandled, posterName, rejectReasonLabel, sentAgoLabel, sortPosters,
} from '@/features/vitrine/types/index'

const NOW = Date.parse('2026-12-09T12:00:00Z')

describe('vitrine : motifs, cadrage et libellés', () => {
  it('quatre motifs proposés : un numéro de téléphone est permis sur l’affiche', () => {
    expect(VITRINE_REJECT_REASONS.map((r) => r.value)).toEqual(['LINK', 'INAPPROPRIATE', 'BLURRY', 'OTHER'])
    // Ancienne donnée refusée pour ce motif : le libellé reste lisible, mais n'est plus proposé.
    expect(rejectReasonLabel('PHONE_NUMBER')).toBe('Numéro de téléphone visible')
    expect(rejectReasonLabel('LINK')).toBe('Lien ou adresse de site')
    expect(rejectReasonLabel('INAPPROPRIATE')).toBe('Image choquante ou trompeuse')
    expect(rejectReasonLabel('BLURRY')).toBe('Photo floue ou illisible')
    expect(rejectReasonLabel('OTHER')).toBe('Autre motif')
    for (const r of VITRINE_REJECT_REASONS) expect(r.label).not.toContain('—')
  })

  it('bandeau réel de l’app : 390 × 150, dont 44 px cachés par la carte du profil', () => {
    expect([BANNER_WIDTH, BANNER_HEIGHT, BANNER_CARD_OVERLAP]).toEqual([390, 150, 44])
  })

  it('cadrage du bandeau : focalY 0 = haut, 1 = bas, 0,5 par défaut, borné', () => {
    expect(bannerObjectPosition(0)).toBe('50% 0%')
    expect(bannerObjectPosition(1)).toBe('50% 100%')
    expect(bannerObjectPosition(0.6)).toBe('50% 60%')
    expect(bannerObjectPosition(0.125)).toBe('50% 12.5%')
    expect(bannerObjectPosition(undefined)).toBe('50% 50%')
    expect(bannerObjectPosition(null)).toBe('50% 50%')
    expect(bannerObjectPosition(Number.NaN)).toBe('50% 50%')
    expect(bannerObjectPosition(-2)).toBe('50% 0%')
    expect(bannerObjectPosition(3)).toBe('50% 100%')
  })

  it('nom affiché : nom commercial, sinon nom, sinon mention', () => {
    expect(posterName({ businessName: 'Baobab Express', displayName: 'Awa Diop' })).toBe('Baobab Express')
    expect(posterName({ businessName: '  ', displayName: 'Awa Diop' })).toBe('Awa Diop')
    expect(posterName({})).toBe('Nom non renseigné')
  })

  it('depuis quand : minutes, heures, jours', () => {
    expect(sentAgoLabel('2026-12-09T11:59:40Z', NOW)).toBe('Envoyée à l’instant')
    expect(sentAgoLabel('2026-12-09T11:48:00Z', NOW)).toBe('Envoyée il y a 12 min')
    expect(sentAgoLabel('2026-12-09T09:00:00Z', NOW)).toBe('Envoyée il y a 3 h')
    expect(sentAgoLabel('2026-12-07T12:00:00Z', NOW)).toBe('Envoyée il y a 2 j')
    // LocalDateTime du back, sans fuseau : lu en UTC.
    expect(sentAgoLabel('2026-12-09T11:00:00', NOW)).toBe('Envoyée il y a 1 h')
    expect(sentAgoLabel('2026-12-09T13:00:00Z', NOW)).toBe('Envoyée à l’instant')
    expect(sentAgoLabel(null, NOW)).toBeNull()
    expect(sentAgoLabel('pas une date', NOW)).toBeNull()
  })

  it('les plus anciennes d’abord, date absente en dernier', () => {
    const rows = [
      { id: 'b', submittedAt: '2026-12-09T11:00:00Z' },
      { id: 'x', submittedAt: null },
      { id: 'a', submittedAt: '2026-12-08T11:00:00Z' },
      { id: 'y' },
    ]
    expect(sortPosters(rows as never).map((r) => r.id)).toEqual(['a', 'b', 'x', 'y'])
  })

  it('409 = affiche déjà traitée', () => {
    expect(isAlreadyHandled({ statusCode: 409 })).toBe(true)
    expect(isAlreadyHandled({ status: 409 })).toBe(true)
    expect(isAlreadyHandled({ response: { status: 409 } })).toBe(true)
    expect(isAlreadyHandled({ statusCode: 422 })).toBe(false)
    expect(isAlreadyHandled(undefined)).toBe(false)
  })
})
