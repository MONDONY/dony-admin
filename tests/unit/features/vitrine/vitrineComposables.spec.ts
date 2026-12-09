import { describe, it, expect, vi, beforeEach } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const svc = vi.hoisted(() => ({ listPending: vi.fn(), approve: vi.fn(), reject: vi.fn() }))
vi.mock('@/features/vitrine/services/vitrineService', () => ({ vitrineService: svc }))

import { useVitrineDecision } from '@/features/vitrine/composables/useVitrineDecision'
import { useNavVitrineCount, useVitrinePendingStore } from '@/features/vitrine/composables/useVitrinePending'
import { VITRINE_ALREADY_HANDLED } from '@/features/vitrine/types/index'

describe('useVitrineDecision', () => {
  it('succès : true, plus occupé', async () => {
    const d = useVitrineDecision()
    const p = d.run(() => Promise.resolve())
    expect(d.busy.value).toBe(true)
    expect(await p).toBe(true)
    expect(d.busy.value).toBe(false)
    expect(d.error.value).toBeNull()
  })

  it('409 : « Déjà traitée », et l’appelant relit la liste', async () => {
    const onStale = vi.fn()
    const d = useVitrineDecision({ onStale })
    const ok = await d.run(() => Promise.reject(Object.assign(new Error('409'), { statusCode: 409, data: { detail: 'Poster is not pending' } })))
    expect(ok).toBe(false)
    expect(d.error.value).toBe(VITRINE_ALREADY_HANDLED)
    expect(d.error.value).toContain('Déjà traitée')
    expect(onStale).toHaveBeenCalledTimes(1)
  })

  it('autre erreur : le detail du ProblemDetail, sinon le repli', async () => {
    const d = useVitrineDecision()
    await d.run(() => Promise.reject(Object.assign(new Error('422'), { statusCode: 422, data: { detail: 'Motif inconnu.' } })))
    expect(d.error.value).toBe('Motif inconnu.')
    await d.run(() => Promise.reject(new Error('[POST] "x": 500')), 'Le refus n’a pas pu être enregistré')
    expect(d.error.value).toBe('Le refus n’a pas pu être enregistré')
    d.clearError()
    expect(d.error.value).toBeNull()
  })

  it('back sans la route : indisponible, sans message d’erreur', async () => {
    const d = useVitrineDecision()
    await d.run(() => Promise.reject(Object.assign(new Error('404'), { statusCode: 404 })))
    expect(d.unavailable.value).toBe(true)
    expect(d.error.value).toBeNull()
  })
})

describe('useNavVitrineCount', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    svc.listPending.mockReset()
  })

  function host(trigger: () => unknown, enabled: () => boolean) {
    let count: { value: number | null } = { value: null }
    const C = defineComponent({
      setup() {
        count = useNavVitrineCount(trigger, enabled)
        return () => h('div')
      },
    })
    mount(C)
    return () => count.value
  }

  it('lit le nombre d’affiches en attente au montage, puis à chaque rafraîchissement du menu', async () => {
    svc.listPending.mockResolvedValue({ content: [{}], totalElements: 3 })
    const tick = ref(0)
    const count = host(() => tick.value, () => true)
    await flushPromises()
    expect(svc.listPending).toHaveBeenCalledWith(0, 1)
    expect(count()).toBe(3)
    svc.listPending.mockResolvedValue({ content: [] })
    tick.value++
    await nextTick()
    await flushPromises()
    expect(count()).toBe(0)
  })

  it('sans GP_PRO_REVIEW : aucun appel, aucun nombre', async () => {
    const count = host(() => 0, () => false)
    await flushPromises()
    expect(svc.listPending).not.toHaveBeenCalled()
    expect(count()).toBeNull()
  })

  it('ancien back : aucun nombre ; autre échec : garde le dernier', async () => {
    svc.listPending.mockResolvedValueOnce({ totalElements: 2 })
    const tick = ref(0)
    const count = host(() => tick.value, () => true)
    await flushPromises()
    expect(count()).toBe(2)
    svc.listPending.mockRejectedValueOnce(new Error('boom'))
    tick.value++
    await nextTick()
    await flushPromises()
    expect(count()).toBe(2)
    svc.listPending.mockRejectedValueOnce(Object.assign(new Error('404'), { statusCode: 404 }))
    tick.value++
    await nextTick()
    await flushPromises()
    expect(count()).toBeNull()
  })

  it('la file de l’écran met le nombre à jour aussitôt', () => {
    const store = useVitrinePendingStore()
    store.setPending(5)
    expect(store.pending).toBe(5)
  })
})
