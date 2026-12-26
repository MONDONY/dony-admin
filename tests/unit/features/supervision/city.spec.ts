import { describe, it, expect } from 'vitest'
import { CITY_NODES, CITY_ROADS, roadOf, toneOf } from '@/features/supervision/lib/cityNodes'
import { buildPath, pointOn } from '@/features/supervision/lib/roads'
import { NODE_TEXTS, SERVICE_ORDER, causeOf, formatCount, formatDuration, formatMoment, formatTime, textOf } from '@/features/supervision/lib/serviceTexts'

describe('plan de la ville', () => {
  it('chaque service mesuré a un bâtiment, une route et un texte complet', () => {
    const ids = CITY_NODES.map(n => n.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of SERVICE_ORDER) {
      expect(ids).toContain(id)
      expect(CITY_ROADS[roadOf(id)]).toBeDefined()
      expect(NODE_TEXTS[id].impact).toBeTruthy()
      expect(NODE_TEXTS[id].check).toBeTruthy()
    }
  })

  it('les bâtiments ne se chevauchent pas', () => {
    for (const a of CITY_NODES) {
      for (const b of CITY_NODES) {
        if (a === b) continue
        const apart = Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.z - b.z) >= (a.d + b.d) / 2
        expect(apart, `${a.id} / ${b.id}`).toBe(true)
      }
    }
  })

  it('une couleur par gravité ; sans mesure, jamais « ok »', () => {
    expect(['UP', 'SLOW', 'UNSTABLE', 'DOWN', 'UNKNOWN', 'DISABLED'].map(s => toneOf(s as never)))
      .toEqual(['ok', 'warn', 'warn', 'bad', 'idle', 'idle'])
    expect(toneOf(undefined)).toBe('idle')
  })
})

describe('routes', () => {
  it('avance du départ à l’arrivée, sur la voie de droite', () => {
    const path = buildPath([[0, 0], [10, 0]])
    expect(path.length).toBe(10)
    expect(pointOn(path, 0).x).toBe(0)
    expect(pointOn(path, 0.5).x).toBeCloseTo(5)
    expect(pointOn(path, 2).x).toBeCloseTo(10)
    expect(pointOn(path, 0.5).z).toBeGreaterThan(0)
    const back = pointOn(buildPath([[10, 0], [0, 0]]), 0.5)
    expect(back.z).toBeLessThan(0)
  })

  it('arrondit les virages', () => {
    const path = buildPath([[0, 0], [10, 0], [10, 10]])
    expect(path.length).toBeLessThan(20)
    expect(path.points.length).toBeGreaterThan(5)
  })
})

describe('textes', () => {
  it('traduit les codes techniques', () => {
    expect(causeOf({ service: 'STRIPE', code: '401' })).toContain('clé')
    expect(causeOf({ service: 'IDENTITY', code: '402' })).toBe('Crédit épuisé.')
    expect(causeOf({ service: 'STORAGE', code: '502' })).toBe('Le service a répondu par une erreur.')
    expect(causeOf({ service: 'SERVER', code: 'NullPointerException' })).toBe('Erreur interne du serveur.')
    expect(causeOf({ service: 'EMAIL', code: 'WEIRD' })).toBe('Appel refusé par le service.')
  })

  it('un service ajouté plus tard côté serveur garde son code au lieu de casser la page', () => {
    expect(textOf('STRIPE').name).toBe('Stripe (cartes)')
    expect(textOf('FAX' as never)).toEqual({ name: 'FAX', role: 'Service ajouté récemment.' })
  })

  it('formate nombres et moments', () => {
    expect(formatCount(12345)).toMatch(/^12\s345$/)
    expect(formatMoment(new Date(2026, 11, 24, 18, 42))).toBe('24/12 18:42')
  })

  it('formate durées et heures', () => {
    expect([formatDuration(null), formatDuration(undefined), formatDuration(42.4), formatDuration(1530)]).toEqual(['aucune', 'aucune', '42 ms', '1,5 s'])
    expect(formatTime(null)).toBe('aucun')
    expect(formatTime(new Date().toISOString())).toMatch(/^\d\d:\d\d:\d\d$/)
    expect(formatTime('2020-01-15T12:00:00Z')).toMatch(/^15\/01 \d\d:\d\d:\d\d$/)
  })
})
