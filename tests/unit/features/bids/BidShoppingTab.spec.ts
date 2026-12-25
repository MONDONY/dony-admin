import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import BidShoppingTab from '@/features/bids/components/BidShoppingTab.vue'
import { formatMajorAmount } from '@/features/finance/types/index'
import type { AdminBidDetail, AdminBidShopping } from '@/features/bids/types/index'
import { seedAuth } from '~/tests/helpers/auth'

const ViewerStub = {
  name: 'PhotoViewer', props: ['items', 'startIndex', 'returnFocusTo', 'title', 'alt'], emits: ['close', 'reload'],
  template: '<div v-if="items && items.length" data-test="viewer">{{ items.length }}|{{ startIndex }}|{{ items[startIndex].url }}</div>',
}

/** Commande passée, achat pas encore arrivé : admin qui voit les fiches utilisateur. */
const ordered: AdminBidShopping = {
  state: 'CONSENTED', merchantName: 'Zara', merchantCode: 'ZARA', expectedDeliveryDate: '2026-12-31',
  consentAt: '2026-12-22T17:04:00', addressStatus: 'VISIBLE',
  address: { label: 'Chez moi', street: '12 rue des Lilas', extra: 'Bâtiment B', postalCode: '93100', city: 'Montreuil', country: 'FR', recipientName: 'Moussa D.' },
  addressRevealedAt: '2026-12-22T17:09:00', cartUrl: 'https://www.zara.com/fr/cart',
  cartCapture: { status: 'AVAILABLE', url: 'https://r2.test/cart?sig=1' },
  items: [
    { id: 'i1', name: 'Robe longue plissée', quantity: 1, options: 'M', priceAmount: 45.95, priceCurrency: 'EUR', productUrl: 'https://www.zara.com/fr/robe', imageUrl: 'https://r2.test/i1?sig=1' },
    { id: 'i2', name: 'Baskets en toile', quantity: 2, priceAmount: 29.95, priceCurrency: 'EUR' },
  ],
  orders: [{
    id: 'o1', orderNumber: 'ZR48201937', amount: 75.9, currency: 'EUR', orderedAt: '2026-12-24T10:20:00', expectedDeliveryDate: '2026-12-30',
    trackingUrl: 'https://track.test/ZR', capture: { status: 'AVAILABLE', url: 'https://r2.test/order?sig=1' },
  }],
  reception: null, deferral: null, stray: null,
}
const problem: Partial<AdminBidShopping> = {
  state: 'PROBLEM',
  reception: {
    receivedAt: '2026-12-30T15:42:00', weightKg: null, conform: false, problemReason: 'MISSING_OR_DIFFERENT',
    problemComment: 'Il n’y a que la robe dans le carton.', photoUrls: ['https://r2.test/p1?sig=1', 'https://r2.test/p2?sig=1'], photosPurged: false,
  },
}

function mountTab(over: Partial<AdminBidShopping> = {}) {
  const bid = { id: 'b1', currency: 'EUR', shopping: { ...ordered, ...over } } as unknown as AdminBidDetail
  return mount(BidShoppingTab, { props: { bid }, global: { stubs: { PhotoViewer: ViewerStub, Teleport: true } } })
}
const text = (w: ReturnType<typeof mountTab>, id: string) => w.find(`[data-test="${id}"]`).text().replace(/\s+/g, ' ')

