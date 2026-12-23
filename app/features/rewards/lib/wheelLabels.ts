import type {
  DisplayContent, DisplayFrequency, DisplayMoment, GoldSourceType, LegalStatus, ObjectiveType, PrizeAudience,
} from '@/features/rewards/types/wheel'

/** Textes des écrans 10, 11 et 16 : ce que le serveur désigne par un code, l'équipe le lit en français. */

export const OBJECTIVE_META: Record<ObjectiveType, { label: string; unlock: string; repeat: string }> = {
  ACCOUNT_COMPLETED: { label: 'Terminer son compte', unlock: 'Profil complété et identité vérifiée', repeat: 'Une seule fois' },
  PAYMENT_METHOD_ADDED: { label: 'Ajouter un moyen de paiement', unlock: 'Carte ou mobile money', repeat: 'Une seule fois' },
  PARCEL_SENT: { label: 'Envoyer un colis', unlock: 'Colis confirmé avec un voyageur', repeat: 'À chaque colis' },
  TRIP_FIRST_PARCEL: { label: 'Créer un trajet', unlock: 'Premier colis accepté dans le trajet', repeat: 'Une fois par trajet' },
}

export const GOLD_SOURCE_META: Record<GoldSourceType, { label: string; unlock: string; repeat: string }> = {
  PARCEL_DELIVERED: { label: 'Colis livré', unlock: 'Pour l’expéditeur et le voyageur', repeat: 'À chaque colis' },
  REFEREE_DELIVERED: { label: 'Filleul livré', unlock: 'Premier colis du filleul livré', repeat: 'Une fois par filleul' },
}

export const MOMENT_META: Record<DisplayMoment, { label: string; condition: string }> = {
  APP_OPEN: { label: 'Ouverture de l’app', condition: 'S’il reste des chances à jouer' },
  PARCEL_ACCEPTED: { label: 'Colis confirmé', condition: 'Expéditeur, et voyageur pour le premier colis du trajet' },
  DELIVERY_CONFIRMED: { label: 'Colis livré', condition: 'Expéditeur et voyageur, sauf litige' },
  TRIP_PUBLISHED: { label: 'Trajet publié', condition: 'Rappelle qu’un premier colis ouvre la roue' },
  REQUEST_PUBLISHED: { label: 'Demande publiée', condition: 'Rappelle qu’un colis confirmé ouvre la roue' },
  KYC_VERIFIED: { label: 'Identité vérifiée', condition: 'Compte terminé, chances gagnées' },
  SEARCH_NO_TRIP_RESULTS: { label: 'Recherche sans résultat', condition: 'Encourage à publier une demande' },
}

export const CONTENT_LABELS: Record<DisplayContent, string> = {
  NORMAL: 'Roue normale', GOLD: 'Roue en or', OBJECTIVE: 'Objectif à atteindre',
}
export const FREQUENCY_LABELS: Record<DisplayFrequency, string> = {
  DAILY: '1 fois par jour', WEEKLY: '1 fois par semaine', ALWAYS: 'À chaque fois',
}
export const LEGAL_STATUS_LABELS: Record<LegalStatus, string> = {
  OPEN: 'Ouverte', TO_CHECK: 'À vérifier', AUTHORIZATION_REQUIRED: 'Autorisation requise',
}
export const AUDIENCE_LABELS: Record<PrizeAudience, string> = {
  ALL: 'Tous', SENDER: 'Expéditeurs', TRAVELER: 'Voyageurs',
}

/** « SN » → « Sénégal » ; un code inconnu reste tel quel. */
export function countryName(code: string): string {
  try {
    return new Intl.DisplayNames('fr', { type: 'region' }).of(code) ?? code
  } catch {
    return code
  }
}
