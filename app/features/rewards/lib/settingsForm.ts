import { parseDecimalInput } from '@/features/commission-grid/utils/grid'
import { simulateExamples, type FeeGrid } from '@/features/rewards/lib/feeSimulator'
import type { RewardField, RewardSettingsInput } from '@/features/rewards/types/index'

/** Saisies en texte brut : un champ vide ou à moitié tapé ne doit pas devenir 0. */
export interface RewardDraft {
  walletAmount: string
  discountPercent: string
  welcomePercent: string
  codeValidityMonths: string
  maxRewardedReferees: string
  feeDiscountEnabled: boolean
  monthlyBudgetEur: string
  budgetAlertPercent: string
}

/** Solde offert à partir duquel un filleul factice à 100 % de remise devient rentable. */
export const FAKE_REFEREE_WALLET_THRESHOLD = 5

const MAX_PERCENT_ON_PRICE = 20
const MAX_BUDGET = 1_000_000

const text = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n))

export function draftFromSettings(s: RewardSettingsInput): RewardDraft {
  return {
    walletAmount: text(s.walletAmount),
    discountPercent: text(s.discountPercent),
    welcomePercent: text(s.welcomePercent),
    codeValidityMonths: text(s.codeValidityMonths),
    maxRewardedReferees: text(s.maxRewardedReferees),
    feeDiscountEnabled: s.feeDiscountEnabled,
    monthlyBudgetEur: text(s.monthlyBudgetEur),
    budgetAlertPercent: text(s.budgetAlertPercent),
  }
}

/** Corps du PUT. À n'appeler que sur un brouillon sans erreur (`validateDraft`). */
export function draftToInput(d: RewardDraft): RewardSettingsInput {
  return {
    walletAmount: parseDecimalInput(d.walletAmount) as number,
    discountPercent: parseDecimalInput(d.discountPercent) as number,
    welcomePercent: parseDecimalInput(d.welcomePercent) as number,
    codeValidityMonths: parseDecimalInput(d.codeValidityMonths) as number,
    maxRewardedReferees: parseDecimalInput(d.maxRewardedReferees) as number,
    feeDiscountEnabled: d.feeDiscountEnabled,
    monthlyBudgetEur: parseDecimalInput(d.monthlyBudgetEur),
    budgetAlertPercent: parseDecimalInput(d.budgetAlertPercent) as number,
  }
}

const isInt = (n: number) => Number.isInteger(n)

function intInRange(raw: string, min: number, max: number, what: string): string | undefined {
  const n = parseDecimalInput(raw)
  if (n === null || !isInt(n) || n < min || n > max) return `${what} : un nombre entier de ${min} à ${max}.`
  return undefined
}

/** Bornes de `RewardSettingsService` (back), reprises pour griser l'enregistrement avant l'aller-retour. */
export function validateDraft(d: RewardDraft): Partial<Record<RewardField, string>> {
  const errors: Partial<Record<RewardField, string>> = {}

  const wallet = parseDecimalInput(d.walletAmount)
  if (wallet === null || wallet < 0.5 || wallet > 50) errors.walletAmount = 'Solde offert : entre 0,50 € et 50 €.'

  const maxPercent = d.feeDiscountEnabled ? 100 : MAX_PERCENT_ON_PRICE
  const percentWhat = d.feeDiscountEnabled ? 'Réduction' : 'Réduction sur le prix'
  const discount = intInRange(d.discountPercent, 1, maxPercent, percentWhat)
  if (discount) errors.discountPercent = discount
  const welcome = intInRange(d.welcomePercent, 1, maxPercent, percentWhat)
  if (welcome) errors.welcomePercent = welcome

  const months = intInRange(d.codeValidityMonths, 1, 24, 'Validité')
  if (months) errors.codeValidityMonths = months
  const referees = intInRange(d.maxRewardedReferees, 1, 500, 'Filleuls récompensés')
  if (referees) errors.maxRewardedReferees = referees

  if (d.monthlyBudgetEur.trim() !== '') {
    const budget = parseDecimalInput(d.monthlyBudgetEur)
    if (budget === null || budget <= 0 || budget > MAX_BUDGET) {
      errors.monthlyBudgetEur = 'Budget : plus de 0 € et 1 000 000 € au plus, ou vide pour ne pas en fixer.'
    }
  }
  const alert = intInRange(d.budgetAlertPercent, 1, 100, 'Seuil d’alerte')
  if (alert) errors.budgetAlertPercent = alert

  return errors
}

/** Le brouillon diffère-t-il de ce que le back a enregistré ? Comparé en nombres : « 5.00 » = « 5 ». */
export function isDraftDirty(d: RewardDraft, saved: RewardSettingsInput): boolean {
  const a = draftFromSettings(saved)
  const num = (s: string) => parseDecimalInput(s)
  return d.feeDiscountEnabled !== a.feeDiscountEnabled
    || (['walletAmount', 'discountPercent', 'welcomePercent', 'codeValidityMonths', 'maxRewardedReferees',
      'monthlyBudgetEur', 'budgetAlertPercent'] as const).some(k => num(d[k]) !== num(a[k]))
}

/** Pourcentage entier dans les bornes du back : 1 à 100 sur les frais, 1 à 20 sur le prix. */
export function isPercentInBounds(raw: string, feeDiscountEnabled: boolean): boolean {
  const n = parseDecimalInput(raw)
  return n !== null && isInt(n) && n >= 1 && n <= (feeDiscountEnabled ? 100 : MAX_PERCENT_ON_PRICE)
}

/**
 * Filleuls factices : si la remise du filleul efface les frais d'un colis d'exemple (dans un sens
 * comme dans l'autre) pendant que le parrain touche 5 € ou plus, un faux filleul ne coûte rien et
 * fait gagner du solde. Avertissement seulement, jamais un blocage. Sans grille lisible, seul le cas
 * certain (100 % sur les frais) est signalé.
 */
export function refereeDiscountErasesFee(d: RewardDraft, grid: FeeGrid | null): boolean {
  const wallet = parseDecimalInput(d.walletAmount)
  if (wallet === null || wallet < FAKE_REFEREE_WALLET_THRESHOLD) return false
  if (!isPercentInBounds(d.welcomePercent, d.feeDiscountEnabled)) return false
  const welcome = parseDecimalInput(d.welcomePercent) as number
  if (!grid) return d.feeDiscountEnabled && welcome >= 100
  const mode = d.feeDiscountEnabled ? 'fee' : 'price'
  return simulateExamples(grid, welcome, mode).some(r => r.after === 0)
}
