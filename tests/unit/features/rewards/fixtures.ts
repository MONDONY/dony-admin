import type { RewardSettings, RewardSettingsInput, RewardStats } from '@/features/rewards/types/index'

export const SETTINGS_INPUT: RewardSettingsInput = {
  walletAmount: 5, discountPercent: 80, welcomePercent: 100, codeValidityMonths: 6, maxRewardedReferees: 50,
  feeDiscountEnabled: true, monthlyBudgetEur: 200, budgetAlertPercent: 80,
}

/** Réponse du GET : champs nuls absents (Jackson NON_NULL). */
export const SETTINGS: RewardSettings = {
  ...SETTINGS_INPUT, updatedAt: '2026-12-22T16:40:00', updatedBy: '5b0c1f0e-0000-4000-8000-000000000001',
}

export const STATS: RewardStats = {
  month: '2027-01', budgetEur: 200, spentEur: 13, walletGrantedEur: 5, waivedFeesEur: 8,
  codesIssued: 4, codesUsed: 1, refereesSignedUp: 6, refereesDelivered: 2,
}

export function httpError(status: number, data: Record<string, unknown> = {}) {
  return Object.assign(new Error(`${status}`), { statusCode: status, data })
}
