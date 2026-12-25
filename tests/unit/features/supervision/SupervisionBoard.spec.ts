import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'

const api = vi.fn()
vi.mock('@/composables/useApi', () => ({ useApi: () => api }))
const focus = vi.fn()

import SupervisionBoard from '@/features/supervision/components/SupervisionBoard.vue'
import CityView from '@/features/supervision/components/CityView.vue'
import { failure, snapshot } from './fixtures'

const CityStub = defineComponent({
  name: 'CityStub',
  props: { states: Object, selected: String, alarm: Boolean },
  emits: ['select'],
  setup(_p, { expose }) { expose({ focus, drive: vi.fn() }); return () => h('div') },
})

async function board() {
  const w = mount(SupervisionBoard, { global: { stubs: { CityView: CityStub } } })
  await flushPromises()
  return w
}

describe('SupervisionBoard', () => {
  beforeEach(() => { api.mockReset(); focus.mockReset() })

  it('tout va bien : le dit, avec un état par service', async () => {
    api.mockResolvedValue(snapshot({ MOBILE_MONEY: { state: 'DISABLED' }, EMAIL: { state: 'UNKNOWN', averageMs: null } }))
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
    api.mockResolvedValue(snapshot({
      STRIPE: { state: 'DOWN', recentFailures: 3, lastFailureCode: '401', lastFailureAt: '2026-12-25T13:58:00Z' },
      EMAIL: { state: 'DOWN' },
    }))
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
    api.mockResolvedValue(snapshot({}, { errors: [failure(), failure({ id: 2, service: 'SERVER', code: 'NullPointerException', route: null, requestId: null })] }))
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
    api.mockRejectedValue({ status: 502 })
    const w = await board()
    expect(w.get('[data-test="supervision-banner"]').text()).toContain('Le serveur Yadony ne répond pas')
    expect(w.get('[data-test="supervision-summary"]').text()).toBe('1 service en panne')
    w.unmount()
  })

  it('ancien serveur : page indisponible, sans fausse panne', async () => {
    api.mockRejectedValue({ status: 404 })
    const w = await board()
    expect(w.find('[data-test="supervision-unavailable"]').exists()).toBe(true)
    expect(w.findComponent(CityView).exists()).toBe(false)
    w.unmount()
  })
})
