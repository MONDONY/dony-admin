const MONTHS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
]

/**
 * `2027-01` → `janvier 2027`. Lu à la main, jamais via `Date` : un mois civil n'a pas de fuseau
 * horaire, et `new Date('2027-01')` (minuit UTC) reculerait d'un mois à l'ouest de Greenwich.
 */
export function formatMonthFr(month: string): string {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month)
  return m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : month
}
