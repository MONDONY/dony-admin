import type { Exchange, ExchangeKind, ExchangeOrigin, ExchangeResult } from '@/features/supervision/types/index'
import type { NodeTone } from './cityNodes'

const KIND_LABELS: Readonly<Record<ExchangeKind, string>> = {
  MESSAGE_SENT: 'Message envoyé',
  MEDIA_SENT: 'Photo ou vocal envoyé',
  QUESTION_ASKED: 'Question posée',
  CALL_STARTED: 'Appel lancé',
  PARCEL_REQUESTED: 'Demande de kilos',
  OFFER_MADE: 'Offre envoyée',
  OFFER_ACCEPTED: 'Offre acceptée',
  OFFER_REJECTED: 'Offre refusée',
  PARCEL_CANCELLED: 'Colis annulé',
  PARCEL_PHOTO: 'Photo du colis',
  TRACKING_STEP: 'Étape du suivi',
  DELIVERY_CONFIRMED: 'Livraison confirmée',
  RECEPTION_CONFIRMED: 'Réception confirmée',
  TRIP_PUBLISHED: 'Trajet publié',
  TRIP_UPDATED: 'Trajet modifié',
  TRIP_ARRIVED: 'Arrivée signalée',
  CARD_PAYMENT: 'Paiement par carte',
  MOBILE_MONEY_PAYMENT: 'Paiement Mobile Money',
  WALLET_TOPUP: 'Recharge du solde',
  STRIPE_EVENT: 'Réponse de Stripe',
  MOBILE_MONEY_EVENT: 'Réponse de pawaPay',
  SIGN_UP: 'Inscription',
  CODE_SENT: 'Code envoyé',
  CODE_CHECKED: 'Code vérifié',
  IDENTITY_CHECK: 'Vérification d’identité',
  IDENTITY_EVENT: 'Réponse de Didit',
  ASSISTANT_ASKED: 'Question à l’assistant',
}

export const RESULT_LABELS: Readonly<Record<ExchangeResult, string>> = {
  DONE: 'Terminé', REFUSED: 'Refusé', INCOMPLETE: 'Incomplet', FAILED: 'Échec',
}
export const RESULT_TONES: Readonly<Record<ExchangeResult, NodeTone>> = {
  DONE: 'ok', REFUSED: 'idle', INCOMPLETE: 'warn', FAILED: 'bad',
}
export const RESULT_HELP: Readonly<Record<ExchangeResult, string>> = {
  DONE: 'Tout s’est bien passé.',
  REFUSED: 'Refus normal (carte refusée, saisie invalide, place prise). Ce n’est pas une panne.',
  INCOMPLETE: 'L’action est faite, mais un service a échoué en chemin.',
  FAILED: 'L’action n’est pas faite.',
}

export const ORIGIN_LABELS: Readonly<Record<ExchangeOrigin, string>> = {
  APP: 'L’app Yadony',
  SENDER_APP: 'L’app de l’expéditeur',
  TRAVELER_APP: 'L’app du voyageur',
  WEB: 'Le site ou la console',
  SERVER: 'Yadony, message automatique',
  STRIPE: 'Stripe',
  MOBILE_MONEY: 'pawaPay',
  IDENTITY: 'Didit',
  OTHER: 'Un autre service',
}

/** Montré par défaut : une action de la liste, ou n'importe quel échange où quelque chose a échoué. */
export const isAction = (e: Exchange) => e.kind !== null || e.result === 'FAILED' || e.result === 'INCOMPLETE'

/** Au-delà, la page dit que c'est calme : une ville immobile ne doit pas passer pour une panne. */
const QUIET_MS = 60_000

/** Activité en clair, mesurée avec l'horloge du serveur (`now`) et non celle de l'appareil. */
export function activityLabel(lastAt: string | null, now: string): string {
  if (!lastAt) return 'Calme : aucune activité depuis le démarrage du serveur.'
  const ms = Date.parse(now) - Date.parse(lastAt)
  if (ms < QUIET_MS) return 'Activité en cours.'
  const minutes = Math.floor(ms / 60_000)
  const hours = Math.floor(minutes / 60)
  // Espaces insécables : « 23 » et « min » ne se séparent pas en fin de ligne.
  return `Calme : dernière activité il y a\u00A0${hours ? `${hours}\u00A0h` : `${minutes}\u00A0min`}.`
}

/** Nom en clair ; une route hors liste garde son modèle, seul moyen de la reconnaître. */
export function exchangeName(e: Exchange): string {
  if (e.kind === 'MESSAGE_SENT' && e.origin === 'SERVER') return 'Message automatique'
  // Kind inconnu de cette version de la console : même repli qu'une route hors liste.
  const known = e.kind ? KIND_LABELS[e.kind] : undefined
  return known ?? `${e.method === 'GET' ? 'Lecture' : 'Action'} ${e.route}`
}
