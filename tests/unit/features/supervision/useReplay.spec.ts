import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'

const api = vi.fn()
vi.mock('@/composables/useApi', () => ({ useApi: () => api }))

import { MAX_PER_TICK, TICK_MS, useReplay } from '@/features/supervision/composables/useReplay'
import type { Exchange } from '@/features/supervision/types/index'
import { exchange, historyPage } from './fixtures'

const FROM = Date.parse('2026-12-24T18:00:00Z')
const HOUR = { from: new Date(FROM), to: new Date(FROM + 3_600_000), preset: null }
const at = (id: number, seconds: number, over: Partial<Exchange> = {}) => exchange({ id, at: new Date(FROM + seconds * 1000).toISOString(), ...over })
const played = vi.fn<(_e: Exchange[]) => void>()
const ids = () => played.mock.calls.flatMap(c => c[0].map(e => e.id))
let wrapper: ReturnType<typeof mount>

function start() {
  let r!: ReturnType<typeof useReplay>
  wrapper = mount(defineComponent({ setup() { r = useReplay(played); return () => h('div') } }))
  r.open(HOUR)
  return r
}
const ticks = (n: number) => vi.advanceTimersByTimeAsync(n * TICK_MS)

describe('useReplay', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    api.mockReset()
    played.mockReset()
  })
  afterEach(() => {
    wrapper.unmount()
    vi.useRealTimers()
  })

  it('rien n’est lu ni joué avant « Rejouer »', async () => {
    const r = start()
    await ticks(10)
    expect(api).not.toHaveBeenCalled()
    expect(r.position.value).toBe(FROM)
    expect(r.playing.value).toBe(false)
  })

  it('rend chaque échange à son heure, dans l’ordre, du plus ancien au plus récent', async () => {
    api.mockResolvedValue(historyPage([at(1, 5), at(2, 25)]))
    const r = start()
    r.skipQuiet.value = false
    r.play()
    // ×10 : un battement avance de 2 s.
    await ticks(2)
    expect(ids()).toEqual([])
    await ticks(1)
    expect(ids()).toEqual([1])
    await ticks(10)
    expect(ids()).toEqual([1, 2])
    expect(api.mock.calls[0]![1].query).toMatchObject({ everything: true, oldestFirst: true })
    expect(r.playing.value).toBe(true)
  })

  it('saute les moments calmes, puis s’arrête à la fin ; rejouer repart du début', async () => {
    api.mockResolvedValue(historyPage([at(1, 5), at(2, 3000)]))
    const r = start()
    r.play()
    await ticks(10)
    expect(ids()).toEqual([1, 2])
    expect(r.playing.value).toBe(false)
    expect(r.progress.value).toBe(1)
    r.play()
    await ticks(10)
    expect(ids()).toEqual([1, 2, 1, 2])
  })

  it('va jusqu’au bout même sans échange, au rythme choisi', async () => {
    api.mockResolvedValue(historyPage())
    const r = start()
    r.skipQuiet.value = false
    r.speed.value = 60
    r.play()
    r.play()
    await ticks(301)
    expect(r.position.value).toBe(HOUR.to.getTime())
    expect(r.playing.value).toBe(false)
  })

  it('moment chargé : les échecs et les actions d’abord, et la page le dit', async () => {
    const burst = Array.from({ length: 6 }, (_, i) => at(i + 1, 1, { kind: null }))
    api.mockResolvedValue(historyPage([...burst, at(7, 1), at(8, 1, { result: 'FAILED' })]))
    const r = start()
    r.play()
    await ticks(3)
    expect(ids().slice(0, 2)).toEqual([8, 7])
    expect(played.mock.calls[0]![0]).toHaveLength(MAX_PER_TICK)
    expect(r.partial.value).toBe(true)
  })

  it('lit la page suivante à l’avance et attend qu’elle arrive, sans sauter d’échange', async () => {
    let answer: (_v: unknown) => void = () => {}
    api.mockResolvedValueOnce(historyPage([at(1, 2)], 'suite'))
    api.mockReturnValueOnce(new Promise((r) => { answer = r }))
    const r = start()
    r.play()
    await ticks(20)
    expect(api.mock.calls[1]![1].query.cursor).toBe('suite')
    expect(r.position.value).toBeLessThanOrEqual(FROM + 2000)
    answer(historyPage([at(2, 4)]))
    await ticks(5)
    expect(ids()).toEqual([1, 2])
  })

  it('choisir un moment repart de là ; une réponse d’avant est ignorée', async () => {
    let answer: (_v: unknown) => void = () => {}
    api.mockReturnValueOnce(new Promise((r) => { answer = r }))
    api.mockResolvedValue(historyPage([at(5, 1801)]))
    const r = start()
    r.play()
    r.seek(FROM + 1_800_000)
    expect(r.progress.value).toBe(0.5)
    answer(historyPage([at(1, 1)]))
    await ticks(3)
    expect(ids()).toEqual([5])
    expect(api.mock.calls[1]![1].query.from).toBe(new Date(FROM + 1_800_000).toISOString())
    r.seek(FROM - 5000)
    expect(r.position.value).toBe(FROM)
  })

  it('lecture ratée : s’arrête et le dit ; relancer réessaie', async () => {
    api.mockRejectedValueOnce({ status: 500 }).mockResolvedValue(historyPage([at(1, 1)]))
    const r = start()
    r.play()
    await ticks(1)
    expect(r.playing.value).toBe(false)
    expect(r.error.value).toBeTruthy()
    r.play()
    await ticks(3)
    expect(r.error.value).toBeNull()
    expect(ids()).toEqual([1])
  })

  it('retour au direct : tout s’arrête', async () => {
    api.mockResolvedValue(historyPage([at(1, 1)]))
    const r = start()
    r.play()
    r.open(null)
    r.play()
    r.seek(FROM)
    await ticks(5)
    expect(r.playing.value).toBe(false)
    expect(r.progress.value).toBe(0)
    expect(played).not.toHaveBeenCalled()
  })
})
