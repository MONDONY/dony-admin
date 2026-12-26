import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'

const api = vi.fn()
vi.mock('@/composables/useApi', () => ({ useApi: () => api }))
const focus = vi.fn()

import SupervisionBoard from '@/features/supervision/components/SupervisionBoard.vue'
import CityView from '@/features/supervision/components/CityView.vue'
import { exchange, failure, page, snapshot, step } from './fixtures'

const travel = vi.fn()
const highlight = vi.fn()
const drive = vi.fn()
/** Réponses par adresse : l'état des services et les échanges sont lus séparément. */
function serve(state: () => Promise<unknown>, exchanges: () => Promise<unknown> = () => Promise.reject({ status: 404 })) {
  api.mockImplementation((url: string) => (url.endsWith('/exchanges') ? exchanges() : state()))
}

const CityStub = defineComponent({
  name: 'CityStub',
  props: { states: Object, selected: String, alarm: Boolean },
  emits: ['select'],
  setup(_p, { expose }) { expose({ focus, drive, travel, highlight }); return () => h('div') },
})

async function board(props = {}) {
  const w = mount(SupervisionBoard, { props, global: { stubs: { CityView: CityStub } } })
  await flushPromises()
  return w
}

describe('SupervisionBoard', () => {
  beforeEach(() => { api.mockReset(); for (const f of [focus, drive, travel, highlight]) f.mockReset() })

  it('tout va bien : le dit, avec un état par service', async () => {
    serve(() => Promise.resolve(snapshot({ MOBILE_MONEY: { state: 'DISABLED' }, EMAIL: { state: 'UNKNOWN', averageMs: null } })))
    const w = await board()
    expect(w.get('[data-test="supervision-summary"]').text()).toBe('Aucun service en panne')
    expect(w.get('[data-test="service-row-MOBILE_MONEY"]').text()).toContain('Désactivé')
    expect(w.get('[data-test="service-row-EMAIL"]').text()).toContain('Pas de mesure')
    expect(w.find('[data-test="supervision-banner"]').exists()).toBe(false)
    await w.get('[data-test="supervision-tab-errors"]').trigger('click')
    expect(w.get('[data-test="errors-empty"]').text()).toContain('Aucune erreur depuis le démarrage')
    w.unmount()
  })

  it('service en panne : résumé, fiche avec effet et piste, caméra dessus', async () => {
    serve(() => Promise.resolve(snapshot({
      STRIPE: { state: 'DOWN', recentFailures: 3, lastFailureCode: '401', lastFailureAt: '2026-12-25T13:58:00Z' },
      EMAIL: { state: 'DOWN' },
    })))
    const w = await board()
    expect(w.get('[data-test="supervision-summary"]').text()).toBe('2 services en panne')
    await w.get('[data-test="service-row-STRIPE"]').trigger('click')
    expect(focus).toHaveBeenCalledWith('STRIPE')
    const sheet = w.get('[data-test="service-sheet"]')
    expect(sheet.get('[data-test="sheet-failures"]').text()).toBe('3')
    expect(sheet.get('[data-test="sheet-last-failure"]').text()).toContain('la clé est peut-être expirée')
    expect(sheet.get('[data-test="sheet-advice"]').text()).toContain('Les paiements par carte n’aboutissent pas.')
    w.unmount()
  })

  it('la tour ouvre la liste des erreurs ; une erreur se déplie avec son numéro', async () => {
    serve(() => Promise.resolve(snapshot({}, { errors: [failure(), failure({ id: 2, service: 'SERVER', code: 'NullPointerException', route: null, requestId: null })] })))
    const w = await board()
    w.getComponent(CityStub).vm.$emit('select', 'TOWER')
    await flushPromises()
    await w.get('[data-test="error-row-1"]').trigger('click')
    const detail = w.get('[data-test="error-detail-1"]').text()
    expect(detail).toContain('POST /bids/checkout (réponse 503)')
    expect(detail).toContain('abc123def456')
    expect(focus).toHaveBeenCalledWith('STRIPE')
    await w.get('[data-test="error-row-2"]').trigger('click')
    expect(w.find('[data-test="error-detail-1"]').exists()).toBe(false)
    expect(w.get('[data-test="error-detail-2"]').text()).not.toContain('Numéro de requête')
    await w.get('[data-test="error-row-2"]').trigger('click')
    expect(w.find('[data-test="error-detail-2"]').exists()).toBe(false)
    w.unmount()
  })

  it('serveur injoignable : bandeau clair', async () => {
    serve(() => Promise.reject({ status: 502 }))
    const w = await board()
    expect(w.get('[data-test="supervision-banner"]').text()).toContain('Le serveur Yadony ne répond pas')
    expect(w.get('[data-test="supervision-summary"]').text()).toBe('1 service en panne')
    w.unmount()
  })

  it('ancien serveur : page indisponible, sans fausse panne', async () => {
    serve(() => Promise.reject({ status: 404 }))
    const w = await board()
    expect(w.find('[data-test="supervision-unavailable"]').exists()).toBe(true)
    expect(w.findComponent(CityView).exists()).toBe(false)
    w.unmount()
  })

  it('ouvre sur les échanges ; un clic allume le trajet et montre les étapes', async () => {
    const paid = exchange({ id: 7, sqlCount: 6, steps: [step('STRIPE', { durationMs: 380, calls: 2 })] })
    serve(() => Promise.resolve(snapshot()), () => Promise.resolve(page([paid])))
    const w = await board()
    expect(w.get('[data-test="exchange-row-7"]').text()).toContain('Paiement par carte')
    await w.get('[data-test="exchange-row-7"]').trigger('click')
    const sheet = w.get('[data-test="exchange-sheet"]')
    expect(sheet.get('[data-test="exchange-stage-STRIPE"]').text()).toContain('2 fois, 380 ms')
    expect(sheet.get('[data-test="exchange-stage-DATABASE"]').text()).toContain('6 requêtes')
    expect(sheet.text()).toContain('4be1c09d77aa')
    expect(sheet.find('[data-test="exchange-advice"]').exists()).toBe(false)
    expect(highlight).toHaveBeenLastCalledWith(expect.arrayContaining([expect.objectContaining({ road: 'SERVER>STRIPE' })]), true)
    expect(travel).toHaveBeenCalledTimes(1)
    await w.get('[data-test="exchange-replay"]').trigger('click')
    expect(travel).toHaveBeenCalledTimes(2)
    await w.get('[data-test="exchange-close"]').trigger('click')
    expect(w.find('[data-test="service-sheet"]').exists()).toBe(true)
    expect(highlight).toHaveBeenLastCalledWith([], false)
    w.unmount()
  })

  it('échange en échec : dit où ça casse et quoi vérifier ; choisir un bâtiment ferme la fiche', async () => {
    const broken = exchange({ httpStatus: 503, result: 'FAILED', steps: [step('STRIPE', { failures: 1, code: 'TIMEOUT' })] })
    serve(() => Promise.resolve(snapshot()), () => Promise.resolve(page([broken])))
    const w = await board()
    await w.get('[data-test="exchange-row-1"]').trigger('click')
    expect(w.get('[data-test="exchange-advice"]').text()).toContain('Cartes (Stripe). Pas de réponse à temps.')
    w.getComponent(CityStub).vm.$emit('select', 'EMAIL')
    await flushPromises()
    expect(w.find('[data-test="exchange-sheet"]').exists()).toBe(false)
    expect(w.get('[data-test="service-sheet"]').text()).toContain('E-mails')
    w.unmount()
  })

  it('nouveaux échanges : une camionnette chacun, plus d’appels regroupés ; figer garde la liste', async () => {
    vi.useFakeTimers()
    let reads = 0
    const burst = Array.from({ length: 15 }, (_, i) => exchange({ id: 10 + i, kind: null, method: 'GET', route: '/bids/me' }))
    serve(
      () => Promise.resolve(snapshot({ STRIPE: { totalCalls: 10 + reads * 5 } })),
      // Les deux premières lectures sont le départ : tout, puis les actions seules.
      () => Promise.resolve(++reads <= 2 ? page([exchange({ id: 1 })]) : reads === 3 ? page([exchange({ id: 2 }), exchange({ id: 3 }), ...burst], 3) : page([], 3)),
    )
    const w = await board()
    await w.get('[data-test="exchanges-freeze"]').trigger('click')
    await vi.advanceTimersByTimeAsync(5200)
    // Les deux actions, puis six lectures au plus, plus discrètes.
    expect(travel.mock.calls.map(c => c[2])).toEqual([false, false, true, true, true, true, true, true])
    expect(drive).not.toHaveBeenCalled()
    expect(w.find('[data-test="exchange-row-3"]').exists()).toBe(false)
    expect(w.get('[data-test="exchanges-freeze"]').text()).toBe('Reprendre (2)')
    await w.get('[data-test="exchanges-freeze"]').trigger('click')
    expect(w.find('[data-test="exchange-row-3"]').exists()).toBe(true)
    w.unmount()
    vi.useRealTimers()
  })

  it('dit quand c’est calme, sauf si le serveur ne répond plus', async () => {
    const quiet = exchange({ at: '2026-12-25T13:37:00Z' })
    let down = false
    vi.useFakeTimers()
    serve(() => (down ? Promise.reject({ status: 502 }) : Promise.resolve(snapshot())), () => Promise.resolve(page([quiet])))
    const w = await board({ compact: true })
    expect(w.get('[data-test="supervision-activity"]').text()).toBe('Calme : dernière activité il y a\u00A023\u00A0min.')
    down = true
    await vi.advanceTimersByTimeAsync(5200)
    expect(w.find('[data-test="supervision-activity"]').exists()).toBe(false)
    w.unmount()
    vi.useRealTimers()
  })

  it('serveur pas encore à jour : pas d’onglet Échanges, les appels regroupés restent', async () => {
    vi.useFakeTimers()
    let reads = 0
    serve(() => Promise.resolve(snapshot({ STRIPE: { totalCalls: 10 + reads++ } })))
    const w = await board()
    expect(w.find('[data-test="supervision-tab-exchanges"]').exists()).toBe(false)
    expect(w.find('[data-test="service-row-STRIPE"]').exists()).toBe(true)
    await vi.advanceTimersByTimeAsync(5200)
    expect(drive).toHaveBeenCalled()
    w.unmount()
    vi.useRealTimers()
  })

  it('mobile : pas de fiche au départ, retoucher un service la referme, liste par morceaux', async () => {
    const many = Array.from({ length: 45 }, (_, i) => exchange({ id: 45 - i }))
    serve(() => Promise.resolve(snapshot()), () => Promise.resolve(page(many)))
    const w = await board({ compact: true })
    expect(w.find('[data-test="service-sheet"]').exists()).toBe(false)
    expect(w.findAll('[data-test^="exchange-row-"]')).toHaveLength(30)
    await w.get('[data-test="exchanges-more"]').trigger('click')
    expect(w.findAll('[data-test^="exchange-row-"]')).toHaveLength(45)
    expect(w.find('[data-test="exchanges-more"]').exists()).toBe(false)

    await w.get('[data-test="supervision-tab-services"]').trigger('click')
    await w.get('[data-test="service-row-STRIPE"]').trigger('click')
    expect(w.get('[data-test="service-sheet"]').text()).toContain('Cartes (Stripe)')
    await w.get('[data-test="service-row-STRIPE"]').trigger('click')
    expect(w.find('[data-test="service-sheet"]').exists()).toBe(false)
    w.getComponent(CityStub).vm.$emit('select', 'EMAIL')
    await w.get('[data-test="supervision-tab-exchanges"]').trigger('click')
    await w.get('[data-test="exchange-row-45"]').trigger('click')
    await w.get('[data-test="exchange-close"]').trigger('click')
    expect(w.find('[data-test="service-sheet"]').exists()).toBe(false)
    w.unmount()
  })
})
