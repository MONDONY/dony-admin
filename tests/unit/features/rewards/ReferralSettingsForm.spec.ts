import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ReferralSettingsForm from '@/features/rewards/components/ReferralSettingsForm.vue'
import { draftFromSettings } from '@/features/rewards/lib/settingsForm'
import { SETTINGS } from './fixtures'

const GRID = { tiers: [{ fromEur: 0, rate: 0.07 }, { fromEur: 100, rate: 0.06 }, { fromEur: 300, rate: 0.05 }], minimumEur: 1 }
const flat = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ')

function mountForm(props: Record<string, unknown> = {}) {
  return mount(ReferralSettingsForm, {
    props: { draft: draftFromSettings(SETTINGS), errors: {}, grid: GRID, fakeRefereeWarning: false, ...props },
  })
}

describe('ReferralSettingsForm', () => {
  it('affiche les valeurs du brouillon', () => {
    const w = mountForm()
    expect((w.find('[data-test="rewards-discount-percent"]').element as HTMLInputElement).value).toBe('80')
    expect((w.find('[data-test="rewards-welcome-percent"]').element as HTMLInputElement).value).toBe('100')
    expect((w.find('[data-test="rewards-wallet-amount"]').element as HTMLInputElement).value).toBe('5')
    expect((w.find('[data-test="rewards-code-validity"]').element as HTMLInputElement).value).toBe('6')
    expect((w.find('[data-test="rewards-max-referees"]').element as HTMLInputElement).value).toBe('50')
  })

  it('une saisie remonte le champ et sa valeur, sans toucher au brouillon reçu', async () => {
    const w = mountForm()
    await w.find('[data-test="rewards-wallet-amount"]').setValue('7')
    expect(w.emitted('change')![0]).toEqual(['walletAmount', '7'])
  })

  it('l’erreur d’un champ s’affiche sous ce champ, et le marque invalide', () => {
    const w = mountForm({ errors: { discountPercent: 'Réduction : un nombre entier de 1 à 100.' } })
    expect(w.find('[data-test="rewards-error-discountPercent"]').text()).toContain('de 1 à 100')
    expect(w.find('[data-test="rewards-discount-percent"]').attributes('aria-invalid')).toBe('true')
    expect(w.find('[data-test="rewards-welcome-percent"]').attributes('aria-invalid')).toBeUndefined()
  })

  describe('type de réduction', () => {
    it('deux choix, « sur les frais » coché quand feeDiscountEnabled', () => {
      const w = mountForm()
      expect(w.text()).toContain('Sur les frais Yadony')
      expect(w.text()).toContain('Sur le prix de l’envoi (ancien)')
      expect((w.find('[data-test="rewards-mode-fee"]').element as HTMLInputElement).checked).toBe(true)
      expect((w.find('[data-test="rewards-mode-price"]').element as HTMLInputElement).checked).toBe(false)
    })

    it('mode « frais » : note sur la publication de la nouvelle version de l’app', () => {
      expect(mountForm().find('[data-test="rewards-mode-note"]').text())
        .toContain('Publiez d’abord la nouvelle version de l’app')
    })

    it('mode « prix » : pas de note de publication', () => {
      const w = mountForm({ draft: { ...draftFromSettings(SETTINGS), feeDiscountEnabled: false } })
      expect(w.find('[data-test="rewards-mode-note"]').exists()).toBe(false)
    })

    it('changer de mode demande confirmation : rien n’est émis avant', async () => {
      const w = mountForm()
      await w.find('[data-test="rewards-mode-price"]').trigger('change')
      expect(w.find('[role="dialog"]').exists()).toBe(true)
      expect(w.emitted('set-mode')).toBeUndefined()
      await w.find('[data-test="confirm"]').trigger('click')
      expect(w.emitted('set-mode')![0]).toEqual([false])
      expect(w.find('[role="dialog"]').exists()).toBe(false)
    })

    it('annuler la confirmation garde le mode et remet la case d’origine', async () => {
      const w = mountForm()
      await w.find('[data-test="rewards-mode-price"]').trigger('change')
      await w.find('[data-test="cancel"]').trigger('click')
      expect(w.emitted('set-mode')).toBeUndefined()
      expect(w.find('[role="dialog"]').exists()).toBe(false)
      expect((w.find('[data-test="rewards-mode-fee"]').element as HTMLInputElement).checked).toBe(true)
    })

    it('vers « frais » : la confirmation rappelle de publier d’abord l’app', async () => {
      const w = mountForm({ draft: { ...draftFromSettings(SETTINGS), feeDiscountEnabled: false } })
      await w.find('[data-test="rewards-mode-fee"]').trigger('change')
      expect(w.find('[role="dialog"]').text()).toContain('Publiez d’abord la nouvelle version de l’app')
      await w.find('[data-test="confirm"]').trigger('click')
      expect(w.emitted('set-mode')![0]).toEqual([true])
    })

    it('vers « prix » : la confirmation dit que les anciennes récompenses gardent leurs conditions', async () => {
      const w = mountForm()
      await w.find('[data-test="rewards-mode-price"]').trigger('change')
      expect(w.find('[role="dialog"]').text()).toContain('gardent leurs conditions')
    })

    it('recliquer le mode déjà actif n’ouvre rien', async () => {
      const w = mountForm()
      await w.find('[data-test="rewards-mode-fee"]').trigger('change')
      expect(w.find('[role="dialog"]').exists()).toBe(false)
    })
  })

  describe('exemple chiffré sous les pourcentages', () => {
    it('trois colis à 20, 50 et 200 €, frais avant et après, minimum compris', () => {
      const w = mountForm()
      const rows = w.findAll('[data-test="rewards-example-welcome"] [data-test="rewards-example-row"]')
      expect(rows).toHaveLength(3)
      // Filleul à 100 % sur les frais : tout est effacé, minimum compris.
      expect(flat(rows[0]!.text())).toContain('20 €')
      expect(flat(rows[0]!.text())).toContain('1,40 €')
      expect(flat(rows[0]!.text())).toContain('0,00 €')
      expect(flat(rows[2]!.text())).toContain('200 €')
      expect(flat(rows[2]!.text())).toContain('13,00 €')
    })

    it('parrain à 80 % : le minimum relève les petits colis', () => {
      const rows = mountForm().findAll('[data-test="rewards-example-discount"] [data-test="rewards-example-row"]')
      expect(flat(rows[0]!.text())).toContain('1,40 €')
      expect(flat(rows[0]!.text())).toContain('1,00 €')
      expect(flat(rows[2]!.text())).toContain('2,60 €')
    })

    it('suit le sens : sur le prix, la remise efface les frais d’un petit colis', () => {
      const w = mountForm({ draft: { ...draftFromSettings(SETTINGS), feeDiscountEnabled: false, discountPercent: '20' } })
      const rows = w.findAll('[data-test="rewards-example-discount"] [data-test="rewards-example-row"]')
      expect(flat(rows[0]!.text())).toContain('0,00 €')
    })

    it('pourcentage hors bornes : pas d’exemple (101 % sur les frais, 21 % sur le prix)', () => {
      const w = mountForm({ draft: { ...draftFromSettings(SETTINGS), discountPercent: '101' } })
      expect(w.find('[data-test="rewards-example-discount"]').exists()).toBe(false)
      const old = mountForm({ draft: { ...draftFromSettings(SETTINGS), feeDiscountEnabled: false, discountPercent: '21', welcomePercent: '20' } })
      expect(old.find('[data-test="rewards-example-discount"]').exists()).toBe(false)
      expect(old.find('[data-test="rewards-example-welcome"]').exists()).toBe(true)
    })

    it('pourcentage illisible : pas d’exemple', () => {
      const w = mountForm({ draft: { ...draftFromSettings(SETTINGS), discountPercent: 'abc' } })
      expect(w.find('[data-test="rewards-example-discount"]').exists()).toBe(false)
      expect(w.find('[data-test="rewards-example-welcome"]').exists()).toBe(true)
    })

    it('grille inconnue : mention discrète à la place de l’exemple', () => {
      const w = mountForm({ grid: null })
      expect(w.find('[data-test="rewards-example-welcome"]').exists()).toBe(false)
      expect(w.find('[data-test="rewards-example-missing"]').text()).toContain('Exemple indisponible')
    })

    it('dit d’où vient le calcul', () => {
      expect(mountForm({ gridLabel: 'grille en vigueur' }).text()).toContain('grille en vigueur')
    })
  })

  it('avertissement filleuls factices : visible seulement quand demandé, jamais bloquant', () => {
    expect(mountForm().find('[data-test="rewards-fake-warning"]').exists()).toBe(false)
    const w = mountForm({ fakeRefereeWarning: true })
    const warning = w.find('[data-test="rewards-fake-warning"]')
    expect(warning.text()).toContain('filleul factice')
    expect(warning.text()).toContain('aucun frais')
    expect(warning.text()).toContain('le parrain gagnerait quand même le solde offert')
    expect(w.find('[data-test="rewards-welcome-percent"]').attributes('disabled')).toBeUndefined()
  })

  it('explique ce que les réglages changent et ne changent pas', () => {
    const text = mountForm().text()
    expect(text).toContain('Les récompenses et les codes déjà émis gardent leurs conditions')
    expect(text).toContain('Le solde offert ne paie que les frais des colis payés en espèces')
  })
})

describe('ReferralSettingsForm : pendant l’enregistrement', () => {
  it('tous les champs et les cases sont désactivés', () => {
    const w = mountForm({ disabled: true })
    for (const id of ['rewards-discount-percent', 'rewards-welcome-percent', 'rewards-wallet-amount',
      'rewards-code-validity', 'rewards-max-referees', 'rewards-mode-fee', 'rewards-mode-price']) {
      expect(w.find(`[data-test="${id}"]`).attributes('disabled'), id).toBeDefined()
    }
  })
  it('actifs sinon', () => {
    expect(mountForm().find('[data-test="rewards-wallet-amount"]').attributes('disabled')).toBeUndefined()
  })
})
