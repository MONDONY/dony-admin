import type { AdminBidShoppingCapture } from '@/features/bids/types/index'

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
