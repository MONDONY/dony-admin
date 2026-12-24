import { describe, it, expect } from 'vitest'
import { shoppingPhrase } from '@/features/bids/lib/bidShopping'
import type { AdminBidDetail } from '@/features/bids/types/index'

const bid = (over: Record<string, unknown>) => ({ id: 'b1', status: 'ACCEPTED', paymentMethod: 'STRIPE', ...over }) as unknown as AdminBidDetail
const shopping = (state: string) => ({ state, addressStatus: 'MASKED' })

describe('shoppingPhrase : où en est un achat en ligne', () => {
  it.each([
    ['ACCEPTED', 'CONSENTED', 'Accepté par le voyageur, l’achat n’est pas encore arrivé chez lui.'],
    ['ACCEPTED', 'PROBLEM', 'Le voyageur a signalé un problème à la réception de l’achat.'],
    ['ACCEPTED', 'DEFERRED', 'L’achat n’est pas arrivé avant le départ du voyageur, le colis est reporté.'],
    ['ACCEPTED', 'RECEIVED_DEFERRED', 'Achat reçu trop tard par le voyageur, le colis est reporté.'],
    ['ACCEPTED', 'NEW_STATE', 'Accepté par le voyageur, l’achat n’est pas encore arrivé chez lui.'],
    ['HANDED_OVER', 'RECEIVED', 'Achat reçu et vérifié par le voyageur, en attente du départ.'],
    ['PARCEL_REFUSED', 'CLOSED', 'Le voyageur a refusé l’achat à la réception.'],
  ])('%s, %s', (status, state, expected) => {
    expect(shoppingPhrase(bid({ status, shopping: shopping(state) }))).toBe(expected)
  })

  it('espèces, prix accepté : on attend les frais de service du voyageur, pas sa réponse', () => {
    expect(shoppingPhrase(bid({ status: 'PENDING', paymentMethod: 'CASH', shopping: shopping('CONSENTED') })))
      .toBe('Prix accepté, le voyageur doit encore régler les frais de service.')
  })

  it('phrase ordinaire quand elle reste vraie, et pour un colis ordinaire', () => {
    for (const status of ['PENDING', 'AWAITING_PAYMENT', 'IN_TRANSIT', 'ARRIVED', 'COMPLETED', 'CANCELLED']) {
      expect(shoppingPhrase(bid({ status, shopping: shopping('CONSENTED') }))).toBeNull()
    }
    expect(shoppingPhrase(bid({}))).toBeNull()
    expect(shoppingPhrase(bid({ shopping: null }))).toBeNull()
  })
})
