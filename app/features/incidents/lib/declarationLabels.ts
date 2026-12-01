/**
 * Libellés des déclarations de remise et de livraison (back #809) : les cinq types de litige qu'elles
 * ouvrent et les lignes de la section « Déclarations » du dossier. Une valeur inconnue (ajoutée plus
 * tard par le back) s'affiche brute, une valeur vide en tiret.
 */

/** Partagé par le poste des incidents, la fiche colis et la fiche utilisateur. */
export const DECLARATION_DISPUTE_TYPE_LABELS: Readonly<Record<string, string>> = {
  HANDOVER_DENIED: 'Remise niée par le voyageur',
  DELIVERY_DENIED_CONTESTED: 'Livraison niée, contestée par le voyageur',
  HANDOVER_UNCONFIRMED: 'Remise non confirmée',
  DELIVERY_UNCONFIRMED: 'Livraison non confirmée',
  SENDER_NO_SHOW_UNCONTESTED: 'Absence de l’expéditeur non contestée',
}

const STAGES: Record<string, string> = { HANDOVER: 'Remise du colis', DELIVERY: 'Livraison du colis' }
const PARTIES: Record<string, string> = { SENDER: 'Expéditeur', TRAVELER: 'Voyageur' }
const STATUSES: Record<string, string> = {
  ASKED: 'Question posée',
  PENDING: 'En attente de l’autre partie',
  CONFIRMED: 'Confirmée',
  AUTO_CONFIRMED: 'Confirmée automatiquement',
  DENIED: 'Démentie par l’autre partie',
  CONTESTED: 'Litige ouvert',
  WITHDRAWN: 'Retirée',
  SUPERSEDED: 'Remplacée',
}

const labelFrom = (table: Record<string, string>) => (value: string | null | undefined): string =>
  (value ? (table[value] ?? value) : '—')

export const declarationStageLabel = labelFrom(STAGES)
export const declarationPartyLabel = labelFrom(PARTIES)
export const declarationStatusLabel = labelFrom(STATUSES)
