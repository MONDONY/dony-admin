/** /recompenses : onglets dans l'URL, états du chargement, enregistrement, droits. */
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick, reactive } from 'vue'
import { seedAuth } from '~/tests/helpers/auth'
import { SETTINGS, SETTINGS_INPUT, STATS, httpError } from '../features/rewards/fixtures'
import { WHEELS, WHEEL_STATS } from '../features/rewards/wheelFixtures'

const route = reactive({ meta: {}, query: {} as Record<string, string> })
const replace = vi.hoisted(() => vi.fn())
const pageMeta = vi.hoisted(() => vi.fn())
vi.stubGlobal('definePageMeta', pageMeta)
vi.stubGlobal('useRoute', () => route)
vi.stubGlobal('useRouter', () => ({ replace }))

const rewards = vi.hoisted(() => ({ getSettings: vi.fn(), updateSettings: vi.fn(), stats: vi.fn() }))
const grids = vi.hoisted(() => ({ list: vi.fn() }))
const settings = vi.hoisted(() => ({ list: vi.fn() }))
const wheelsApi = vi.hoisted(() => ({ get: vi.fn(), update: vi.fn(), stats: vi.fn() }))
vi.mock('@/features/rewards/services/rewardsService', () => ({ rewardsService: rewards }))
vi.mock('@/features/rewards/services/wheelsService', () => ({ wheelsService: wheelsApi }))
vi.mock('@/features/commission-grid/services/commissionGridService', () => ({ commissionGridService: grids }))
vi.mock('@/features/settings/services/settingsService', () => ({ settingsService: settings }))

const GRID = { id: 'g1', effectiveFrom: '2026-10-01T08:00:00', tiers: [{ fromEur: 0, rate: 0.07 }], minimums: { EUR: 1 } }

async function mountPage() {
  const mod = await import('@/pages/recompenses/index.vue')
  const w = mount(mod.default)
  await flushPromises()
  return w
}

