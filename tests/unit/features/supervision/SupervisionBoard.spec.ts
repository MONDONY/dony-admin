import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'

const api = vi.fn()
vi.mock('@/composables/useApi', () => ({ useApi: () => api }))
const focus = vi.fn()

import SupervisionBoard from '@/features/supervision/components/SupervisionBoard.vue'
import CityView from '@/features/supervision/components/CityView.vue'
import { exchange, failure, historyPage, page, snapshot, step, usage, usagePage } from './fixtures'

const travel = vi.fn()
const highlight = vi.fn()
const drive = vi.fn()
const clear = vi.fn()
/** Réponses par adresse : l'état des services et les échanges sont lus séparément. */
const missing = () => Promise.reject({ status: 404 })
interface Past { usage: () => Promise<unknown>; history: (_query: Record<string, unknown>) => Promise<unknown> }
function serve(state: () => Promise<unknown>, exchanges: () => Promise<unknown> = missing, past?: Past) {
  api.mockImplementation((url: string, options: { query: Record<string, unknown> }) => {
    if (url.endsWith('/usage')) return past ? past.usage() : missing()
    if (url.endsWith('/history')) return past ? past.history(options.query) : missing()
    return url.endsWith('/exchanges') ? exchanges() : state()
  })
}

const CityStub = defineComponent({
  name: 'CityStub',
  props: { states: Object, selected: String, alarm: Boolean },
  emits: ['select'],
  setup(_p, { expose }) { expose({ focus, drive, travel, highlight, clear }); return () => h('div') },
})

async function board(props = {}) {
  const w = mount(SupervisionBoard, { props, global: { stubs: { CityView: CityStub } } })
  await flushPromises()
  return w
}

