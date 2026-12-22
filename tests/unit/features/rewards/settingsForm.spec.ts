/** Brouillon du formulaire : conversion depuis/vers le contrat, bornes du back reprises côté écran. */
import { describe, it, expect } from 'vitest'
import {
  draftFromSettings, draftToInput, validateDraft, isDraftDirty, refereeDiscountErasesFee, isPercentInBounds, type RewardDraft,
} from '@/features/rewards/lib/settingsForm'
import { REWARD_FIELD_LABELS, REWARD_FIELD_TABS } from '@/features/rewards/types/index'
import { SETTINGS, SETTINGS_INPUT } from './fixtures'

const draft = (patch: Partial<RewardDraft> = {}): RewardDraft => ({ ...draftFromSettings(SETTINGS), ...patch })

describe('draftFromSettings / draftToInput', () => {
  it('aller-retour : le corps du PUT reprend les réglages lus', () => {
    expect(draftToInput(draftFromSettings(SETTINGS))).toEqual(SETTINGS_INPUT)
  })
  it('budget absent du JSON : champ vide, puis null (budget retiré)', () => {
    const { monthlyBudgetEur: _omit, ...rest } = SETTINGS
    const d = draftFromSettings(rest)
    expect(d.monthlyBudgetEur).toBe('')
    expect(draftToInput(d).monthlyBudgetEur).toBeNull()
  })
  it('la virgule décimale est acceptée', () => {
    expect(draftToInput(draft({ walletAmount: '2,5' })).walletAmount).toBe(2.5)
  })
})

describe('validateDraft : bornes du back', () => {
  it('réglages d’origine : aucune erreur', () => {
    expect(validateDraft(draft())).toEqual({})
  })
  it('solde offert de 0,50 à 50 €', () => {
    expect(validateDraft(draft({ walletAmount: '0.4' })).walletAmount).toBeTruthy()
    expect(validateDraft(draft({ walletAmount: '0.5' })).walletAmount).toBeUndefined()
    expect(validateDraft(draft({ walletAmount: '50' })).walletAmount).toBeUndefined()
    expect(validateDraft(draft({ walletAmount: '50.01' })).walletAmount).toBeTruthy()
    expect(validateDraft(draft({ walletAmount: '' })).walletAmount).toBeTruthy()
    expect(validateDraft(draft({ walletAmount: 'abc' })).walletAmount).toBeTruthy()
  })
  it('remises de 1 à 100 % sur les frais', () => {
    expect(validateDraft(draft({ discountPercent: '0' })).discountPercent).toBeTruthy()
    expect(validateDraft(draft({ discountPercent: '100' })).discountPercent).toBeUndefined()
    expect(validateDraft(draft({ welcomePercent: '101' })).welcomePercent).toBeTruthy()
  })
  it('remises de 1 à 20 % sur le prix (ancien sens)', () => {
    const old = { feeDiscountEnabled: false }
    expect(validateDraft(draft({ ...old, discountPercent: '20' })).discountPercent).toBeUndefined()
    expect(validateDraft(draft({ ...old, discountPercent: '21' })).discountPercent).toContain('20')
    expect(validateDraft(draft({ ...old, welcomePercent: '80' })).welcomePercent).toBeTruthy()
  })
  it('pourcentages entiers', () => {
    expect(validateDraft(draft({ discountPercent: '12.5' })).discountPercent).toBeTruthy()
  })
  it('validité des codes de 1 à 24 mois', () => {
    expect(validateDraft(draft({ codeValidityMonths: '0' })).codeValidityMonths).toBeTruthy()
    expect(validateDraft(draft({ codeValidityMonths: '24' })).codeValidityMonths).toBeUndefined()
    expect(validateDraft(draft({ codeValidityMonths: '25' })).codeValidityMonths).toBeTruthy()
  })
  it('filleuls récompensés de 1 à 500', () => {
    expect(validateDraft(draft({ maxRewardedReferees: '0' })).maxRewardedReferees).toBeTruthy()
    expect(validateDraft(draft({ maxRewardedReferees: '500' })).maxRewardedReferees).toBeUndefined()
    expect(validateDraft(draft({ maxRewardedReferees: '501' })).maxRewardedReferees).toBeTruthy()
  })
  it('budget : vide accepté (aucun budget), sinon > 0 et au plus 1 000 000 €', () => {
    expect(validateDraft(draft({ monthlyBudgetEur: '' })).monthlyBudgetEur).toBeUndefined()
    expect(validateDraft(draft({ monthlyBudgetEur: '0' })).monthlyBudgetEur).toBeTruthy()
    expect(validateDraft(draft({ monthlyBudgetEur: '1000000' })).monthlyBudgetEur).toBeUndefined()
    expect(validateDraft(draft({ monthlyBudgetEur: '1000001' })).monthlyBudgetEur).toBeTruthy()
  })
  it('seuil d’alerte de 1 à 100 %', () => {
    expect(validateDraft(draft({ budgetAlertPercent: '0' })).budgetAlertPercent).toBeTruthy()
    expect(validateDraft(draft({ budgetAlertPercent: '100' })).budgetAlertPercent).toBeUndefined()
    expect(validateDraft(draft({ budgetAlertPercent: '101' })).budgetAlertPercent).toBeTruthy()
  })
})

