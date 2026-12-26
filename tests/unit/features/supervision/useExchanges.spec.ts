import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'

const api = vi.fn()
vi.mock('@/composables/useApi', () => ({ useApi: () => api }))

import { EXCHANGES_POLL_MS, MAX_READINGS, useExchanges } from '@/features/supervision/composables/useExchanges'
import type { Exchange } from '@/features/supervision/types/index'
import { exchange, page, step } from './fixtures'

const onNew = vi.fn<(_e: Exchange[]) => void>()
let hidden = false
let wrapper: ReturnType<typeof mount> | null = null
function start() {
  let api!: ReturnType<typeof useExchanges>
  wrapper = mount(defineComponent({ setup() { api = useExchanges(onNew); return () => h('div') } }))
  return api
}
const asked = () => api.mock.calls.map(c => (c[1] as { query: { after: number; everything: boolean } }).query)
const poll = () => vi.advanceTimersByTimeAsync(EXCHANGES_POLL_MS)
const ids = (s: ReturnType<typeof useExchanges>) => s.exchanges.value.map(e => e.id)

describe('useExchanges', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    api.mockReset()
    onNew.mockReset()
    hidden = false
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
  })
  afterEach(() => {
    wrapper?.unmount()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  /** Première lecture : tout, puis les actions seules. Ensuite : les pages, l'une après l'autre. */
  function serve(first: unknown, actions: unknown, ...next: unknown[]) {
    api.mockResolvedValueOnce(first).mockResolvedValueOnce(actions)
    for (const p of next) api.mockResolvedValueOnce(p)
    api.mockResolvedValue(next.at(-1) ?? page([], 99))
  }
  const reading = (id: number, over = {}) => exchange({ id, kind: null, method: 'GET', route: '/bids/me', ...over })

  it('ne demande que les nouveautés, met à jour les échanges complétés, n’annonce que les nouveaux', async () => {
    serve(
      page([exchange({ id: 2 }), exchange({ id: 1 })], 2), page([exchange({ id: 2 }), exchange({ id: 1 })], 2),
      page([exchange({ id: 4 }), exchange({ id: 3 }), exchange({ id: 1, steps: [step('NOTIFICATIONS')] })], 5),
      page([], 5),
    )
    const s = start()
    await flushPromises()
    expect(s.supported.value).toBe(true)
    expect(onNew).not.toHaveBeenCalled()
    await poll()
    expect(ids(s)).toEqual([4, 3, 2, 1])
    expect(s.latest(1)?.steps).toHaveLength(1)
    expect(onNew.mock.calls[0]![0].map(e => e.id)).toEqual([3, 4])
    await poll()
    expect(onNew).toHaveBeenCalledTimes(1)
    expect(asked()).toEqual([
      { after: 0, everything: true }, { after: 0, everything: false }, { after: 2, everything: true }, { after: 5, everything: true },
    ])
  })

  it('la liste se limite aux actions, mais les lectures sont annoncées et comptent comme activité', async () => {
    serve(page([reading(9)], 9), page([exchange({ id: 3 })], 9), page([reading(10, { at: '2026-12-25T14:05:00Z' })], 10), page([], 10))
    const s = start()
    await flushPromises()
    expect(ids(s)).toEqual([3])
    await poll()
    expect(onNew.mock.calls[0]![0].map(e => e.id)).toEqual([10])
    expect(ids(s)).toEqual([3])
    expect(s.lastAt.value).toBe('2026-12-25T14:05:00Z')
    s.everything.value = true
    expect(ids(s)).toEqual([10, 9, 3])
  })

  it('une rafale de lectures ne chasse aucune action, et une lecture en échec est montrée', async () => {
    const burst = Array.from({ length: MAX_READINGS + 50 }, (_, i) => reading(100 + i))
    serve(page([], 1), page([exchange({ id: 1 })], 1), page([...burst, reading(500, { result: 'FAILED' })], 500), page([], 500))
    const s = start()
    await flushPromises()
    await poll()
    expect(ids(s)).toEqual([500, 1])
    s.everything.value = true
    expect(ids(s)).toHaveLength(MAX_READINGS + 2)
  })

  it('serveur redémarré : repart d’une liste vide, sans fausses nouveautés', async () => {
    const again = '2026-12-25T13:59:00Z'
    serve(page([exchange({ id: 90 })], 90), page([], 90), page([], 1, again), page([exchange({ id: 1 })], 1, again))
    const s = start()
    await flushPromises()
    await poll()
    expect(ids(s)).toEqual([])
    expect(s.lastAt.value).toBeNull()
    await poll()
    expect(ids(s)).toEqual([1])
    expect(asked().map(q => q.after)).toEqual([0, 0, 90, 0, 0])
    expect(onNew).not.toHaveBeenCalled()
  })

  it('figer garde la liste et compte ce qui attend', async () => {
    serve(page([exchange({ id: 1 })], 1), page([], 1), page([exchange({ id: 2 }), reading(3)], 3), page([], 3))
    const s = start()
    await flushPromises()
    s.toggleFreeze()
    await poll()
    expect([s.isFrozen.value, s.waiting.value, ids(s)]).toEqual([true, 1, [1]])
    s.toggleFreeze()
    expect([s.isFrozen.value, s.waiting.value, ids(s)]).toEqual([false, 0, [2, 1]])
  })

  it('404 : non pris en charge, n’insiste pas ; autre échec : réessaie', async () => {
    api.mockRejectedValueOnce({ status: 502 }).mockRejectedValue({ statusCode: 404 })
    const s = start()
    await flushPromises()
    expect(s.supported.value).toBeNull()
    await poll()
    expect(s.supported.value).toBe(false)
    await poll()
    expect(api).toHaveBeenCalledTimes(2)
  })

  it('onglet caché : plus de lecture, reprise au retour', async () => {
    api.mockResolvedValue(page())
    start()
    await flushPromises()
    hidden = true
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(EXCHANGES_POLL_MS * 4)
    expect(api).toHaveBeenCalledTimes(2)
    hidden = false
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(1)
    expect(api).toHaveBeenCalledTimes(3)
  })
})
