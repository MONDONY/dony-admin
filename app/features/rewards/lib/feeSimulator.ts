/**
 * Exemple chiffré du réglage « réduction du filleul » : frais Yadony avant et après la remise pour
 * quelques colis. Calcul PUR, miroir simplifié de `CommissionCalculator` du back (grille marginale,
 * minimum de la devise) : un chiffre indicatif en euros, jamais un prix.
 */

import { parseDecimalInput } from '@/features/commission-grid/utils/grid'
import type { CommissionGrid } from '@/features/commission-grid/types/index'

export const EXAMPLE_NETS = [20, 50, 200] as const

/** Sens de la remise : sur les frais Yadony, ou sur le prix de l'envoi (ancien sens). */
export type DiscountMode = 'fee' | 'price'

export interface FeeGrid {
  /** Tranches : `fromEur` = borne basse en euros, `rate` = taux en FRACTION (0,07). */
  tiers: { fromEur: number; rate: number }[]
  /** Commission minimum en euros ; 0 = aucun minimum. */
  minimumEur: number
}

export interface FeeExample {
  net: number
  before: number
  after: number
}

/** Centimes, demi arrondi vers le haut comme le back : `toPrecision` efface le bruit binaire (9,405 donne 9,41). */
const round2 = (n: number) => Math.round(Number((n * 100).toPrecision(12))) / 100

/** Aucune grille en vigueur : le taux unique du réglage `commission_rate`, sans minimum. */
export function flatGrid(rate: number): FeeGrid {
  return { tiers: [{ fromEur: 0, rate }], minimumEur: 0 }
}

/**
 * Grille de l'exemple : la grille en vigueur (tranches et minimum en euros), sinon le taux unique du
 * réglage `commission_rate` (fraction, sans minimum). `null` : rien de lisible, pas d'exemple.
 */
export function toFeeGrid(current: CommissionGrid | null | undefined, flatRate: string | null | undefined): FeeGrid | null {
  if (current?.tiers?.length) {
    return {
      tiers: current.tiers.map(t => ({ fromEur: Number(t.fromEur), rate: Number(t.rate) })),
      minimumEur: Number(current.minimums?.EUR ?? 0),
    }
  }
  const rate = parseDecimalInput(flatRate)
  return rate === null ? null : flatGrid(rate)
}

/** Commission de grille NON arrondie : Σ taux × part du net comprise dans chaque tranche. */
export function gridFee(net: number, tiers: FeeGrid['tiers']): number {
  const sorted = [...tiers].sort((a, b) => a.fromEur - b.fromEur)
  let total = 0
  sorted.forEach((tier, i) => {
    const upper = sorted[i + 1]?.fromEur ?? Number.POSITIVE_INFINITY
    total += tier.rate * Math.max(0, Math.min(net, upper) - tier.fromEur)
  })
  return total
}

/** Un montant nul reste nul ; sinon il ne descend pas sous le minimum. */
const withMinimum = (amount: number, minimum: number) => (amount <= 0 ? 0 : Math.max(amount, minimum))

/** Frais payés sans remise : le minimum vaut aussi ici. */
export function feeBeforeDiscount(net: number, grid: FeeGrid): number {
  return round2(withMinimum(gridFee(net, grid.tiers), grid.minimumEur))
}

/** Arrondi « demi vers le haut » comme le back (`RoundingMode.HALF_UP`), sans bruit flottant. */
const roundHalfUp = (n: number, digits: number) => {
  const f = 10 ** digits
  return Math.round(Number((n * f).toPrecision(12))) / f
}

/**
 * Frais payés avec la remise de `percent` % (0 à 100), arrondis comme `CommissionCalculator` et
 * `PromoDiscount` du back : taux effectif = frais de grille / net (6 décimales), puis
 * - `fee` : remise = taux effectif × p (6 décimales) ;
 * - `price` : remise = p × (1 + taux effectif) (3 décimales) ;
 * frais = net × max(0, taux effectif − remise), puis le minimum sauf si le résultat est 0.
 */
export function feeAfterDiscount(net: number, grid: FeeGrid, percent: number, mode: DiscountMode): number {
  const base = gridFee(net, grid.tiers)
  if (net <= 0 || base <= 0) return 0
  const p = percent / 100
  const effective = roundHalfUp(base / net, 6)
  const reduction = mode === 'fee' ? roundHalfUp(effective * p, 6) : roundHalfUp(p * (1 + effective), 3)
  const discounted = net * Math.max(0, effective - reduction)
  return round2(withMinimum(discounted, grid.minimumEur))
}

/** Une ligne par colis d'exemple ; aucune si le pourcentage n'est pas un nombre. */
export function simulateExamples(
  grid: FeeGrid, percent: number, mode: DiscountMode, nets: readonly number[] = EXAMPLE_NETS,
): FeeExample[] {
  if (!Number.isFinite(percent)) return []
  return nets.map(net => ({
    net,
    before: feeBeforeDiscount(net, grid),
    after: feeAfterDiscount(net, grid, percent, mode),
  }))
}
