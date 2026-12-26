import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'

const api = vi.fn()
vi.mock('@/composables/useApi', () => ({ useApi: () => api }))

import { useHistory, type HistoryFilter } from '@/features/supervision/composables/useHistory'
import type { PastPeriod } from '@/features/supervision/lib/period'
import { exchange, historyPage, usage, usagePage } from './fixtures'

const EVENING: PastPeriod = { from: new Date('2026-12-24T18:00:00Z'), to: new Date('2026-12-24T20:00:00Z'), preset: null }
let past: () => Promise<unknown>
let counts: () => Promise<unknown>
const historyCalls = () => api.mock.calls.filter(c => c[0].endsWith('/history')).map(c => c[1].query)

async function start(initial: PastPeriod | null = null) {
  const period = ref(initial)
  const filter = ref<HistoryFilter>({ service: null, everything: false, failed: false })
  let history!: ReturnType<typeof useHistory>
  mount(defineComponent({ setup() { history = useHistory(period, filter); return () => h('div') } }))
  await flushPromises()
  return { period, filter, history }
}

describe('useHistory', () => {
  beforeEach(() => {
    api.mockReset()
    past = () => Promise.resolve(historyPage([exchange({ id: 9 })], 'suite'))
    counts = () => Promise.resolve(usagePage([usage('SMS', { calls: 3 })]))
    api.mockImplementation((url: string) => (url.endsWith('/usage') ? counts() : past()))
  })

  it('demande au départ si le serveur garde un historique, sans lire d’échanges', async () => {
    const { history } = await start()
    expect(history.supported.value).toBe(true)
    expect(historyCalls()).toEqual([])
  })

  it('ancien serveur : pas d’historique, sans erreur affichée', async () => {
    counts = () => Promise.reject({ statusCode: 404 })
    const { history } = await start()
    expect(history.supported.value).toBe(false)
    expect(history.error.value).toBeNull()
  })

  it('période, filtres puis page suivante', async () => {
    const { period, filter, history } = await start()
    period.value = EVENING
    await flushPromises()
    expect(history.byService.value.SMS?.calls).toBe(3)
    expect(historyCalls().at(-1)).toEqual({ from: '2026-12-24T18:00:00.000Z', to: '2026-12-24T20:00:00.000Z' })
    filter.value = { service: 'SMS', everything: true, failed: false }
    await flushPromises()
    expect(historyCalls().at(-1)).toMatchObject({ service: 'SMS', everything: true })
    past = () => Promise.resolve(historyPage([exchange({ id: 8 })]))
    await history.more()
    expect(historyCalls().at(-1)).toMatchObject({ cursor: 'suite', service: 'SMS' })
    expect(history.exchanges.value.map(e => e.id)).toEqual([9, 8])
    expect(history.next.value).toBeNull()
  })

  it('même filtre recalculé : pas de lecture en plus', async () => {
    const { period, filter } = await start()
    period.value = EVENING
    await flushPromises()
    filter.value = { ...filter.value }
    await flushPromises()
    expect(historyCalls()).toHaveLength(1)
  })

  it('une réponse en retard ne remplace pas la période choisie depuis', async () => {
    const { period, history } = await start()
    const late: { list?: (_v: unknown) => void; counts?: (_v: unknown) => void } = {}
    past = () => new Promise((r) => { late.list = r })
    counts = () => new Promise((r) => { late.counts = r })
    period.value = EVENING
    await flushPromises()
    past = () => Promise.resolve(historyPage([exchange({ id: 1 })]))
    counts = () => Promise.resolve(usagePage([usage('SMS', { calls: 1 })]))
    period.value = { ...EVENING, to: new Date('2026-12-24T19:00:00Z') }
    await flushPromises()
    late.list!(historyPage([exchange({ id: 99 })]))
    late.counts!(usagePage([usage('SMS', { calls: 99 })]))
    await flushPromises()
    expect(history.exchanges.value.map(e => e.id)).toEqual([1])
    expect(history.byService.value.SMS?.calls).toBe(1)
  })

  it('dit quand l’historique commence après le début demandé, ou n’est pas prêt', async () => {
    counts = () => Promise.resolve(usagePage([], { available: false, since: '2026-12-24T19:00:00Z' }))
    const { period, history } = await start()
    expect(history.startsAt.value).toBeNull()
    period.value = EVENING
    await flushPromises()
    expect(history.startsAt.value).toBe('2026-12-24T19:00:00Z')
    expect(history.pending.value).toBe(true)
  })

  it('échec : le dit, et la lecture suivante efface le message', async () => {
    const { period, history } = await start()
    past = () => Promise.reject({ status: 500 })
    counts = () => Promise.reject({ status: 500 })
    period.value = EVENING
    await flushPromises()
    expect(history.error.value).toBeTruthy()
    expect(history.loading.value).toBe(false)
    past = () => Promise.resolve(historyPage())
    counts = () => Promise.resolve(usagePage())
    period.value = { ...EVENING }
    await flushPromises()
    expect(history.error.value).toBeNull()
  })
})
