import { describe, it, expect, vi, beforeEach } from 'vitest'
import { nextTick } from 'vue'

const svc = vi.hoisted(() => ({ getSettings: vi.fn(), updateSettings: vi.fn(), stats: vi.fn() }))
vi.mock('@/features/rewards/services/rewardsService', () => ({ rewardsService: svc }))

import { useRewards } from '@/features/rewards/composables/useRewards'
import { REWARDS_UNAVAILABLE } from '@/features/rewards/types/index'
import { SETTINGS, SETTINGS_INPUT, STATS, httpError } from './fixtures'

describe('useRewards', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    svc.getSettings.mockResolvedValue(SETTINGS)
    svc.stats.mockResolvedValue(STATS)
  })

  it('load lit les réglages et le suivi, et remplit le brouillon', async () => {
    const r = useRewards()
    await r.load()
    expect(r.loaded.value).toBe(true)
    expect(r.stats.value?.spentEur).toBe(13)
    expect(r.draft.value.welcomePercent).toBe('100')
    expect(r.canSave.value).toBe(false) // rien n'a changé
  })

  it('back sans les routes (404 sans code) : indisponible, jamais une erreur', async () => {
    svc.getSettings.mockRejectedValue(httpError(404))
    svc.stats.mockRejectedValue(httpError(404))
    const r = useRewards()
    await r.load()
    expect(r.unavailable.value).toBe(true)
    expect(r.error.value).toBeNull()
    expect(r.unavailableMessage).toBe(REWARDS_UNAVAILABLE)
    expect(r.loaded.value).toBe(false)
  })

  it('autre erreur de lecture : message du ProblemDetail', async () => {
    svc.getSettings.mockRejectedValue(httpError(500, { detail: 'Base indisponible' }))
    const r = useRewards()
    await r.load()
    expect(r.error.value).toBe('Base indisponible')
    expect(r.unavailable.value).toBe(false)
  })

  it('suivi en échec seul : les réglages restent modifiables, l’échec est dit sur le suivi', async () => {
    svc.stats.mockRejectedValue(httpError(500, { detail: 'Calcul impossible' }))
    const r = useRewards()
    await r.load()
    expect(r.loaded.value).toBe(true)
    expect(r.stats.value).toBeNull()
    expect(r.statsError.value).toBe('Calcul impossible')
    expect(r.error.value).toBeNull()
  })

  it('suivi absent du serveur seul : mention discrète sur le suivi, réglages disponibles', async () => {
    svc.stats.mockRejectedValue(httpError(404))
    const r = useRewards()
    await r.load()
    expect(r.loaded.value).toBe(true)
    expect(r.statsUnavailable.value).toBe(true)
    expect(r.unavailable.value).toBe(false)
  })

  it('hors bornes : enregistrer est grisé et save n’appelle rien', async () => {
    const r = useRewards()
    await r.load()
    r.draft.value.discountPercent = '0'
    expect(r.errors.value.discountPercent).toBeTruthy()
    expect(r.canSave.value).toBe(false)
    expect(await r.save()).toBe(false)
    expect(svc.updateSettings).not.toHaveBeenCalled()
  })

  it('save envoie l’objet complet, confirme et relit le suivi', async () => {
    svc.updateSettings.mockResolvedValue({ ...SETTINGS, walletAmount: 6 })
    const r = useRewards()
    await r.load()
    r.draft.value.walletAmount = '6'
    expect(r.canSave.value).toBe(true)
    expect(await r.save()).toBe(true)
    expect(svc.updateSettings).toHaveBeenCalledWith({ ...SETTINGS_INPUT, walletAmount: 6 })
    expect(r.message.value).toBe('Réglages enregistrés.')
    expect(r.canSave.value).toBe(false)
    expect(svc.stats).toHaveBeenCalledTimes(2)
  })

  it('422 : l’erreur est portée par le champ que le back désigne', async () => {
    svc.updateSettings.mockRejectedValue(httpError(422, {
      code: 'reward-settings-invalid', field: 'discountPercent',
      detail: 'Valeur invalide pour le champ discountPercent. Valeurs admises : [1, 20].',
    }))
    const r = useRewards()
    await r.load()
    r.draft.value.walletAmount = '6'
    expect(await r.save()).toBe(false)
    expect(r.serverFieldErrors.value.discountPercent).toContain('Valeurs admises')
    // Le nom technique du champ est remplacé par son libellé français.
    expect(r.serverFieldErrors.value.discountPercent).not.toContain('discountPercent')
    expect(r.serverFieldErrors.value.discountPercent).toContain('Réduction du parrain')
    expect(r.error.value).toBeNull()
    // Toucher au formulaire efface l'erreur du serveur.
    r.draft.value.discountPercent = '10'
    await nextTick()
    expect(r.serverFieldErrors.value).toEqual({})
  })

  it('422 sans champ connu : message général', async () => {
    svc.updateSettings.mockRejectedValue(httpError(422, { detail: 'Refusé' }))
    const r = useRewards()
    await r.load()
    r.draft.value.walletAmount = '6'
    await r.save()
    expect(r.error.value).toBe('Refusé')
  })

  it('PUT sans la route (admin déployé avant le back) : message « pas encore disponible »', async () => {
    svc.updateSettings.mockRejectedValue(httpError(404))
    const r = useRewards()
    await r.load()
    r.draft.value.walletAmount = '6'
    await r.save()
    expect(r.error.value).toBe(REWARDS_UNAVAILABLE)
  })

  it('setMode change le sens des remises dans le brouillon', async () => {
    const r = useRewards()
    await r.load()
    r.setMode(false)
    expect(r.draft.value.feeDiscountEnabled).toBe(false)
    // 80 % et 100 % ne tiennent plus dans les 20 % du prix : le formulaire le dit.
    expect(r.errors.value.discountPercent).toBeTruthy()
    expect(r.canSave.value).toBe(false)
  })

  it('le message de succès disparaît dès que le brouillon change', async () => {
    svc.updateSettings.mockResolvedValue({ ...SETTINGS, walletAmount: 6 })
    const r = useRewards()
    await r.load()
    r.draft.value.walletAmount = '6'
    await r.save()
    await nextTick()
    expect(r.message.value).toBe('Réglages enregistrés.')
    r.draft.value.walletAmount = '7'
    await nextTick()
    expect(r.message.value).toBeNull()
  })

  it('un second clic sur Enregistrer pendant l’envoi n’envoie rien de plus', async () => {
    let finish!: () => void
    svc.updateSettings.mockReturnValue(new Promise((resolve) => { finish = () => resolve({ ...SETTINGS, walletAmount: 6 }) }))
    const r = useRewards()
    await r.load()
    r.draft.value.walletAmount = '6'
    const first = r.save()
    expect(r.saving.value).toBe(true)
    expect(r.canSave.value).toBe(false)
    expect(await r.save()).toBe(false)
    expect(svc.updateSettings).toHaveBeenCalledTimes(1)
    finish()
    expect(await first).toBe(true)
    expect(r.saving.value).toBe(false)
  })

  it('un nouvel essai de lecture après une erreur remet l’erreur à zéro', async () => {
    svc.getSettings.mockRejectedValueOnce(httpError(500, { detail: 'Panne' }))
    const r = useRewards()
    await r.load()
    expect(r.error.value).toBe('Panne')
    await r.load()
    expect(r.error.value).toBeNull()
    expect(r.loaded.value).toBe(true)
  })
})
