import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'

const api = vi.fn()
vi.mock('@/composables/useApi', () => ({ useApi: () => api }))

import { POLL_CHECKING_MS, POLL_MS, useSupervision, type Activity } from '@/features/supervision/composables/useSupervision'
import { failure, snapshot } from './fixtures'

let hidden = false
const activity = vi.fn<(_a: Activity[]) => void>()
let wrapper: ReturnType<typeof mount> | null = null

function start() {
  let api!: ReturnType<typeof useSupervision>
  wrapper = mount(defineComponent({ setup() { api = useSupervision(activity); return () => h('div') } }))
  return api
}

describe('useSupervision', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    api.mockReset()
    activity.mockReset()
    hidden = false
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
  })
  afterEach(() => {
    wrapper?.unmount()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('lit au montage puis toutes les 5 s, plus vite quand une vérification est en cours', async () => {
    api.mockResolvedValueOnce(snapshot({}, { checking: true })).mockResolvedValue(snapshot())
    const s = start()
    expect(s.loading.value).toBe(true)
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/admin/supervision', { timeout: 10_000, retry: 0 })
    expect(s.states.value).toMatchObject({ ENTRANCE: 'UP', SERVER: 'UP', STRIPE: 'UP' })
    await vi.advanceTimersByTimeAsync(POLL_CHECKING_MS)
    expect(api).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(POLL_CHECKING_MS)
    expect(api).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(POLL_MS)
    expect(api).toHaveBeenCalledTimes(3)
  })

  it('s’arrête quand l’onglet est caché, reprend au retour, et cesse au démontage', async () => {
    api.mockResolvedValue(snapshot())
    start()
    await flushPromises()
    hidden = true
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(POLL_MS * 4)
    expect(api).toHaveBeenCalledTimes(1)
    hidden = false
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
    expect(api).toHaveBeenCalledTimes(2)
    wrapper!.unmount()
    wrapper = null
    await vi.advanceTimersByTimeAsync(POLL_MS * 4)
    expect(api).toHaveBeenCalledTimes(2)
  })

  it('l’activité est l’écart entre deux lectures, avec les nouvelles erreurs', async () => {
    api
      .mockResolvedValueOnce(snapshot({ STRIPE: { totalCalls: 10 } }))
      .mockResolvedValueOnce(snapshot({ STRIPE: { totalCalls: 13 } }, { errors: [failure({ id: 7 })] }))
      .mockResolvedValue(snapshot({ STRIPE: { totalCalls: 1 } }, { startedAt: '2026-12-25T13:59:00Z' }))
    start()
    await flushPromises()
    expect(activity).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(POLL_MS)
    expect(activity).toHaveBeenCalledWith([
      { service: 'STRIPE', calls: 1, failed: true },
      { service: 'STRIPE', calls: 3, failed: false },
    ])
    // Redémarrage : compteurs repartis de zéro, aucune activité inventée.
    await vi.advanceTimersByTimeAsync(POLL_MS)
    expect(activity).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['réseau coupé', {}, 'UNREACHABLE', { ENTRANCE: 'DOWN', SERVER: 'DOWN', STRIPE: 'UNKNOWN' }],
    ['502 de l’entrée', { status: 502 }, 'SERVER_DOWN', { ENTRANCE: 'UP', SERVER: 'DOWN', STRIPE: 'UNKNOWN' }],
    ['base muette', { statusCode: 503, data: { code: 'service-busy' } }, 'DATABASE_DOWN', { ENTRANCE: 'UP', SERVER: 'UP', DATABASE: 'DOWN', STRIPE: 'UNKNOWN' }],
  ])('%s : dit où la liaison casse, puis se rétablit', async (_name, error, link, states) => {
    api.mockResolvedValueOnce(snapshot()).mockRejectedValueOnce(error).mockResolvedValue(snapshot())
    const s = start()
    await flushPromises()
    await vi.advanceTimersByTimeAsync(POLL_MS)
    expect(s.link.value).toBe(link)
    expect(s.states.value).toMatchObject(states)
    await vi.advanceTimersByTimeAsync(POLL_MS)
    expect(s.link.value).toBe('OK')
    expect(s.states.value.STRIPE).toBe('UP')
  })

  it('serveur pas encore à jour (404) : indisponible, sans relancer', async () => {
    api.mockRejectedValue({ status: 404 })
    const s = start()
    await flushPromises()
    expect(s.unavailable.value).toBe(true)
    expect(s.states.value).toEqual({})
    await vi.advanceTimersByTimeAsync(POLL_MS * 3)
    expect(api).toHaveBeenCalledTimes(1)
  })

  it('autre refus : message du serveur', async () => {
    api.mockRejectedValue({ status: 403, data: { detail: 'Accès refusé' } })
    const s = start()
    await flushPromises()
    expect(s.error.value).toBe('Accès refusé')
    expect(s.link.value).toBe('OK')
  })

  it('une erreur de moins de 5 minutes allume la tour', async () => {
    api.mockResolvedValueOnce(snapshot({}, { errors: [failure()] }))
      .mockResolvedValue(snapshot({}, { errors: [failure({ at: '2026-12-25T13:00:00Z' })] }))
    const s = start()
    expect(s.recentError.value).toBe(false)
    await flushPromises()
    expect(s.recentError.value).toBe(true)
    await vi.advanceTimersByTimeAsync(POLL_MS)
    expect(s.recentError.value).toBe(false)
  })
})
