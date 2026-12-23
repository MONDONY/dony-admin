/** /recompenses, onglets de la roue : lecture, conversions, bornes, enregistrement par section, 422, arrêt. */
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { reactive } from 'vue'
import { seedAuth } from '~/tests/helpers/auth'
import { SETTINGS, STATS, httpError } from '../features/rewards/fixtures'
import { WHEELS, WHEEL_STATS } from '../features/rewards/wheelFixtures'

const route = reactive({ meta: {}, query: {} as Record<string, string> })
const replace = vi.hoisted(() => vi.fn())
vi.stubGlobal('definePageMeta', vi.fn())
vi.stubGlobal('useRoute', () => route)
vi.stubGlobal('useRouter', () => ({ replace }))

const rewards = vi.hoisted(() => ({ getSettings: vi.fn(), updateSettings: vi.fn(), stats: vi.fn() }))
const wheelsApi = vi.hoisted(() => ({ get: vi.fn(), update: vi.fn(), stats: vi.fn() }))
const grids = vi.hoisted(() => ({ list: vi.fn() }))
const settings = vi.hoisted(() => ({ list: vi.fn() }))
vi.mock('@/features/rewards/services/rewardsService', () => ({ rewardsService: rewards }))
vi.mock('@/features/rewards/services/wheelsService', () => ({ wheelsService: wheelsApi }))
vi.mock('@/features/commission-grid/services/commissionGridService', () => ({ commissionGridService: grids }))
vi.mock('@/features/settings/services/settingsService', () => ({ settingsService: settings }))

const NuxtLink = { name: 'NuxtLink', template: '<a :href="to"><slot /></a>', props: ['to'] }

async function mountTab(tab: string, wheels: unknown = WHEELS) {
  route.query = { tab }
  wheelsApi.get.mockResolvedValue(wheels)
  const mod = await import('@/pages/recompenses/index.vue')
  const w = mount(mod.default, { global: { stubs: { NuxtLink } } })
  await flushPromises()
  return w
}
const val = (w: ReturnType<typeof mount>, test: string) => (w.find(`[data-test="${test}"]`).element as HTMLInputElement).value
const set = (w: ReturnType<typeof mount>, test: string, v: string) => w.find(`[data-test="${test}"]`).setValue(v)
const save = async (w: ReturnType<typeof mount>) => {
  await w.find('[data-test="rewards-save"]').trigger('click')
  await flushPromises()
}
const isDisabled = (w: ReturnType<typeof mount>, test: string) => w.find(`[data-test="${test}"]`).attributes('disabled') !== undefined