describe('SupervisionBoard', () => {
  beforeEach(() => { api.mockReset(); for (const f of [focus, drive, travel, highlight, clear]) f.mockReset() })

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
    expect(w.get('[data-test="exchange-advice"]').text()).toContain('Stripe (cartes). Pas de réponse à temps.')
    w.getComponent(CityStub).vm.$emit('select', 'EMAIL')
    await flushPromises()
    expect(w.find('[data-test="exchange-sheet"]').exists()).toBe(false)
    expect(w.get('[data-test="service-sheet"]').text()).toContain('Resend (e-mails)')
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
    expect(w.get('[data-test="service-sheet"]').text()).toContain('Stripe (cartes)')
    await w.get('[data-test="service-row-STRIPE"]').trigger('click')
    expect(w.find('[data-test="service-sheet"]').exists()).toBe(false)
    w.getComponent(CityStub).vm.$emit('select', 'EMAIL')
    await w.get('[data-test="supervision-tab-exchanges"]').trigger('click')
    await w.get('[data-test="exchange-row-45"]').trigger('click')
    await w.get('[data-test="exchange-close"]').trigger('click')
    expect(w.find('[data-test="service-sheet"]').exists()).toBe(false)
    w.unmount()
  })

  describe('période passée', () => {
    const paid = exchange({ id: 70, steps: [step('STRIPE')] })
    const counts = usagePage([usage('SERVER', { calls: 1200, failures: 3 }), usage('SMS', { calls: 7, failures: 1 }), usage('DATABASE', { calls: 1, averageMs: null })])
    const queries: Record<string, unknown>[] = []
    const past = (over: Partial<Past> = {}): Past => ({
      usage: () => Promise.resolve(counts),
      history: (query) => { queries.push(query); return Promise.resolve(historyPage([paid], query.cursor ? null : 'suite')) }, ...over,
    })
    async function open(preset: string, over: Partial<Past> = {}, props = {}) {
      queries.length = 0
      serve(() => Promise.resolve(snapshot({ STRIPE: { state: 'DOWN' } })), () => Promise.resolve(page([exchange({ id: 1 }), exchange({ id: 2, steps: [step('SMS')] })])), past(over))
      const w = await board(props)
      await w.get(`[data-test="period-${preset}"]`).trigger('click')
      await flushPromises()
      return w
    }

    it('serveur sans historique : pas de choix de période', async () => {
      serve(() => Promise.resolve(snapshot()), () => Promise.resolve(page([exchange()])))
      const w = await board()
      expect(w.find('[data-test="period-live"]').exists()).toBe(false)
      w.unmount()
    })

    it('comptages par service, sans mélanger l’état du direct', async () => {
      const w = await open('1h')
      expect(clear).toHaveBeenCalled()
      expect(w.get('[data-test="supervision-summary"]').text()).toMatch(/^Du .+ au .+$/)
      expect(w.get('[data-test="past-total"]').text()).toMatch(/^1\s200 demandes reçues par le serveur, 3 échecs\.$/)
      expect(w.getComponent(CityStub).props()).toMatchObject({ states: {}, alarm: false })
      await w.get('[data-test="supervision-tab-services"]').trigger('click')
      expect(w.findAll('[data-test^="usage-row-"]')[0]!.attributes('data-test')).toBe('usage-row-SERVER')
      expect(w.get('[data-test="usage-row-SMS"]').text()).toContain('7 appels')
      expect(w.get('[data-test="usage-row-SMS"]').text()).toContain('1 échec')
      expect(w.get('[data-test="usage-row-DATABASE"]').text()).toContain('1 requête')
      expect(w.get('[data-test="usage-row-CALLS"]').text()).toContain('0 appel')
      await w.get('[data-test="usage-row-CALLS"]').trigger('click')
      expect(w.get('[data-test="sheet-usage"]').text()).toContain('Appels sur la période0')
      w.unmount()
    })

    it('« Voir ses échanges » filtre sur le serveur ; la puce retire le filtre ; page suivante', async () => {
      const w = await open('1h')
      await w.get('[data-test="supervision-tab-services"]').trigger('click')
      await w.get('[data-test="usage-row-SMS"]').trigger('click')
      await w.get('[data-test="sheet-browse"]').trigger('click')
      await flushPromises()
      expect(queries.at(-1)).toMatchObject({ service: 'SMS', everything: true })
      expect(w.find('[data-test="exchanges-freeze"]').exists()).toBe(false)
      await w.get('[data-test="exchanges-more"]').trigger('click')
      await flushPromises()
      expect(queries.at(-1)).toMatchObject({ cursor: 'suite' })
      await w.get('[data-test="exchanges-clear-service"]').trigger('click')
      await flushPromises()
      expect(queries.at(-1)).not.toHaveProperty('service')
      await w.get('[data-test="supervision-tab-errors"]').trigger('click')
      await flushPromises()
      expect(queries.at(-1)).toMatchObject({ failed: true })
      expect(w.find('[data-test="exchanges-all"]').exists()).toBe(false)
      w.unmount()
    })

    it('en direct, le même bouton filtre la liste déjà lue', async () => {
      const w = await open('live')
      await w.get('[data-test="supervision-tab-services"]').trigger('click')
      await w.get('[data-test="service-row-SMS"]').trigger('click')
      await w.get('[data-test="sheet-browse"]').trigger('click')
      expect(w.find('[data-test="exchange-row-2"]').exists()).toBe(true)
      expect(w.find('[data-test="exchange-row-1"]').exists()).toBe(false)
      await w.get('[data-test="supervision-tab-services"]').trigger('click')
      await w.get('[data-test="service-row-CALLS"]').trigger('click')
      await w.get('[data-test="sheet-browse"]').trigger('click')
      expect(w.get('[data-test="exchanges-empty"]').text()).toContain('Aucun échange récent avec ce service')
      w.unmount()
    })

    it('rejoue dans la ville, se met en pause pour regarder un échange, puis revient au direct', async () => {
      vi.useFakeTimers()
      const w = await open('1h', { history: () => Promise.resolve(historyPage([exchange({ id: 70, at: new Date().toISOString() }), exchange({ id: 71, at: new Date().toISOString(), kind: null })])) })
      await w.get('[data-test="replay-toggle"]').trigger('click')
      expect(w.get('[data-test="replay-toggle"]').text()).toBe('Pause')
      expect(highlight).toHaveBeenLastCalledWith([], true)
      await w.get('[data-test="replay-toggle"]').trigger('click')
      await w.get('[data-test="replay-toggle"]').trigger('click')
      await vi.advanceTimersByTimeAsync(1000)
      expect(travel.mock.calls.map(c => c[2])).toEqual([false, true])
      const timeline = w.get('[data-test="replay-timeline"]')
      ;(timeline.element as HTMLInputElement).value = '500'
      await timeline.trigger('change')
      await w.get('[data-test="replay-speed-60"]').trigger('click')
      await w.get('#replay-skip').setValue(false)
      await w.get('[data-test="replay-toggle"]').trigger('click')
      await w.get('[data-test="exchange-row-70"]').trigger('click')
      expect(w.get('[data-test="replay-toggle"]').text()).toBe('Rejouer')
      expect(w.find('[data-test="exchange-sheet"]').exists()).toBe(true)
      await w.get('[data-test="replay-live"]').trigger('click')
      expect(w.find('[data-test="replay-bar"]').exists()).toBe(false)
      expect(w.get('[data-test="supervision-summary"]').text()).toBe('1 service en panne')
      w.unmount()
      vi.useRealTimers()
    })

    it('le direct ne dessine rien pendant qu’on regarde le passé', async () => {
      vi.useFakeTimers()
      let id = 10
      serve(() => Promise.resolve(snapshot()), () => Promise.resolve(page([exchange({ id: id++ })])), past())
      const w = await board()
      await w.get('[data-test="period-1h"]').trigger('click')
      await vi.advanceTimersByTimeAsync(6000)
      expect(travel).not.toHaveBeenCalled()
      await w.get('[data-test="period-live"]').trigger('click')
      await vi.advanceTimersByTimeAsync(3000)
      expect(travel).toHaveBeenCalled()
      w.unmount()
      vi.useRealTimers()
    })

    it('plus de 24 h : pas de rejeu, un bouton ramène au dernier jour ; ancien : lectures effacées', async () => {
      const w = await open('30d', { usage: () => Promise.resolve({ ...counts, since: '2020-01-01T00:00:00Z' }) })
      expect(w.find('[data-test="replay-bar"]').exists()).toBe(false)
      expect(w.get('[data-test="past-note"]').text()).toContain('Au-delà de 7 jours')
      await w.get('[data-test="replay-last-day"]').trigger('click')
      expect(w.find('[data-test="replay-bar"]').exists()).toBe(true)
      expect(w.find('[data-test="past-note"]').exists()).toBe(false)
      w.unmount()
    })

    it('dit ce que l’historique ne sait pas : début, pas prêt, rien, échec de lecture', async () => {
      const empty = () => Promise.resolve(historyPage())
      let w = await open('24h', { usage: () => Promise.resolve(usagePage([], { since: new Date().toISOString() })), history: empty }, { compact: true })
      expect(w.get('[data-test="past-note"]').text()).toContain('L’historique commence le')
      expect(w.get('[data-test="past-total"]').text()).toBe('Aucune demande reçue par le serveur.')
      expect(w.get('[data-test="exchanges-empty"]').text()).toContain('Aucune action sur cette période')
      await w.get('[data-test="exchanges-all"]').trigger('click')
      await flushPromises()
      expect(w.get('[data-test="exchanges-empty"]').text()).toBe('Aucun échange sur cette période.')
      await w.get('[data-test="supervision-tab-errors"]').trigger('click')
      await flushPromises()
      expect(w.get('[data-test="exchanges-empty"]').text()).toBe('Aucun échec sur cette période.')
      w.unmount()
      w = await open('1h', { usage: () => Promise.resolve(usagePage([], { available: false, since: null })) })
      expect(w.get('[data-test="past-note"]').text()).toContain('pas encore prêt')
      w.unmount()
      w = await open('1h', { history: () => Promise.reject({ status: 500 }) })
      expect(w.find('[data-test="supervision-banner"]').exists()).toBe(true)
      w.unmount()
    })

    it('jour et heures au choix ; une période à venir est refusée', async () => {
      const w = await open('custom')
      expect((w.get('#period-end').element as HTMLInputElement).value <= new Date().toTimeString().slice(0, 5)).toBe(true)
      await w.get('#period-day').setValue('2090-01-01')
      await w.get('[data-test="period-form"]').trigger('submit')
      expect(w.find('[data-test="period-invalid"]').exists()).toBe(true)
      const day = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10)
      await w.get('#period-day').setValue(day)
      await w.get('#period-start').setValue('08:00')
      await w.get('#period-end').setValue('09:30')
      await w.get('[data-test="period-form"]').trigger('submit')
      expect(w.find('[data-test="period-form"]').exists()).toBe(false)
      expect(w.get('[data-test="period-custom"]').text()).toMatch(/08:00 à .+09:30/)
      expect(w.find('[data-test="replay-bar"]').exists()).toBe(true)
      w.unmount()
    })
  })
})
