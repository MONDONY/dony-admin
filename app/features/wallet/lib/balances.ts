import type { MoneyAmount } from '@/features/user-profile/types/index'

/**
 * Soldes à montrer à côté d'un nom : les devises non nulles, jamais additionnées. Tous à zéro : un seul zéro,
 * dans la première devise. Aucun compte : liste vide.
 */
export function balancesToShow(balances: MoneyAmount[] | null | undefined): MoneyAmount[] {
  const all = balances ?? []
  const nonZero = all.filter(b => b.amountCents !== 0)
  return nonZero.length > 0 ? nonZero : all.slice(0, 1)
}
