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
  IDENTITY_CHECK: 'Vérification d’identité',
  IDENTITY_EVENT: 'Réponse de Didit',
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

/** Nom en clair ; une route hors liste garde son modèle, seul moyen de la reconnaître. */
export function exchangeName(e: Exchange): string {
  if (e.kind === 'MESSAGE_SENT' && e.origin === 'SERVER') return 'Message automatique'
  // Kind inconnu de cette version de la console : même repli qu'une route hors liste.
  const known = e.kind ? KIND_LABELS[e.kind] : undefined
  return known ?? `${e.method === 'GET' ? 'Lecture' : 'Action'} ${e.route}`
}
