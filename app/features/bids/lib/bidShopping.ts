import type { AdminBidDetail, AdminBidShoppingCapture } from '@/features/bids/types/index'

type Tone = 'success' | 'danger' | 'warning' | 'info' | 'neutral'

/** Code inconnu (back plus récent que l'admin) : rendu lisible, jamais une erreur. */
function humanize(code: string): string {
  const words = code.replace(/_/g, ' ').toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** États de `ShoppingParcelState` côté back. */
const STATES: Record<string, { label: string; tone: Tone }> = {
  AWAITING_CONSENT: { label: 'Attend l’accord du voyageur', tone: 'neutral' },
  CONSENTED: { label: 'Pas encore reçu', tone: 'info' },
  PROBLEM: { label: 'Problème signalé', tone: 'danger' },
  RECEIVED: { label: 'Reçu et conforme', tone: 'success' },
  DEFERRED: { label: 'Reporté, pas encore reçu', tone: 'warning' },
  RECEIVED_DEFERRED: { label: 'Reçu, resté chez le voyageur', tone: 'warning' },
  CLOSED: { label: 'Terminé', tone: 'neutral' },
}
export function shoppingStateMeta(state: string | null | undefined): { label: string; tone: Tone } {
  if (!state) return { label: 'Inconnu', tone: 'neutral' }
  return STATES[state] ?? { label: humanize(state), tone: 'neutral' }
}

/** Colis accepté, selon l'état de l'achat ; état inconnu : on attend toujours l'achat. */
const ACCEPTED: Record<string, string> = {
  PROBLEM: 'Le voyageur a signalé un problème à la réception de l’achat.',
  DEFERRED: 'L’achat n’est pas arrivé avant le départ du voyageur, le colis est reporté.',
  RECEIVED_DEFERRED: 'Achat reçu trop tard par le voyageur, le colis est reporté.',
}
/**
 * « Où en est-on » d'un achat en ligne, là où la phrase d'un colis ordinaire serait fausse : personne ne remet l'achat
 * au voyageur, un marchand le lui livre. `null` : la phrase ordinaire convient.
 */
export function shoppingPhrase(bid: AdminBidDetail): string | null {
  if (!bid.shopping) return null
  switch (bid.status) {
    // En espèces, un colis en attente vient toujours d'un prix accepté : le voyageur doit avancer les frais.
    case 'PENDING': return bid.paymentMethod === 'CASH' ? 'Prix accepté, le voyageur doit encore régler les frais de service.' : null
    case 'ACCEPTED': return ACCEPTED[bid.shopping.state] ?? 'Accepté par le voyageur, l’achat n’est pas encore arrivé chez lui.'
    case 'HANDED_OVER': return 'Achat reçu et vérifié par le voyageur, en attente du départ.'
    case 'PARCEL_REFUSED': return 'Le voyageur a refusé l’achat à la réception.'
    default: return null
  }
}

const PROBLEMS: Record<string, string> = {
  FORBIDDEN_CONTENT: 'contenu interdit',
  MISSING_OR_DIFFERENT: 'article manquant ou différent',
  DAMAGED: 'article abîmé',
  OTHER: 'autre motif',
}
export function shoppingProblemLabel(reason: string): string {
  return PROBLEMS[reason] ?? humanize(reason).toLowerCase()
}

/** Pourquoi l'adresse du voyageur n'est pas affichée : jamais « masquée » quand elle n'existe pas. */
export function shoppingAddressNote(status: string | null | undefined): string {
  switch (status) {
    case 'NOT_GIVEN': return 'Pas encore donnée : le voyageur n’a pas accepté la réception.'
    case 'MASKED': return 'Réservée aux admins qui consultent les fiches utilisateur.'
    case 'ERASED': return 'Effacée avec le compte du voyageur.'
    default: return '—'
  }
}

/** Ce qu'on dit d'une capture de boutique qui ne peut pas s'ouvrir. */
export function shoppingCaptureNote(capture: AdminBidShoppingCapture | null | undefined): string {
  switch (capture?.status) {
    case 'MASKED': return 'Jointe, réservée aux admins qui consultent les fiches utilisateur.'
    case 'PURGED': return 'Effacée après la durée de conservation.'
    case 'AVAILABLE': return 'Indisponible pour l’instant.'
    default: return 'Aucune'
  }
}
