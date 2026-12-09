/**
 * Page /affiches : file des affiches de vitrine à vérifier (GP Pro), décision, 409, lien profond
 * et tolérance de l'ancien back.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { seedAuth } from '~/tests/helpers/auth'

vi.stubGlobal('definePageMeta', vi.fn())
const replaceMock = vi.fn()
vi.stubGlobal('useRouter', () => ({ replace: replaceMock }))
let query: Record<string, string> = {}
vi.stubGlobal('useRoute', () => ({ meta: {}, query }))

const svc = vi.hoisted(() => ({ listPending: vi.fn(), approve: vi.fn(), reject: vi.fn() }))
vi.mock('@/features/vitrine/services/vitrineService', () => ({ vitrineService: svc }))

import { useVitrinePendingStore } from '@/features/vitrine/composables/useVitrinePending'

const minutes = (n: number) => new Date(Date.now() - n * 60_000).toISOString()
const ID2 = '7a2e4b1c-0000-4a00-8000-0000000000a2'
const P1 = { id: 'p1', userId: 'u1', displayName: 'Awa Diop', businessName: 'Baobab Express', imageUrl: 'https://cdn.test/1.jpg', focalY: 0.2, submittedAt: minutes(180), liveImageUrl: null }
const P2 = { id: ID2, userId: 'u2', displayName: 'Moussa Ba', businessName: 'Teranga Colis', imageUrl: 'https://cdn.test/2.jpg', focalY: 0.5, submittedAt: minutes(12), liveImageUrl: 'https://cdn.test/live.jpg' }
const page = (content: unknown[], totalPages = 1) => ({ content, totalElements: content.length, totalPages, number: 0, size: 20 })

const mounted: { unmount: () => void }[] = []
async function mountPage() {
  const mod = await import('@/pages/affiches/index.vue')
  const w = mount(mod.default)
  mounted.push(w)
  await flushPromises()
  return w
}
const press = (key: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key }))

describe('/affiches', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    seedAuth('ADMIN')
    query = {}
    svc.listPending.mockResolvedValue(page([P2, P1]))
    svc.approve.mockResolvedValue(undefined)
    svc.reject.mockResolvedValue(undefined)
  })
  afterEach(() => { while (mounted.length) mounted.pop()!.unmount() })

  it('lit la file, les plus anciennes d’abord, ouvre la première sans toucher à l’URL', async () => {
    const w = await mountPage()
    expect(svc.listPending).toHaveBeenCalledWith(0, 20)
    expect(w.findAll('[data-test^="vitrine-row-"]').map((r) => r.attributes('data-test'))).toEqual(['vitrine-row-p1', `vitrine-row-${ID2}`])
    expect(w.get('[data-test="vitrine-case-title"]').text()).toBe('Baobab Express')
    expect(w.get('[data-test="vitrine-count"]').text()).toBe('2')
    expect(useVitrinePendingStore().pending).toBe(2)
    expect(replaceMock).not.toHaveBeenCalled()
  })

  it('un clic ouvre une autre affiche et l’écrit dans l’URL ; J et K parcourent la file', async () => {
    const w = await mountPage()
    await w.get(`[data-test="vitrine-open-${ID2}"]`).trigger('click')
    expect(w.get('[data-test="vitrine-case-title"]').text()).toBe('Teranga Colis')
    expect(replaceMock).toHaveBeenLastCalledWith({ query: { open: ID2 } })
    press('k')
    await flushPromises()
    expect(w.get('[data-test="vitrine-case-title"]').text()).toBe('Baobab Express')
    press('j')
    await flushPromises()
    expect(w.get('[data-test="vitrine-case-title"]').text()).toBe('Teranga Colis')
  })

  it('lien profond : ?open=<uuid> ouvre cette affiche', async () => {
    query = { open: ID2 }
    const w = await mountPage()
    expect(w.get('[data-test="vitrine-case-title"]').text()).toBe('Teranga Colis')
  })

  it('Valider : l’affiche quitte la liste et la suivante s’ouvre', async () => {
    const w = await mountPage()
    svc.listPending.mockResolvedValue(page([P2]))
    await w.get('[data-test="vitrine-approve"]').trigger('click')
    await flushPromises()
    expect(svc.approve).toHaveBeenCalledWith('p1')
    expect(w.find('[data-test="vitrine-row-p1"]').exists()).toBe(false)
    expect(w.get('[data-test="vitrine-case-title"]').text()).toBe('Teranga Colis')
    expect(w.get('[data-test="vitrine-notice"]').text()).toContain('validée')
    expect(useVitrinePendingStore().pending).toBe(1)
  })

  it('Refuser avec un motif : l’affiche quitte la liste ; vide ensuite', async () => {
    svc.listPending.mockResolvedValue(page([P1]))
    const w = await mountPage()
    svc.listPending.mockResolvedValue(page([]))
    await w.get('[data-test="vitrine-reason-LINK"] input').setValue(true)
    await w.get('[data-test="vitrine-reject"]').trigger('click')
    await flushPromises()
    expect(svc.reject).toHaveBeenCalledWith('p1', 'LINK')
    expect(w.find('[data-test="vitrine-reason-PHONE_NUMBER"]').exists()).toBe(false)
    expect(w.text()).toContain('Aucune affiche à vérifier')
    expect(w.find('[data-test="vitrine-case-title"]').exists()).toBe(false)
    expect(w.get('[data-test="vitrine-notice"]').text()).toContain('refusée')
  })

  it('409 : « Déjà traitée » et la liste est relue', async () => {
    const w = await mountPage()
    svc.approve.mockRejectedValue(Object.assign(new Error('409'), { statusCode: 409 }))
    svc.listPending.mockResolvedValue(page([P2]))
    await w.get('[data-test="vitrine-approve"]').trigger('click')
    await flushPromises()
    expect(svc.listPending).toHaveBeenCalledTimes(2)
    expect(w.text()).toContain('Déjà traitée')
    expect(w.find('[data-test="vitrine-row-p1"]').exists()).toBe(false)
    expect(w.get('[data-test="vitrine-case-title"]').text()).toBe('Teranga Colis')
  })

  it('autre échec : le message reste à côté des boutons, rien n’est relu', async () => {
    const w = await mountPage()
    svc.reject.mockRejectedValue(Object.assign(new Error('500'), { statusCode: 500, data: { detail: 'Erreur du serveur.' } }))
    await w.get('[data-test="vitrine-reason-OTHER"] input').setValue(true)
    await w.get('[data-test="vitrine-reject"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-test="vitrine-decision-error"]').text()).toBe('Erreur du serveur.')
    expect(svc.listPending).toHaveBeenCalledTimes(1)
    expect(w.find('[data-test="vitrine-row-p1"]').exists()).toBe(true)
  })

  it('ancien back sans la route : mention discrète', async () => {
    svc.listPending.mockRejectedValue(Object.assign(new Error('404'), { statusCode: 404 }))
    const w = await mountPage()
    expect(w.get('[data-test="vitrine-unavailable"]').text()).toContain('indisponible')
  })

  it('sans GP_PRO_REVIEW, pas de boutons de décision', async () => {
    seedAuth('SUPPORT')
    const w = await mountPage()
    expect(w.find('[data-test="vitrine-approve"]').exists()).toBe(false)
  })

  it('pagination : changer de page relit la file et ouvre sa première affiche', async () => {
    svc.listPending.mockResolvedValue(page([P1], 2))
    const w = await mountPage()
    svc.listPending.mockResolvedValue({ ...page([P2], 2), number: 1 })
    await w.get('[data-test="next"]').trigger('click')
    await flushPromises()
    expect(svc.listPending).toHaveBeenLastCalledWith(1, 20)
    expect(w.get('[data-test="vitrine-case-title"]').text()).toBe('Teranga Colis')
  })
})
