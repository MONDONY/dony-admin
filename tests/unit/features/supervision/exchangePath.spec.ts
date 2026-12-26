import { describe, expect, it } from 'vitest'
import { legsOf, stagesOf } from '@/features/supervision/lib/exchangePath'
import { CITY_ROADS } from '@/features/supervision/lib/cityNodes'
import { activityLabel, exchangeName, isAction } from '@/features/supervision/lib/exchangeTexts'
import type { Exchange, ExchangeOrigin } from '@/features/supervision/types/index'
import { exchange, step } from './fixtures'

/** Trajet en clair : `!` échec, `?` étape déduite, `<` retour. */
const route = (e: Exchange) => legsOf(e).map(l => `${l.back ? '<' : ''}${l.road}${l.deduced ? '?' : ''}${l.fails ? '!' : ''}`)
const stages = (e: Exchange) => stagesOf(e).map(s => `${s.node}${s.deduced ? '?' : ''}${s.failed ? '!' : ''}`)

describe('trajet d’un échange', () => {
  it('paiement : app, entrée, serveur, base, Stripe', () => {
    const e = exchange({ sqlCount: 4, steps: [step('STRIPE')] })
    expect(route(e)).toEqual(['SENDER_APP>ENTRANCE', 'ENTRANCE>SERVER', 'SERVER>DATABASE', '<SERVER>DATABASE', 'SERVER>STRIPE', '<SERVER>STRIPE'])
    expect(stages(e)).toEqual(['SENDER_APP', 'SERVER', 'DATABASE', 'STRIPE'])
  })

  it('l’app s’arrête au serveur ; lui seul va à la base et aux services', () => {
    const cases = [
      exchange({ origin: 'APP', kind: null, sqlCount: 4, steps: [step('STRIPE')] }),
      exchange({ origin: 'TRAVELER_APP', kind: 'MESSAGE_SENT', sqlCount: 1, steps: [step('NOTIFICATIONS')] }),
      exchange({ origin: 'STRIPE', kind: 'STRIPE_EVENT', sqlCount: 2 }),
    ]
    for (const e of cases) {
      const legs = legsOf(e)
      const relay = legs.findIndex(l => l.relay)
      expect(relay).toBeGreaterThan(0)
      expect(legs.slice(relay).every(l => l.relay)).toBe(true)
      expect(legs[relay]!.road).toBe('SERVER>DATABASE')
      expect(legs.slice(0, relay).some(l => l.road === 'SERVER>DATABASE')).toBe(false)
    }
  })

  it('rôle inconnu : part de « App Yadony », jamais d’un expéditeur supposé', () => {
    const read = exchange({ origin: 'APP', kind: null, method: 'GET', route: '/auth/me', sqlCount: 3 })
    expect(route(read)[0]).toBe('APP>ENTRANCE')
    expect(stages(read)).toEqual(['APP', 'SERVER', 'DATABASE'])
    const message = exchange({ origin: 'APP', kind: 'MESSAGE_SENT', steps: [step('NOTIFICATIONS')] })
    expect(route(message)[0]).toBe('APP>MESSAGING?')
    expect(route(message).at(-1)).toBe('NOTIFICATIONS>APP?')
  })

  it('message du voyageur : début et arrivée déduits, vers le téléphone de l’autre', () => {
    const e = exchange({ kind: 'MESSAGE_SENT', origin: 'TRAVELER_APP', steps: [step('NOTIFICATIONS')] })
    expect(route(e)).toEqual([
      'TRAVELER_APP>MESSAGING?', 'MESSAGING>MESSAGE_FUNCTION?', 'MESSAGE_FUNCTION>ENTRANCE', 'ENTRANCE>SERVER',
      'SERVER>NOTIFICATIONS', 'NOTIFICATIONS>SENDER_APP?',
    ])
    expect(stages(e)).toEqual(['TRAVELER_APP?', 'MESSAGING?', 'MESSAGE_FUNCTION', 'SERVER', 'NOTIFICATIONS', 'SENDER_APP?'])
  })

  it('message automatique : ne part d’aucun téléphone et n’en désigne aucun', () => {
    const e = exchange({ kind: 'MESSAGE_SENT', origin: 'SERVER', steps: [step('NOTIFICATIONS')] })
    expect(route(e)[0]).toBe('MESSAGING>MESSAGE_FUNCTION?')
    expect(route(e).at(-1)).toBe('<SERVER>NOTIFICATIONS')
    expect(stages(e)).not.toContain('TRAVELER_APP?')
    expect(exchangeName(e)).toBe('Message automatique')
  })

  it('service en panne : s’arrête devant lui, en échec', () => {
    const e = exchange({ result: 'FAILED', httpStatus: 503, sqlCount: 2, steps: [step('STRIPE', { failures: 1, code: '503' }), step('EMAIL')] })
    expect(route(e).at(-1)).toBe('SERVER>STRIPE!')
    expect(stages(e)).toContain('STRIPE!')
    expect(stages(e)).toContain('SERVER')
  })

  it('notification non partie : l’action est faite, le trajet finit en échec sur les notifications', () => {
    const e = exchange({ kind: 'MESSAGE_SENT', result: 'INCOMPLETE', steps: [step('NOTIFICATIONS', { failures: 1, deferred: true })] })
    expect(route(e).at(-1)).toBe('SERVER>NOTIFICATIONS!')
  })

  it('échec en chemin puis suite : continue', () => {
    const e = exchange({ result: 'INCOMPLETE', steps: [step('STORAGE', { failures: 1 }), step('EMAIL')] })
    expect(route(e).slice(-4)).toEqual(['SERVER>STORAGE!', '<SERVER>STORAGE', 'SERVER>EMAIL', '<SERVER>EMAIL'])
  })

  it('erreur du serveur lui-même : s’arrête au serveur', () => {
    const e = exchange({ result: 'FAILED', httpStatus: 500, sqlCount: 3 })
    expect(route(e)).toEqual(['SENDER_APP>ENTRANCE', 'ENTRANCE>SERVER!'])
    expect(stages(e)).toContain('SERVER!')
    expect(route(exchange({ origin: 'STRIPE', kind: 'STRIPE_EVENT', result: 'FAILED' }))).toEqual(['<SERVER>STRIPE!'])
  })

  it('base en panne : son échec remplace le compteur de requêtes', () => {
    const e = exchange({ result: 'FAILED', sqlCount: 1, steps: [step('DATABASE', { failures: 1 })] })
    expect(stages(e)).toEqual(['SENDER_APP', 'SERVER', 'DATABASE!'])
  })

  it('chaque départ possible donne des routes qui existent, et un service inconnu est ignoré', () => {
    const origins: ExchangeOrigin[] = ['APP', 'SENDER_APP', 'TRAVELER_APP', 'WEB', 'SERVER', 'STRIPE', 'MOBILE_MONEY', 'IDENTITY', 'OTHER']
    for (const origin of origins) {
      for (const kind of ['MESSAGE_SENT', null] as const) {
        const e = exchange({ origin, kind, sqlCount: 1, steps: [step('NOTIFICATIONS'), step('FAX' as never)] })
        const legs = legsOf(e)
        expect(legs.length).toBeGreaterThan(0)
        for (const l of legs) expect(CITY_ROADS[l.road], l.road).toBeDefined()
        expect(stagesOf(e).map(s => s.node)).not.toContain('FAX')
      }
    }
    expect(stages(exchange({ origin: 'WEB' }))[0]).toBe('WEB')
    expect(stages(exchange({ origin: 'STRIPE' }))[0]).toBe('STRIPE')
  })

  it('activité : en cours, calme depuis des minutes ou des heures, ou rien encore', () => {
    const at = '2026-12-25T14:00:00Z'
    expect(activityLabel(at, '2026-12-25T14:00:30Z')).toBe('Activité en cours.')
    expect(activityLabel(at, '2026-12-25T14:04:59Z')).toBe('Calme : dernière activité il y a\u00A04\u00A0min.')
    expect(activityLabel(at, '2026-12-25T16:30:00Z')).toBe('Calme : dernière activité il y a\u00A02\u00A0h.')
    expect(activityLabel(null, at)).toContain('aucune activité')
  })

  it('une lecture n’est une action que si quelque chose a échoué', () => {
    const read = { kind: null } as const
    expect(isAction(exchange())).toBe(true)
    expect(isAction(exchange(read))).toBe(false)
    expect(isAction(exchange({ ...read, result: 'REFUSED' }))).toBe(false)
    expect(isAction(exchange({ ...read, result: 'INCOMPLETE' }))).toBe(true)
  })

  it('noms : action connue, sinon la route', () => {
    expect(exchangeName(exchange())).toBe('Paiement par carte')
    expect(exchangeName(exchange({ kind: null, method: 'GET', route: '/bids/me' }))).toBe('Lecture /bids/me')
    expect(exchangeName(exchange({ kind: 'NEW_KIND' as never, route: '/x' }))).toBe('Action /x')
  })
})
