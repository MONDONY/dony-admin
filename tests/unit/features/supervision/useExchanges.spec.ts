import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'

const api = vi.fn()
vi.mock('@/composables/useApi', () => ({ useApi: () => api }))

import { EXCHANGES_POLL_MS, useExchanges } from '@/features/supervision/composables/useExchanges'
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

  it('ne demande que les nouveautés, met à jour les échanges complétés, n’annonce que les nouveaux', async () => {
    api
      .mockResolvedValueOnce(page([exchange({ id: 2 }), exchange({ id: 1 })], 2))
      .mockResolvedValueOnce(page([exchange({ id: 4 }), exchange({ id: 3 }), exchange({ id: 1, steps: [step('NOTIFICATIONS')] })], 5))
      .mockResolvedValue(page([], 5))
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
    expect(asked().map(q => q.after)).toEqual([0, 2, 5])
  })

  it('serveur redémarré : repart d’une liste vide, sans fausses nouveautés', async () => {
    api
      .mockResolvedValueOnce(page([exchange({ id: 90 })], 90))
      .mockResolvedValueOnce(page([], 1, '2026-12-25T13:59:00Z'))
      .mockResolvedValue(page([exchange({ id: 1 })], 1, '2026-12-25T13:59:00Z'))
    const s = start()
    await flushPromises()
    await poll()
    expect(ids(s)).toEqual([])
    await poll()
    expect(ids(s)).toEqual([1])
    expect(asked().map(q => q.after)).toEqual([0, 90, 0])
    expect(onNew).not.toHaveBeenCalled()
  })

  it('passer à « Tout » relit depuis le début et ignore la réponse demandée avant', async () => {
    let late!: (_p: unknown) => void
    api.mockReturnValueOnce(new Promise((r) => { late = r })).mockResolvedValue(page([exchange({ id: 5, kind: null })], 5))
    const s = start()
    s.everything.value = true
    await flushPromises()
    await vi.advanceTimersByTimeAsync(1)
    late(page([exchange({ id: 1 })], 1))
    await flushPromises()
    expect(ids(s)).toEqual([5])
    expect(asked().at(-1)).toEqual({ after: 0, everything: true })
  })

  it('figer garde la liste et compte ce qui attend', async () => {
    api.mockResolvedValueOnce(page([exchange({ id: 1 })], 1)).mockResolvedValueOnce(page([exchange({ id: 2 })], 2)).mockResolvedValue(page([], 2))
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
    expect(api).toHaveBeenCalledTimes(1)
    hidden = false
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(1)
    expect(api).toHaveBeenCalledTimes(2)
  })
})