describe('/recompenses : roues', () => {
  beforeAll(async () => { await import('@/pages/recompenses/index.vue') }, 30_000)

  beforeEach(() => {
    vi.clearAllMocks()
    seedAuth('ADMIN')
    rewards.getSettings.mockResolvedValue(SETTINGS)
    rewards.stats.mockResolvedValue(STATS)
    grids.list.mockResolvedValue({ current: null, history: { content: [], page: 0, size: 1, totalElements: 0, totalPages: 0, last: true } })
    settings.list.mockResolvedValue([])
    wheelsApi.stats.mockResolvedValue(WHEEL_STATS)
    wheelsApi.update.mockImplementation((_section: string, body: unknown) => Promise.resolve(body))
  })

  describe('Roue normale', () => {
    it('affiche les réglages lus, avec l’attente en heures et les probabilités en pourcentage', async () => {
      const w = await mountTab('roue')
      expect(val(w, 'wheel-chances')).toBe('3')
      expect(val(w, 'wheel-cooldown')).toBe('5')
      expect((w.find('[data-test="wheel-cooldown-unit"]').element as HTMLSelectElement).value).toBe('h')
      expect(val(w, 'wheel-monthly-cap')).toBe('2')
      expect(val(w, 'wheel-prize-probability-2')).toBe('12')
      expect(w.findAll('[data-test="wheel-prize-row"]')).toHaveLength(4)
      expect(w.find('[data-test="wheel-lost-value"]').text()).toBe('60 %')
      expect(w.find('[data-test="wheel-win-chance"]').text()).toContain('78,4 %')
    })

    it('chiffre la série avant enregistrement : changer une probabilité met le résumé à jour', async () => {
      const w = await mountTab('roue')
      await set(w, 'wheel-prize-probability-0', '10')
      expect(w.find('[data-test="wheel-lost-value"]').text()).toBe('52 %')
      // 1 − 0,52^3 = 85,9 %
      expect(w.find('[data-test="wheel-win-chance"]').text()).toContain('85,9 %')
      await set(w, 'wheel-chances', '1')
      expect(w.find('[data-test="wheel-win-chance"]').text()).toContain('48,0 %')
    })

    it('Enregistrer grisé tant que rien ne change ; hors bornes : erreur sur le champ, rien d’envoyé', async () => {
      const w = await mountTab('roue')
      expect(isDisabled(w, 'rewards-save')).toBe(true)
      await set(w, 'wheel-chances', '11')
      expect(w.find('[data-test="wheel-chances-error"]').text()).toContain('1 à 10')
      expect(isDisabled(w, 'rewards-save')).toBe(true)
      await save(w)
      expect(wheelsApi.update).not.toHaveBeenCalled()
    })

    it('enregistre la roue en minutes et en points de base', async () => {
      const w = await mountTab('roue')
      await set(w, 'wheel-cooldown', '6')
      await set(w, 'wheel-prize-probability-0', '2,5')
      await save(w)
      expect(wheelsApi.update).toHaveBeenCalledTimes(1)
      const [section, body] = wheelsApi.update.mock.calls[0]!
      expect(section).toBe('normal')
      expect(body.cooldownMinutes).toBe(360)
      expect(body.prizes[0]).toEqual({ id: 'p1', type: 'FEE_CODE', percent: 100, validityDays: 14, probabilityBp: 250, audience: 'ALL', active: true })
      expect(w.find('[data-test="rewards-message"]').text()).toBe('Réglages enregistrés.')
      expect(isDisabled(w, 'rewards-save')).toBe(true)
    })

    it('l’attente en minutes est conservée telle quelle', async () => {
      const w = await mountTab('roue', { ...WHEELS, normal: { ...WHEELS.normal, cooldownMinutes: 90 } })
      expect(val(w, 'wheel-cooldown')).toBe('90')
      expect((w.find('[data-test="wheel-cooldown-unit"]').element as HTMLSelectElement).value).toBe('min')
      await set(w, 'wheel-chances', '4')
      await save(w)
      expect(wheelsApi.update.mock.calls[0]![1].cooldownMinutes).toBe(90)
    })

    it('ajouter un lot : sans identifiant, retirable ; neuf lots actifs au plus', async () => {
      const w = await mountTab('roue')
      await w.find('[data-test="wheel-prize-add"]').trigger('click')
      expect(w.findAll('[data-test="wheel-prize-row"]')).toHaveLength(5)
      await set(w, 'wheel-prize-value-4', '10')
      await set(w, 'wheel-prize-probability-4', '1')
      await save(w)
      expect(wheelsApi.update.mock.calls[0]![1].prizes[4]).toEqual({ type: 'FEE_CODE', percent: 10, validityDays: 14, probabilityBp: 100, audience: 'ALL', active: true })
      await w.find('[data-test="wheel-prize-add"]').trigger('click')
      await w.find('[data-test="wheel-prize-remove-5"]').trigger('click')
      expect(w.findAll('[data-test="wheel-prize-row"]')).toHaveLength(5)
      expect(w.find('[data-test="wheel-prize-remove-0"]').exists()).toBe(false)
    })

    it('422 sur un lot : l’erreur du serveur s’affiche sous la bonne probabilité', async () => {
      wheelsApi.update.mockRejectedValue(httpError(422, {
        code: 'reward-settings-invalid', field: 'prizes[2].probabilityBp', detail: 'Probabilité refusée par le serveur.',
      }))
      const w = await mountTab('roue')
      await set(w, 'wheel-chances', '4')
      await save(w)
      expect(w.find('[data-test="wheel-prize-probability-2-error"]').text()).toBe('Probabilité refusée par le serveur.')
      expect(w.find('[data-test="wheel-prize-probability-1-error"]').exists()).toBe(false)
      expect(w.find('[data-test="rewards-field-error-banner"]').exists()).toBe(false)
      // Retoucher le formulaire efface l'erreur posée par le serveur.
      await set(w, 'wheel-chances', '5')
      expect(w.find('[data-test="wheel-prize-probability-2-error"]').exists()).toBe(false)
    })

    it('422 : l’indice du serveur désigne la ligne du tableau, lot éteint avant et lot neuf sans identifiant après', async () => {
      const first = { ...WHEELS, normal: { ...WHEELS.normal, prizes: WHEELS.normal.prizes.map((p, i) => (i === 0 ? { ...p, active: false } : p)) } }
      wheelsApi.update.mockRejectedValue(httpError(422, { field: 'prizes[2].probabilityBp', detail: 'Refusée.' }))
      const w = await mountTab('roue', first)
      await w.find('[data-test="wheel-prize-add"]').trigger('click')
      await set(w, 'wheel-prize-value-4', '10')
      await set(w, 'wheel-prize-probability-4', '1')
      await save(w)
      const prizes = wheelsApi.update.mock.calls[0]![1].prizes
      // Le corps garde toutes les lignes, dans l'ordre de l'écran : l'indice 2 est la troisième ligne.
      expect(prizes.map((p: { id?: string; active: boolean }) => [p.id, p.active])).toEqual(
        [['p1', false], ['p2', true], ['p3', true], ['p4', true], [undefined, true]])
      const rows = w.findAll('[data-test="wheel-prize-row"]')
      expect(rows[2]!.find('[data-test="wheel-prize-probability-2-error"]').text()).toBe('Refusée.')
      expect(w.findAll('[role="alert"]').filter(a => a.text() === 'Refusée.')).toHaveLength(1)
    })

    it('422 sur le public d’un lot de la roue normale (colonne absente) : bandeau, pas de champ fantôme', async () => {
      wheelsApi.update.mockRejectedValue(httpError(422, { field: 'prizes[1].audience', detail: 'Public refusé.' }))
      const w = await mountTab('roue')
      await set(w, 'wheel-chances', '4')
      await save(w)
      expect(w.find('[data-test="rewards-field-error-banner"]').text()).toContain('Public refusé. (prizes[1].audience)')
    })

    it('422 sur le public d’un lot de la roue en or : sous le champ', async () => {
      wheelsApi.update.mockRejectedValue(httpError(422, { field: 'prizes[3].audience', detail: 'Public refusé.' }))
      const w = await mountTab('roue-or')
      await set(w, 'wheel-chances', '4')
      await save(w)
      expect(w.find('[data-test="rewards-field-error-banner"]').exists()).toBe(false)
      expect(w.text()).toContain('Public refusé.')
    })

    it('422 sur un champ qu’aucun formulaire n’affiche : bandeau avec le chemin', async () => {
      wheelsApi.update.mockRejectedValue(httpError(422, { field: 'prizes[9].audience', detail: 'Public inconnu.' }))
      const w = await mountTab('roue')
      await set(w, 'wheel-chances', '4')
      await save(w)
      expect(w.find('[data-test="rewards-field-error-banner"]').text()).toContain('Public inconnu. (prizes[9].audience)')
    })

    it('erreur serveur hors champ : message général, brouillon conservé', async () => {
      wheelsApi.update.mockRejectedValue(httpError(500, { detail: 'Panne' }))
      const w = await mountTab('roue')
      await set(w, 'wheel-chances', '4')
      await save(w)
      expect(w.find('[data-test="rewards-error"]').text()).toBe('Panne')
      expect(val(w, 'wheel-chances')).toBe('4')
    })

    it('route d’enregistrement absente (404) : « Pas encore disponible sur ce serveur »', async () => {
      wheelsApi.update.mockRejectedValue(httpError(404))
      const w = await mountTab('roue')
      await set(w, 'wheel-chances', '4')
      await save(w)
      expect(w.find('[data-test="rewards-error"]').text()).toBe('Pas encore disponible sur ce serveur')
    })

    it('un second clic pendant l’envoi n’envoie rien de plus et les champs sont gelés', async () => {
      let finish!: () => void
      wheelsApi.update.mockReturnValue(new Promise((resolve) => { finish = () => resolve({ ...WHEELS.normal, chances: 4 }) }))
      const w = await mountTab('roue')
      await set(w, 'wheel-chances', '4')
      await w.find('[data-test="rewards-save"]').trigger('click')
      await w.find('[data-test="rewards-save"]').trigger('click')
      expect(wheelsApi.update).toHaveBeenCalledTimes(1)
      expect(w.find('[data-test="rewards-save"]').text()).toBe('Enregistrement…')
      expect(isDisabled(w, 'wheel-chances')).toBe(true)
      finish()
      await flushPromises()
      expect(isDisabled(w, 'wheel-chances')).toBe(false)
    })
  })

  describe('Pays', () => {
    it('ouvrir un pays non ouvert demande une confirmation qui cite le statut ; annuler ne change rien', async () => {
      const w = await mountTab('roue')
      expect(w.find('[data-test="wheel-country-221"]').text()).toContain('À vérifier')
      await w.find('[data-test="wheel-country-switch-221"]').trigger('click')
      expect(w.text()).toContain('« À vérifier »')
      await w.find('[data-test="cancel"]').trigger('click')
      expect(w.find('[data-test="wheel-country-switch-221"]').attributes('aria-checked')).toBe('false')
      expect(isDisabled(w, 'rewards-save')).toBe(true)
    })

    it('confirmer ouvre le pays ; l’onglet enregistre la roue puis les pays, sans le statut juridique', async () => {
      const w = await mountTab('roue')
      await w.find('[data-test="wheel-country-switch-225"]').trigger('click')
      expect(w.text()).toContain('« Autorisation requise »')
      await w.find('[data-test="confirm"]').trigger('click')
      expect(w.find('[data-test="wheel-country-switch-225"]').attributes('aria-checked')).toBe('true')
      await set(w, 'wheel-chances', '4')
      await save(w)
      expect(wheelsApi.update.mock.calls.map(c => c[0])).toEqual(['normal', 'countries'])
      expect(wheelsApi.update.mock.calls[1]![1]).toEqual([
        { callingCode: '33', country: 'FR', open: true },
        { callingCode: '221', country: 'SN', open: false },
        { callingCode: '225', country: 'CI', open: true },
      ])
    })

    it('fermer un pays est immédiat, sans confirmation', async () => {
      const w = await mountTab('roue')
      await w.find('[data-test="wheel-country-switch-33"]').trigger('click')
      expect(w.find('[data-test="confirm"]').exists()).toBe(false)
      expect(w.find('[data-test="wheel-country-switch-33"]').attributes('aria-checked')).toBe('false')
      await save(w)
      expect(wheelsApi.update.mock.calls.map(c => c[0])).toEqual(['countries'])
    })

    it('si la roue est refusée, les pays ne partent pas', async () => {
      wheelsApi.update.mockRejectedValueOnce(httpError(422, { field: 'chances', detail: 'Refusé.' }))
      const w = await mountTab('roue')
      await w.find('[data-test="wheel-country-switch-33"]').trigger('click')
      await set(w, 'wheel-chances', '4')
      await save(w)
      expect(wheelsApi.update).toHaveBeenCalledTimes(1)
      expect(w.find('[data-test="wheel-chances-error"]').text()).toBe('Refusé.')
    })
  })

  describe('Arrêt immédiat', () => {
    const active = { ...WHEELS, normal: { ...WHEELS.normal, active: true } }

    it('absent quand la roue est éteinte', async () => {
      const w = await mountTab('roue')
      expect(w.find('[data-test="wheel-stop"]').exists()).toBe(false)
      expect(w.find('[data-test="wheel-off-note"]').exists()).toBe(true)
    })

    it('confirmé : envoie tout de suite les réglages enregistrés, éteints, sans les saisies en cours', async () => {
      const w = await mountTab('roue', active)
      await set(w, 'wheel-chances', '7')
      await w.find('[data-test="wheel-stop"]').trigger('click')
      expect(wheelsApi.update).not.toHaveBeenCalled()
      await w.find('[data-test="confirm"]').trigger('click')
      await flushPromises()
      expect(wheelsApi.update).toHaveBeenCalledTimes(1)
      const [section, body] = wheelsApi.update.mock.calls[0]!
      expect(section).toBe('normal')
      expect(body).toEqual({ ...active.normal, active: false })
      expect(w.find('[data-test="wheel-active"]').attributes('aria-checked')).toBe('false')
      expect(val(w, 'wheel-chances')).toBe('7')
      expect(w.find('[data-test="rewards-message"]').text()).toBe('Roue normale arrêtée.')
      expect(w.find('[data-test="wheel-stop"]').exists()).toBe(false)
    })

    it('refusé : rien n’est envoyé', async () => {
      const w = await mountTab('roue', active)
      await w.find('[data-test="wheel-stop"]').trigger('click')
      await w.find('[data-test="cancel"]').trigger('click')
      expect(wheelsApi.update).not.toHaveBeenCalled()
    })

    it('échec de l’arrêt : le message le dit, la roue reste active', async () => {
      wheelsApi.update.mockRejectedValue(httpError(500, { detail: 'Panne' }))
      const w = await mountTab('roue', active)
      await w.find('[data-test="wheel-stop"]').trigger('click')
      await w.find('[data-test="confirm"]').trigger('click')
      await flushPromises()
      expect(w.find('[data-test="rewards-error"]').text()).toBe('Panne')
      expect(w.find('[data-test="wheel-stop"]').exists()).toBe(true)
    })

    it('activer la roue passe par « Enregistrer », pas par un envoi immédiat', async () => {
      const w = await mountTab('roue')
      await w.find('[data-test="wheel-active"]').trigger('click')
      expect(wheelsApi.update).not.toHaveBeenCalled()
      await save(w)
      expect(wheelsApi.update.mock.calls[0]![1].active).toBe(true)
    })
  })

  describe('Roue en or', () => {
    it('pas d’attente, plafond en solde, solde réservé aux voyageurs, coût moyen d’une série', async () => {
      const w = await mountTab('roue-or')
      expect(w.find('[data-test="wheel-cooldown"]').exists()).toBe(false)
      expect(val(w, 'wheel-wallet-cap')).toBe('2')
      expect(w.findAll('[data-test="wheel-prize-row"]')).toHaveLength(5)
      expect((w.find('[data-test="wheel-prize-type-0"]').element as HTMLSelectElement).value).toBe('WALLET')
      expect(w.find('[data-test="wheel-prize-audience-0"]').attributes('disabled')).toBeDefined()
      expect(w.find('[data-test="wheel-gold-cost"]').text()).toContain('1,23')
      expect(w.find('[data-test="wheel-country-33"]').exists()).toBe(false)
      expect(w.findAll('[data-test="wheel-lost-row"]')).toHaveLength(2)
    })

    it('passer un lot en solde le met sur les voyageurs et retire sa validité du corps', async () => {
      const w = await mountTab('roue-or')
      await w.find('[data-test="wheel-prize-type-3"]').setValue('WALLET')
      expect((w.find('[data-test="wheel-prize-audience-3"]').element as HTMLSelectElement).value).toBe('TRAVELER')
      await set(w, 'wheel-prize-value-3', '1.5')
      await save(w)
      const [section, body] = wheelsApi.update.mock.calls[0]!
      expect(section).toBe('gold')
      expect(body.prizes[3]).toEqual({ id: 'g4', type: 'WALLET', amount: 1.5, probabilityBp: 1500, audience: 'TRAVELER', active: true })
      expect(body).not.toHaveProperty('cooldownMinutes')
    })

    it('montant du solde : 0,50 € à 20 €', async () => {
      const w = await mountTab('roue-or')
      await set(w, 'wheel-prize-value-0', '25')
      expect(w.find('[data-test="wheel-prize-value-0-error"]').text()).toContain('0,50')
      await set(w, 'wheel-prize-value-0', '0,5')
      expect(w.find('[data-test="wheel-prize-value-0-error"]').exists()).toBe(false)
    })

    it('somme des lots d’un public à 100 % : refusée avec un message sur le tableau', async () => {
      const w = await mountTab('roue-or')
      await set(w, 'wheel-prize-probability-3', '90')
      expect(w.find('[data-test="wheel-error-prizes"]').text()).toContain('voyageurs')
      expect(isDisabled(w, 'rewards-save')).toBe(true)
    })

    it('arrêt immédiat de la roue en or', async () => {
      const gold = { ...WHEELS, gold: { ...WHEELS.gold, active: true } }
      const w = await mountTab('roue-or', gold)
      await w.find('[data-test="wheel-stop"]').trigger('click')
      await w.find('[data-test="confirm"]').trigger('click')
      await flushPromises()
      expect(wheelsApi.update.mock.calls[0]![0]).toBe('gold')
      expect(w.find('[data-test="rewards-message"]').text()).toBe('Roue en or arrêtée.')
    })
  })

  describe('Objectifs', () => {
    it('objectifs et sources de la roue en or dans un seul tableau', async () => {
      const w = await mountTab('objectifs')
      expect(w.findAll('[data-test="objective-row"]')).toHaveLength(4)
      expect(w.findAll('[data-test="gold-source-row"]')).toHaveLength(2)
      expect(val(w, 'objective-chances-PAYMENT_METHOD_ADDED')).toBe('1')
      expect(w.find('[data-test="objective-active-PAYMENT_METHOD_ADDED"]').attributes('aria-checked')).toBe('false')
      expect(w.text()).toContain('Filleul livré')
      expect(w.text()).toContain('payer pour jouer')
    })

    it('« Filleul livré » (ancien champ du parrainage) s’enregistre dans les sources or', async () => {
      const w = await mountTab('objectifs')
      await set(w, 'gold-source-chances-REFEREE_DELIVERED', '5')
      await save(w)
      expect(wheelsApi.update).toHaveBeenCalledTimes(1)
      expect(wheelsApi.update).toHaveBeenCalledWith('gold-sources', [
        { type: 'PARCEL_DELIVERED', chances: 3, active: true },
        { type: 'REFEREE_DELIVERED', chances: 5, active: true },
      ])
    })

    it('les deux sections modifiées partent séparément ; bornes 1 à 10', async () => {
      const w = await mountTab('objectifs')
      await set(w, 'objective-chances-PARCEL_SENT', '11')
      expect(w.find('[data-test="objective-chances-PARCEL_SENT-error"]').text()).toContain('1 à 10')
      expect(isDisabled(w, 'rewards-save')).toBe(true)
      await set(w, 'objective-chances-PARCEL_SENT', '4')
      await w.find('[data-test="gold-source-active-PARCEL_DELIVERED"]').trigger('click')
      await save(w)
      expect(wheelsApi.update.mock.calls.map(c => c[0])).toEqual(['objectives', 'gold-sources'])
      expect(wheelsApi.update.mock.calls[0]![1][2]).toEqual({ type: 'PARCEL_SENT', chances: 4, active: true })
    })

    it('422 avec un chemin de tableau : sous la bonne ligne', async () => {
      wheelsApi.update.mockRejectedValue(httpError(422, { field: 'objectives[2].chances', detail: 'Trop de chances.' }))
      const w = await mountTab('objectifs')
      await set(w, 'objective-chances-PARCEL_SENT', '4')
      await save(w)
      expect(w.find('[data-test="objective-chances-PARCEL_SENT-error"]').text()).toBe('Trop de chances.')
    })
  })

  describe('Affichage', () => {
    it('moments, délais, fréquences et garde-fous', async () => {
      const w = await mountTab('affichage')
      expect(w.findAll('[data-test="display-row"]')).toHaveLength(3)
      expect(val(w, 'display-delay-APP_OPEN')).toBe('3')
      expect((w.find('[data-test="display-content-DELIVERY_CONFIRMED"]').element as HTMLSelectElement).value).toBe('GOLD')
      expect(val(w, 'display-max-per-day')).toBe('2')
      expect(val(w, 'display-pause')).toBe('7')
      expect(w.text()).toContain('Jamais affiché')
    })

    it('le contenu « Roue en or » n’est proposé que pour « Colis livré »', async () => {
      const w = await mountTab('affichage')
      const gold = (moment: string) => w.find(`[data-test="display-content-${moment}"] option[value="GOLD"]`).attributes('disabled')
      expect(gold('APP_OPEN')).toBeDefined()
      expect(gold('DELIVERY_CONFIRMED')).toBeUndefined()
    })

    it('délai de 0 à 60 s ; enregistrement de la section', async () => {
      const w = await mountTab('affichage')
      await set(w, 'display-delay-APP_OPEN', '61')
      expect(w.find('[data-test="display-delay-APP_OPEN-error"]').text()).toContain('0 à 60')
      expect(isDisabled(w, 'rewards-save')).toBe(true)
      await set(w, 'display-max-per-day', '21')
      expect(w.find('[data-test="display-max-per-day-error"]').text()).toContain('1 à 20')
      await set(w, 'display-max-per-day', '20')
      await set(w, 'display-pause', '91')
      expect(w.find('[data-test="display-pause-error"]').text()).toContain('1 à 90')
      await set(w, 'display-pause', '90')
      await set(w, 'display-delay-APP_OPEN', '60')
      await w.find('[data-test="display-frequency-APP_OPEN"]').setValue('WEEKLY')
      await w.find('[data-test="display-active-SEARCH_NO_TRIP_RESULTS"]').trigger('click')
      await save(w)
      const [section, body] = wheelsApi.update.mock.calls[0]!
      expect(section).toBe('display')
      expect(body.moments[0]).toEqual({ moment: 'APP_OPEN', content: 'NORMAL', delaySeconds: 60, frequency: 'WEEKLY', active: true })
      expect(body.moments[2].active).toBe(true)
      expect(body.maxPerDay).toBe(20)
      expect(body.pauseDays).toBe(90)
    })
  })

  describe('Indisponible et suivi', () => {
    it('route des roues absente : mention discrète sur les onglets de la roue', async () => {
      wheelsApi.get.mockRejectedValue(httpError(404))
      route.query = { tab: 'roue' }
      const mod = await import('@/pages/recompenses/index.vue')
      const w = mount(mod.default, { global: { stubs: { NuxtLink } } })
      await flushPromises()
      expect(w.find('[data-test="wheels-unavailable"]').text()).toBe('Pas encore disponible sur ce serveur')
      expect(w.find('[data-test="rewards-save"]').exists()).toBe(false)
      expect(w.findAll('[data-tab-id]')).toHaveLength(6)
    })

    it('erreur de lecture hors 404 : message et bouton Réessayer', async () => {
      wheelsApi.get.mockRejectedValueOnce(httpError(500, { detail: 'Panne' }))
      route.query = { tab: 'affichage' }
      const mod = await import('@/pages/recompenses/index.vue')
      const w = mount(mod.default, { global: { stubs: { NuxtLink } } })
      await flushPromises()
      expect(w.find('[data-test="rewards-error"]').text()).toBe('Panne')
      wheelsApi.get.mockResolvedValue(WHEELS)
      await w.find('[data-test="rewards-retry"]').trigger('click')
      await flushPromises()
      expect(w.find('[data-test="display-max-per-day"]').exists()).toBe(true)
    })

    it('Budget et suivi : statistiques de la roue et comptes signalés avec liens vers les fiches', async () => {
      const w = await mountTab('budget')
      expect(w.find('[data-test="wheel-stat-players"]').text()).toContain('120')
      expect(w.find('[data-test="wheel-stat-spins"]').text()).toContain('540')
      expect(w.find('[data-test="wheel-stat-wins"]').text()).toContain('60')
      expect(w.find('[data-test="wheel-stat-codes"]').text()).toContain('58')
      // Les montants sont déjà dans le suivi du parrainage, qui inclut la roue : pas de doublon.
      expect(w.find('[data-test="wheel-stat-wallet"]').exists()).toBe(false)
      expect(w.find('[data-test="wheel-stat-fees"]').exists()).toBe(false)
      expect(w.find('[data-test="wheel-moment-row"]').text()).toContain('Ouverture de l’app')
      const rows = w.findAll('[data-test="wheel-suspicious-row"]')
      expect(rows).toHaveLength(1)
      expect(rows[0]!.text()).toContain('6 livraisons')
      expect(w.find('[data-test="wheel-suspicious-a"]').attributes('href')).toBe('/users/aaaa-1')
      expect(w.find('[data-test="wheel-suspicious-b"]').attributes('href')).toBe('/users/bbbb-2')
    })

    it('aucune paire signalée, aucun moment : mentions vides', async () => {
      wheelsApi.stats.mockResolvedValue({ ...WHEEL_STATS, suspicious: [], moments: [] })
      const w = await mountTab('budget')
      expect(w.find('[data-test="wheel-suspicious-empty"]').exists()).toBe(true)
      expect(w.find('[data-test="wheel-stat-moments"]').exists()).toBe(false)
    })

    it('listes absentes du JSON (champs nuls omis) : ni plantage ni ligne fantôme', async () => {
      const { moments: _m, suspicious: _s, ...bare } = WHEEL_STATS
      wheelsApi.stats.mockResolvedValue(bare)
      const w = await mountTab('budget')
      expect(w.find('[data-test="wheel-stat-players"]').exists()).toBe(true)
      expect(w.find('[data-test="wheel-suspicious-empty"]').exists()).toBe(true)
      expect(w.find('[data-test="wheel-stat-moments"]').exists()).toBe(false)
    })

    it('réglages sans lots, objectifs, pays ni moments : les onglets s’ouvrent à vide', async () => {
      const bare = {
        normal: { active: false, chances: 3, cooldownMinutes: 300, monthlyWinCap: 2, minAge: 18, chancesExpiryDays: 30 },
        gold: { active: false, chances: 3, monthlyWinCap: 4, monthlyWalletWinCap: 2, minAge: 18, chancesExpiryDays: 30 },
        display: { maxPerDay: 2, laterBeforePause: 3, pauseDays: 7 },
      }
      const w = await mountTab('roue', bare)
      expect(w.findAll('[data-test="wheel-prize-row"]')).toHaveLength(0)
      expect(val(w, 'wheel-chances')).toBe('3')
      await w.find('[data-test="rewards-tab-objectifs"]').trigger('click')
      expect(w.findAll('[data-test="objective-row"]')).toHaveLength(0)
      await w.find('[data-test="rewards-tab-affichage"]').trigger('click')
      expect(w.findAll('[data-test="display-row"]')).toHaveLength(0)
    })

    it('erreur sur les statistiques de la roue : dite sans casser le budget', async () => {
      wheelsApi.stats.mockRejectedValue(httpError(500, { detail: 'Stats en panne' }))
      const w = await mountTab('budget')
      expect(w.find('[data-test="wheel-stats-error"]').text()).toBe('Stats en panne')
      expect(w.find('[data-test="rewards-stat-spent"]').exists()).toBe(true)
    })
  })
})