describe('/recompenses', () => {
  beforeAll(async () => { await import('@/pages/recompenses/index.vue') }, 30_000)

  beforeEach(() => {
    vi.clearAllMocks()
    seedAuth('ADMIN')
    route.query = {}
    rewards.getSettings.mockResolvedValue(SETTINGS)
    rewards.stats.mockResolvedValue(STATS)
    grids.list.mockResolvedValue({ current: GRID, history: { content: [], page: 0, size: 1, totalElements: 0, totalPages: 0, last: true } })
    settings.list.mockResolvedValue([])
    wheelsApi.get.mockResolvedValue(WHEELS)
    wheelsApi.stats.mockResolvedValue(WHEEL_STATS)
  })

  it('page réservée à REWARD_MANAGE : déclarée dans la méta, refusée au rôle SUPPORT', async () => {
    await mountPage()
    expect(pageMeta).toHaveBeenCalledWith(expect.objectContaining({ middleware: 'admin-only', permission: 'REWARD_MANAGE' }))
    const navigateTo = vi.fn()
    vi.stubGlobal('navigateTo', navigateTo)
    vi.stubGlobal('defineNuxtRouteMiddleware', (fn: unknown) => fn)
    const mw = (await import('@/middleware/admin-only')).default as unknown as (_to: unknown) => unknown
    const meta = pageMeta.mock.calls[0]![0]
    seedAuth('SUPPORT')
    mw({ path: '/recompenses', meta })
    expect(navigateTo).toHaveBeenCalledWith('/denied')
    navigateTo.mockClear()
    seedAuth('ADMIN')
    mw({ path: '/recompenses', meta })
    expect(navigateTo).not.toHaveBeenCalled()
  })

  it('ouvre l’onglet Parrainage par défaut avec les réglages lus', async () => {
    const w = await mountPage()
    expect(w.find('[data-test="rewards-discount-percent"]').exists()).toBe(true)
    expect((w.find('[data-test="rewards-wallet-amount"]').element as HTMLInputElement).value).toBe('5')
    expect(w.find('[data-test="rewards-stat-spent"]').exists()).toBe(false)
  })

  it('l’exemple chiffré s’appuie sur la grille en vigueur', async () => {
    const w = await mountPage()
    expect(grids.list).toHaveBeenCalledWith(0, 1)
    expect(w.findAll('[data-test="rewards-example-row"]').length).toBe(6)
  })

  it('?tab=budget ouvre Budget et suivi ; changer d’onglet met l’URL à jour', async () => {
    route.query = { tab: 'budget', other: 'x' }
    const w = await mountPage()
    expect(w.find('[data-test="rewards-stat-spent"]').exists()).toBe(true)
    await w.find('[data-test="rewards-tab-parrainage"]').trigger('click')
    expect(replace).toHaveBeenLastCalledWith({ query: { other: 'x' } })
    await flushPromises()
    expect(w.find('[data-test="rewards-discount-percent"]').exists()).toBe(true)
    await w.find('[data-test="rewards-tab-budget"]').trigger('click')
    expect(replace).toHaveBeenLastCalledWith({ query: { other: 'x', tab: 'budget' } })
  })

  it('?tab= changé sans remontage (recherche ⌘K) : l’onglet suit ; onglet inconnu → Parrainage', async () => {
    const w = await mountPage()
    route.query = { tab: 'budget' }
    await nextTick()
    expect(w.find('[data-test="rewards-stat-spent"]').exists()).toBe(true)
    route.query = { tab: 'inconnu' }
    await nextTick()
    expect(w.find('[data-test="rewards-discount-percent"]').exists()).toBe(true)
  })

  it('six onglets, dans l’ordre de la maquette ; Parrainage reste l’onglet par défaut', async () => {
    const w = await mountPage()
    expect(w.findAll('[data-tab-id]').map(t => t.text())).toEqual(
      ['Roue normale', 'Roue en or', 'Objectifs', 'Affichage', 'Parrainage', 'Budget et suivi'])
  })

  it('route des roues absente (404) : les onglets du parrainage et du budget fonctionnent', async () => {
    wheelsApi.get.mockRejectedValue(httpError(404))
    wheelsApi.stats.mockRejectedValue(httpError(404))
    const w = await mountPage()
    expect(w.find('[data-test="rewards-discount-percent"]').exists()).toBe(true)
    await w.find('[data-test="rewards-tab-budget"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="rewards-stat-spent"]').exists()).toBe(true)
    expect(w.find('[data-test="wheel-stats"]').exists()).toBe(false)
    expect(w.find('[data-test="rewards-unavailable"]').exists()).toBe(false)
  })

  it('back sans les routes : « Pas encore disponible sur ce serveur », page entière', async () => {
    rewards.getSettings.mockRejectedValue(httpError(404))
    rewards.stats.mockRejectedValue(httpError(404))
    const w = await mountPage()
    expect(w.find('[data-test="rewards-unavailable"]').text()).toBe('Pas encore disponible sur ce serveur')
    expect(w.find('[data-test="rewards-save"]').exists()).toBe(false)
  })

  it('erreur de chargement affichée', async () => {
    rewards.getSettings.mockRejectedValue(httpError(500, { detail: 'Panne' }))
    const w = await mountPage()
    expect(w.find('[data-test="rewards-error"]').text()).toBe('Panne')
  })

  it('Enregistrer : grisé tant que rien n’a changé, actif après une modification', async () => {
    const w = await mountPage()
    const save = w.find('[data-test="rewards-save"]')
    expect(save.attributes('disabled')).toBeDefined()
    await w.find('[data-test="rewards-wallet-amount"]').setValue('6')
    expect(w.find('[data-test="rewards-save"]').attributes('disabled')).toBeUndefined()
  })

  it('hors bornes : l’erreur s’affiche sur le champ et Enregistrer reste grisé', async () => {
    const w = await mountPage()
    await w.find('[data-test="rewards-wallet-amount"]').setValue('80')
    expect(w.find('[data-test="rewards-error-walletAmount"]').text()).toContain('0,50 €')
    expect(w.find('[data-test="rewards-save"]').attributes('disabled')).toBeDefined()
    expect(rewards.updateSettings).not.toHaveBeenCalled()
  })

  it('enregistrer envoie l’objet complet et confirme', async () => {
    rewards.updateSettings.mockResolvedValue({ ...SETTINGS, walletAmount: 6 })
    const w = await mountPage()
    await w.find('[data-test="rewards-wallet-amount"]').setValue('6')
    await w.find('[data-test="rewards-save"]').trigger('click')
    await flushPromises()
    expect(rewards.updateSettings).toHaveBeenCalledWith({ ...SETTINGS_INPUT, walletAmount: 6 })
    expect(w.find('[data-test="rewards-message"]').text()).toBe('Réglages enregistrés.')
  })

  it('422 sur un champ de l’autre onglet : bandeau en français sur l’onglet courant, pas de lien', async () => {
    rewards.updateSettings.mockRejectedValue(httpError(422, {
      field: 'budgetAlertPercent', detail: 'Valeur invalide pour le champ budgetAlertPercent. Valeurs admises : [1, 100].',
    }))
    const w = await mountPage()
    await w.find('[data-test="rewards-wallet-amount"]').setValue('6')
    await w.find('[data-test="rewards-save"]').trigger('click')
    await flushPromises()
    const banner = w.find('[data-test="rewards-field-error-banner"]')
    expect(banner.text()).toContain('Seuil d’alerte')
    expect(banner.text()).toContain('Valeurs admises')
    expect(banner.text()).not.toContain('budgetAlertPercent')
    expect(banner.text()).toContain('Budget et suivi')
    expect(banner.find('a, button').exists()).toBe(false)
    // Une fois sur le bon onglet, l'erreur est sous le champ et le bandeau disparaît.
    await w.find('[data-test="rewards-tab-budget"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="rewards-error-budgetAlertPercent"]').text()).toContain('Valeurs admises')
    expect(w.find('[data-test="rewards-field-error-banner"]').exists()).toBe(false)
  })

  it('422 sur un champ de l’onglet courant : sous le champ seulement, pas de bandeau', async () => {
    rewards.updateSettings.mockRejectedValue(httpError(422, {
      field: 'walletAmount', detail: 'Valeur invalide pour le champ walletAmount. Valeurs admises : [0.50, 50].',
    }))
    const w = await mountPage()
    await w.find('[data-test="rewards-wallet-amount"]').setValue('6')
    await w.find('[data-test="rewards-save"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="rewards-error-walletAmount"]').text()).toContain('Solde offert')
    expect(w.find('[data-test="rewards-field-error-banner"]').exists()).toBe(false)
  })

  it('un second clic sur Enregistrer pendant l’envoi n’envoie rien de plus, et les champs sont gelés', async () => {
    let finish!: () => void
    rewards.updateSettings.mockReturnValue(new Promise((resolve) => { finish = () => resolve({ ...SETTINGS, walletAmount: 6 }) }))
    const w = await mountPage()
    await w.find('[data-test="rewards-wallet-amount"]').setValue('6')
    await w.find('[data-test="rewards-save"]').trigger('click')
    await w.find('[data-test="rewards-save"]').trigger('click')
    expect(rewards.updateSettings).toHaveBeenCalledTimes(1)
    expect(w.find('[data-test="rewards-save"]').text()).toBe('Enregistrement…')
    expect(w.find('[data-test="rewards-wallet-amount"]').attributes('disabled')).toBeDefined()
    finish()
    await flushPromises()
    expect(w.find('[data-test="rewards-wallet-amount"]').attributes('disabled')).toBeUndefined()
    expect(w.find('[data-test="rewards-message"]').exists()).toBe(true)
    await w.find('[data-test="rewards-wallet-amount"]').setValue('7')
    expect(w.find('[data-test="rewards-message"]').exists()).toBe(false)
  })

  it('erreur de lecture (hors 404) : bouton Réessayer qui relit les réglages', async () => {
    rewards.getSettings.mockRejectedValueOnce(httpError(500, { detail: 'Panne' }))
    const w = await mountPage()
    expect(w.find('[data-test="rewards-error"]').text()).toBe('Panne')
    await w.find('[data-test="rewards-retry"]').trigger('click')
    await flushPromises()
    expect(rewards.getSettings).toHaveBeenCalledTimes(2)
    expect(w.find('[data-test="rewards-error"]').exists()).toBe(false)
    expect(w.find('[data-test="rewards-wallet-amount"]').exists()).toBe(true)
  })

  it('pas de bouton Réessayer quand la page est chargée (erreur d’enregistrement)', async () => {
    rewards.updateSettings.mockRejectedValue(httpError(500, { detail: 'Refusé' }))
    const w = await mountPage()
    await w.find('[data-test="rewards-wallet-amount"]').setValue('6')
    await w.find('[data-test="rewards-save"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="rewards-error"]').text()).toBe('Refusé')
    expect(w.find('[data-test="rewards-retry"]').exists()).toBe(false)
  })

  it('changer le sens des remises : confirmation, puis brouillon changé sans rien envoyer', async () => {
    const w = await mountPage()
    await w.find('[data-test="rewards-mode-price"]').trigger('change')
    await w.find('[data-test="confirm"]').trigger('click')
    expect(rewards.updateSettings).not.toHaveBeenCalled()
    // 80 % et 100 % dépassent les 20 % du prix : le formulaire le dit, Enregistrer reste grisé.
    expect(w.find('[data-test="rewards-error-discountPercent"]').exists()).toBe(true)
    expect(w.find('[data-test="rewards-save"]').attributes('disabled')).toBeDefined()
  })

  it('avertissement filleuls factices : à 100 % et 5 € ou plus', async () => {
    const w = await mountPage()
    expect(w.find('[data-test="rewards-fake-warning"]').exists()).toBe(true)
    await w.find('[data-test="rewards-welcome-percent"]').setValue('90')
    expect(w.find('[data-test="rewards-fake-warning"]').exists()).toBe(false)
  })
})