describe('BidShoppingTab', () => {
  beforeEach(() => { seedAuth('SUPER_ADMIN') })

  it('commande : boutique, articles, montant, numéro, dates et liens', () => {
    const w = mountTab()
    expect(text(w, 'shopping-merchant')).toContain('Zara')
    expect(text(w, 'shopping-state')).toBe('Pas encore reçu')
    const items = w.findAll('[data-test="shopping-item"]')
    expect(items).toHaveLength(2)
    expect(items[0]!.text()).toContain('Robe longue plissée')
    expect(items[0]!.text()).toContain('M')
    expect(items[0]!.text()).toContain(formatMajorAmount(45.95, 'EUR'))
    expect(items[0]!.find('a').attributes()).toMatchObject({ href: 'https://www.zara.com/fr/robe', target: '_blank', rel: 'noopener noreferrer' })
    expect(items[1]!.text()).toContain('× 2')
    // Le prix saisi est celui d'une pièce : le dire dès qu'il y en a plusieurs.
    expect(items[1]!.text()).toContain(`${formatMajorAmount(29.95, 'EUR')} l’unité`)
    expect(items[0]!.text()).not.toContain('l’unité')
    expect(items[1]!.find('a').exists()).toBe(false)
    const order = text(w, 'shopping-order')
    expect(order).toContain('ZR48201937')
    expect(order).toContain(formatMajorAmount(75.9, 'EUR').replace(/\s+/g, ' '))
    expect(order).toContain('24 déc. 2026')
    expect(order).toContain('30 décembre 2026')
    expect(w.find('[data-test="shopping-order-tracking"]').attributes('href')).toBe('https://track.test/ZR')
    expect(w.find('[data-test="shopping-cart-link"]').attributes('href')).toBe('https://www.zara.com/fr/cart')
  })

  it('réception : adresse complète, accord, adresse montrée, livraison attendue', () => {
    const w = mountTab()
    const address = text(w, 'shopping-address')
    for (const part of ['Moussa D.', '12 rue des Lilas', 'Bâtiment B', '93100 Montreuil', 'France']) expect(address).toContain(part)
    expect(text(w, 'shopping-consent')).toContain('22 déc. 2026')
    // Back sans le champ, ou voyageur qui n'a pas donné de numéro : rien de vide à lire.
    expect(address).not.toContain('livreur')
    expect(text(mountTab({ address: { ...ordered.address, phone: '+33612345678' } }), 'shopping-address')).toContain('Pour le livreur : +33612345678')
    expect(text(w, 'shopping-address-revealed')).toContain('22 déc. 2026')
    expect(text(w, 'shopping-expected')).toContain('31 décembre 2026')
    expect(text(w, 'shopping-received')).toBe('Pas encore reçu')
    expect(w.find('[data-test="shopping-problem"]').exists()).toBe(false)
    expect(w.find('[data-test="shopping-deferral"]').exists()).toBe(false)
    expect(w.find('[data-test="shopping-stray"]').exists()).toBe(false)
  })

  it('sans le droit de voir les fiches : adresse et captures dites réservées, aucune donnée affichée', () => {
    const w = mountTab({
      addressStatus: 'MASKED', address: undefined, cartCapture: { status: 'MASKED' },
      orders: [{ ...ordered.orders![0]!, trackingUrl: undefined, trackingMasked: true, capture: { status: 'MASKED' } }],
    })
    expect(text(w, 'shopping-order-tracking-masked')).toBe('Joint, réservé aux admins qui consultent les fiches utilisateur.')
    expect(w.find('[data-test="shopping-order-tracking"]').exists()).toBe(false)
    expect(text(w, 'shopping-address')).toBe('Réservée aux admins qui consultent les fiches utilisateur.')
    expect(text(w, 'shopping-cart-capture')).toBe('Jointe, réservée aux admins qui consultent les fiches utilisateur.')
    expect(text(w, 'shopping-order-capture')).toBe('Jointe, réservée aux admins qui consultent les fiches utilisateur.')
    expect(w.text()).not.toContain('Lilas')
  })

  it.each([
    ['NOT_GIVEN', 'Pas encore donnée : le voyageur n’a pas accepté la réception.'],
    ['ERASED', 'Effacée avec le compte du voyageur.'],
    ['NEW_ONE', '—'],
  ])('adresse %s : raison dite en clair', (status, expected) => {
    expect(text(mountTab({ addressStatus: status, address: undefined }), 'shopping-address')).toBe(expected)
  })

  it.each([
    [{ status: 'NONE' }, 'Aucune'],
    [{ status: 'PURGED' }, 'Effacée après la durée de conservation.'],
    [{ status: 'AVAILABLE' }, 'Indisponible pour l’instant.'],
    [undefined, 'Aucune'],
  ])('capture du panier %o', (capture, expected) => {
    expect(text(mountTab({ cartCapture: capture }), 'shopping-cart-capture')).toBe(expected)
  })

  it('capture : ouverte dans la visionneuse, le rechargement relit la fiche', async () => {
    const w = mountTab()
    await w.find('[data-test="shopping-order-capture"] button').trigger('click')
    expect(w.find('[data-test="viewer"]').text()).toBe('1|0|https://r2.test/order?sig=1')
    w.findComponent({ name: 'PhotoViewer' }).vm.$emit('reload', 0)
    expect(w.emitted('reload-bid')).toHaveLength(1)
    w.findComponent({ name: 'PhotoViewer' }).vm.$emit('close')
    await w.vm.$nextTick()
    expect(w.find('[data-test="viewer"]').exists()).toBe(false)
  })

  it('rechargement : la visionneuse reste sur la photo affichée, les vignettes gardent leur bouton', async () => {
    const w = mountTab(problem)
    const second = w.findAll('[data-test="shopping-photo"]')[1]!.element
    await w.findAll('[data-test="shopping-photo"]')[0]!.trigger('click')
    // Passé à la seconde photo dans la visionneuse, dont l'URL signée a expiré.
    w.findComponent({ name: 'PhotoViewer' }).vm.$emit('reload', 1)
    const renewed = { ...ordered, ...problem, reception: { ...problem.reception!, photoUrls: ['https://r2.test/p1?sig=9', 'https://r2.test/p2?sig=9'] } }
    await w.setProps({ bid: { id: 'b1', shopping: renewed } as unknown as AdminBidDetail })
    expect(w.find('[data-test="viewer"]').text()).toBe('2|1|https://r2.test/p2?sig=9')
    expect(w.findAll('[data-test="shopping-photo"]')[1]!.element).toBe(second)
  })

  it('photos ajoutées en deux fois (problème levé) : jamais datées de la dernière réception', async () => {
    const w = mountTab({ state: 'RECEIVED', reception: { receivedAt: '2026-12-30T15:42:00', weightKg: 1.5, conform: true, photoUrls: ['https://r2.test/p1?sig=1'], photosPurged: false } })
    await w.find('[data-test="shopping-photo"]').trigger('click')
    expect(w.findComponent({ name: 'PhotoViewer' }).props('items')).toEqual([{ url: 'https://r2.test/p1?sig=1', caption: 'À la réception' }])
  })

  it('problème : motif, mot du voyageur, date et photos en tête', async () => {
    const w = mountTab(problem)
    const box = text(w, 'shopping-problem')
    expect(box).toContain('Problème signalé : article manquant ou différent')
    expect(box).toContain('Il n’y a que la robe dans le carton.')
    expect(box).toContain('30 déc. 2026')
    expect(text(w, 'shopping-state')).toBe('Problème signalé')
    expect(text(w, 'shopping-received')).toContain('30 déc. 2026')
    expect(text(w, 'shopping-received')).toContain('non pesé')
    const thumbs = w.findAll('[data-test="shopping-problem"] [data-test="shopping-photo"]')
    expect(thumbs).toHaveLength(2)
    // Une seule fois : les photos du problème ne sont pas répétées dans la réception.
    expect(w.findAll('[data-test="shopping-photo"]')).toHaveLength(2)
    await thumbs[1]!.trigger('click')
    expect(w.find('[data-test="viewer"]').text()).toBe('2|1|https://r2.test/p2?sig=1')
  })

  it('problème sans mot, motif inconnu : texte lisible, aucune citation vide', () => {
    const w = mountTab({ ...problem, reception: { ...problem.reception!, problemReason: 'NEW_REASON', problemComment: undefined } })
    expect(text(w, 'shopping-problem')).toContain('Problème signalé : new reason')
    expect(text(w, 'shopping-problem')).not.toContain('«')
  })

  it('reçu conforme : poids et photos, sans encadré rouge', () => {
    const w = mountTab({ state: 'RECEIVED', reception: { receivedAt: '2026-12-30T15:42:00', weightKg: 1.5, conform: true, photoUrls: ['https://r2.test/p1?sig=1'], photosPurged: false } })
    expect(text(w, 'shopping-state')).toBe('Reçu et conforme')
    expect(text(w, 'shopping-received')).toContain('1,5 kg')
    expect(w.findAll('[data-test="shopping-photo"]')).toHaveLength(1)
    expect(w.find('[data-test="shopping-problem"]').exists()).toBe(false)
  })

  it('photos effacées : dit, au lieu d’une galerie vide', () => {
    const w = mountTab({ state: 'RECEIVED', reception: { receivedAt: '2026-12-30T15:42:00', weightKg: 1.5, conform: true, photoUrls: [], photosPurged: true } })
    expect(text(w, 'shopping-received-photos')).toBe('Photos effacées après la durée de conservation.')
  })

  it('report et carton arrivé pour un colis terminé', () => {
    const w = mountTab({
      state: 'CLOSED',
      deferral: { deferredAt: '2026-12-26T09:00:00', count: 2, waitChosenAt: '2026-12-27T10:00:00' },
      stray: { arrivedAt: '2027-01-03T10:00:00', comment: 'Un carton est là', photoUrls: ['https://r2.test/s1?sig=1'], photosPurged: false },
    })
    expect(text(w, 'shopping-state')).toBe('Terminé')
    expect(text(w, 'shopping-deferral')).toContain('26 déc. 2026')
    expect(text(w, 'shopping-deferral')).toContain('2 fois')
    // Colis terminé : le back garde le report, le support ne doit pas croire le dossier ouvert.
    expect(text(w, 'shopping-deferral')).toContain('Était resté à quai')
    expect(text(w, 'shopping-deferral')).toContain('avait choisi d’attendre le prochain voyage')
    expect(text(w, 'shopping-deferral')).not.toContain('attend le')
    expect(text(w, 'shopping-stray')).toContain('3 janv. 2027')
    expect(text(w, 'shopping-stray')).toContain('Un carton est là')
    expect(w.findAll('[data-test="shopping-stray"] [data-test="shopping-photo"]')).toHaveLength(1)
  })

  it('report en cours : au présent', () => {
    const w = mountTab({ state: 'DEFERRED', deferral: { deferredAt: '2026-12-26T09:00:00', count: 1, waitChosenAt: '2026-12-27T10:00:00' } })
    expect(text(w, 'shopping-state')).toBe('Reporté, pas encore reçu')
    expect(text(w, 'shopping-deferral')).toContain('Resté à quai depuis le')
    expect(text(w, 'shopping-deferral')).toContain('L’expéditeur attend le prochain voyage')
    expect(text(w, 'shopping-deferral')).not.toContain('fois')
  })

  it('colis passé sur un autre voyage : le dit, sans date de report', () => {
    const w = mountTab({ deferral: { count: 1 } })
    expect(text(w, 'shopping-deferral')).toContain('Ajouté à un autre voyage')
  })

  it('demande tout juste envoyée : rien d’inventé', () => {
    const w = mountTab({
      state: 'AWAITING_CONSENT', merchantName: undefined, merchantCode: undefined, consentAt: undefined, addressStatus: 'NOT_GIVEN', address: undefined,
      addressRevealedAt: undefined, cartUrl: undefined, cartCapture: { status: 'NONE' }, items: [], orders: [], expectedDeliveryDate: undefined,
    })
    expect(text(w, 'shopping-merchant')).toBe('Non précisée')
    expect(text(w, 'shopping-state')).toBe('Attend l’accord du voyageur')
    expect(text(w, 'shopping-no-item')).toBe('Aucun article détaillé.')
    expect(text(w, 'shopping-no-order')).toBe('Aucune commande enregistrée.')
    expect(text(w, 'shopping-consent')).toBe('Pas encore')
    expect(text(w, 'shopping-address-revealed')).toBe('Pas encore')
    expect(text(w, 'shopping-expected')).toBe('Non renseignée')
    expect(w.find('[data-test="shopping-cart-link"]').exists()).toBe(false)
    expect(w.text()).not.toMatch(/undefined|null/)
  })

  it('commande sans numéro : dit au lieu d’un vide', () => {
    const w = mountTab({ orders: [{ id: 'o1', orderedAt: '2026-12-24T10:20:00', capture: { status: 'NONE' } }] })
    expect(text(w, 'shopping-order')).toContain('Numéro pas donné')
    expect(w.find('[data-test="shopping-order-tracking"]').exists()).toBe(false)
    expect(w.find('[data-test="shopping-order-tracking-masked"]').exists()).toBe(false)
  })

  it('liens et images venus d’un utilisateur : `https:` seulement', () => {
    const w = mountTab({
      cartUrl: 'javascript:alert(1)',
      items: [{ id: 'i1', name: 'Piège', quantity: 1, productUrl: 'javascript:alert(1)', imageUrl: 'data:text/html,x' }],
      orders: [{ id: 'o1', orderNumber: 'X', trackingUrl: 'http://track.test', capture: { status: 'AVAILABLE', url: 'javascript:alert(1)' } }],
      reception: { receivedAt: '2026-12-30T15:42:00', conform: true, weightKg: 1, photoUrls: ['javascript:alert(1)'], photosPurged: false },
    })
    expect(w.findAll('a')).toHaveLength(0)
    expect(w.findAll('img')).toHaveLength(0)
    expect(w.html()).not.toContain('javascript:')
  })

  it('état inconnu : rendu lisible ; listes absentes tolérées', () => {
    const w = mountTab({ state: 'BRAND_NEW', items: undefined, orders: undefined, cartCapture: undefined })
    expect(text(w, 'shopping-state')).toBe('Brand new')
    expect(w.find('[data-test="shopping-no-item"]').exists()).toBe(true)
  })
})
