/**
 * Récompenses de parrainage (page Récompenses), contrat de `AdminRewardController` (yadony-back,
 * PR « récompenses du parrainage »). Les montants arrivent en nombres JSON ; les champs nuls sont
 * ABSENTS du JSON (Jackson NON_NULL) : `monthlyBudgetEur`, `budgetEur` et `updatedBy` peuvent manquer.
 * `updatedAt` est en UTC, sans fuseau.
 */

/** Corps de `PUT /admin/rewards/settings` : objet complet, seul `monthlyBudgetEur` peut manquer ou être nul. */
export interface RewardSettingsInput {
  /** Solde offert au parrain, en euros (0,50 à 50). */
  walletAmount: number
  /** Réduction du parrain, en % (1 à 100 sur les frais, 1 à 20 sur le prix). */
  discountPercent: number
  /** Réduction du filleul, en % (mêmes bornes). */
  welcomePercent: number
  codeValidityMonths: number
  maxRewardedReferees: number
  /** Vrai : réductions sur les frais Yadony ; faux : sur le prix de l'envoi (ancien sens). */
  feeDiscountEnabled: boolean
  /** Budget mensuel en euros ; nul ou absent = aucun budget. */
  monthlyBudgetEur?: number | null
  budgetAlertPercent: number
}

export interface RewardSettings extends RewardSettingsInput {
  updatedAt?: string | null
  updatedBy?: string | null
}

/** Suivi d'un mois calendaire (Europe/Paris). */
export interface RewardStats {
  /** `2027-01`. */
  month: string
  budgetEur?: number | null
  spentEur: number
  walletGrantedEur: number
  waivedFeesEur: number
  codesIssued: number
  codesUsed: number
  refereesSignedUp: number
  refereesDelivered: number
}

/** Champs de réglage que le back peut désigner dans un 422 (`field`). */
export type RewardField =
  | 'walletAmount' | 'discountPercent' | 'welcomePercent' | 'codeValidityMonths'
  | 'maxRewardedReferees' | 'monthlyBudgetEur' | 'budgetAlertPercent'

export const REWARDS_UNAVAILABLE = 'Pas encore disponible sur ce serveur'

/** Libellé français de chaque champ, pour dire « Réduction du parrain » et non `discountPercent`. */
export const REWARD_FIELD_LABELS: Record<RewardField, string> = {
  walletAmount: 'Solde offert',
  discountPercent: 'Réduction du parrain',
  welcomePercent: 'Réduction du filleul',
  codeValidityMonths: 'Validité des codes',
  maxRewardedReferees: 'Filleuls récompensés au maximum',
  monthlyBudgetEur: 'Budget maximum',
  budgetAlertPercent: 'Seuil d’alerte',
}

/** Onglet de la page où vit chaque champ. */
export const REWARD_FIELD_TABS: Record<RewardField, 'parrainage' | 'budget'> = {
  walletAmount: 'parrainage',
  discountPercent: 'parrainage',
  welcomePercent: 'parrainage',
  codeValidityMonths: 'parrainage',
  maxRewardedReferees: 'parrainage',
  monthlyBudgetEur: 'budget',
  budgetAlertPercent: 'budget',
}