describe('isDraftDirty', () => {
  it('vrai dès qu’un champ change, faux au retour à la valeur d’origine', () => {
    expect(isDraftDirty(draft(), SETTINGS)).toBe(false)
    expect(isDraftDirty(draft({ walletAmount: '6' }), SETTINGS)).toBe(true)
    expect(isDraftDirty(draft({ walletAmount: '5.00' }), SETTINGS)).toBe(false)
    expect(isDraftDirty(draft({ feeDiscountEnabled: false }), SETTINGS)).toBe(true)
  })
})

describe('refereeDiscountErasesFee : filleuls factices, d’après le simulateur', () => {
  const GRID = { tiers: [{ fromEur: 0, rate: 0.07 }, { fromEur: 100, rate: 0.06 }, { fromEur: 300, rate: 0.05 }], minimumEur: 1 }

  it('mode frais : 100 % efface les frais d’un colis d’exemple, solde offert de 5 € ou plus', () => {
    expect(refereeDiscountErasesFee(draft({ welcomePercent: '100', walletAmount: '5' }), GRID)).toBe(true)
    expect(refereeDiscountErasesFee(draft({ welcomePercent: '100', walletAmount: '20' }), GRID)).toBe(true)
  })
  it('mode prix : une grosse remise sur le prix efface aussi les frais des petits colis', () => {
    const old = { feeDiscountEnabled: false, walletAmount: '5' }
    expect(refereeDiscountErasesFee(draft({ ...old, welcomePercent: '20' }), GRID)).toBe(true)
    // 5 % : il reste des frais sur chaque colis d'exemple
    expect(refereeDiscountErasesFee(draft({ ...old, welcomePercent: '5' }), GRID)).toBe(false)
  })
  it('pas d’avertissement sous 5 € de solde, ni quand il reste des frais', () => {
    expect(refereeDiscountErasesFee(draft({ welcomePercent: '100', walletAmount: '4.99' }), GRID)).toBe(false)
    expect(refereeDiscountErasesFee(draft({ welcomePercent: '99', walletAmount: '5' }), GRID)).toBe(false)
  })
  it('pourcentage hors bornes ou illisible : pas d’avertissement', () => {
    expect(refereeDiscountErasesFee(draft({ welcomePercent: '150', walletAmount: '5' }), GRID)).toBe(false)
    expect(refereeDiscountErasesFee(draft({ feeDiscountEnabled: false, welcomePercent: '80' }), GRID)).toBe(false)
    expect(refereeDiscountErasesFee(draft({ welcomePercent: 'abc' }), GRID)).toBe(false)
  })
  it('sans grille lisible : seul le cas certain (100 % sur les frais) avertit', () => {
    expect(refereeDiscountErasesFee(draft({ welcomePercent: '100', walletAmount: '5' }), null)).toBe(true)
    expect(refereeDiscountErasesFee(draft({ welcomePercent: '99', walletAmount: '5' }), null)).toBe(false)
    expect(refereeDiscountErasesFee(draft({ feeDiscountEnabled: false, welcomePercent: '20' }), null)).toBe(false)
  })
})

describe('isPercentInBounds', () => {
  it('1 à 100 sur les frais, 1 à 20 sur le prix, entiers', () => {
    expect(isPercentInBounds('100', true)).toBe(true)
    expect(isPercentInBounds('101', true)).toBe(false)
    expect(isPercentInBounds('0', true)).toBe(false)
    expect(isPercentInBounds('20', false)).toBe(true)
    expect(isPercentInBounds('21', false)).toBe(false)
    expect(isPercentInBounds('12.5', true)).toBe(false)
    expect(isPercentInBounds('', true)).toBe(false)
  })
})

describe('libellés et onglets des champs', () => {
  it('chaque champ a un libellé français et un onglet', () => {
    for (const f of ['walletAmount', 'discountPercent', 'welcomePercent', 'codeValidityMonths', 'maxRewardedReferees',
      'monthlyBudgetEur', 'budgetAlertPercent'] as const) {
      expect(REWARD_FIELD_LABELS[f]).toMatch(/^[A-ZÉ]/)
      expect(['parrainage', 'budget']).toContain(REWARD_FIELD_TABS[f])
    }
    expect(REWARD_FIELD_TABS.walletAmount).toBe('parrainage')
    expect(REWARD_FIELD_TABS.budgetAlertPercent).toBe('budget')
  })
})
