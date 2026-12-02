export type DisputeStatus = 'OPEN' | 'RESOLVED'
/**
 * Les cinq premières se choisissent avec `/resolve` ; `PARCEL_*` viennent d'une décision sur le colis
 * (`/parcel-decision`), `WITHDRAWN_BY_PARTY` d'une partie qui retire sa position (back #809).
 */
export type DisputeResolution =
  | 'RESOLVED_FOR_SENDER' | 'RESOLVED_FOR_TRAVELER' | 'GUARANTEE_PAID' | 'DISMISSED' | 'SPLIT'
  | 'PARCEL_HANDED_OVER' | 'PARCEL_DELIVERED' | 'PARCEL_NOT_HANDED_OVER' | 'WITHDRAWN_BY_PARTY'
export type DisputeStatusFilter = 'TOUS' | DisputeStatus

/** Statut du colis décidé par l'admin sur un litige de déclaration (`POST /admin/disputes/{id}/parcel-decision`). */
export type ParcelDecision = 'HANDED_OVER' | 'DELIVERED' | 'NOT_HANDED_OVER'

/** Déclaration de remise ou de livraison du colis d'un litige, sans photo ni donnée personnelle (back #809). */
export interface AdminDisputeDeclaration {
  id: string
  /** `HANDOVER` (remise) ou `DELIVERY` (livraison). */
  stage: string
  /** `SENDER` ou `TRAVELER`. */
  declaredBy: string
  /** `ASKED`, `PENDING`, `CONFIRMED`, `AUTO_CONFIRMED`, `DENIED`, `CONTESTED`, `WITHDRAWN` ou `SUPERSEDED`. */
  status: string
  disputeType: string | null
  /** Vrai quand aucune partie n'a déclaré (escalade par la tâche planifiée), back #811. Absent sur un ancien back. */
  automatic?: boolean
  createdAt: string
  respondedAt: string | null
  /** Échéance de la validation automatique (livraison en attente). */
  autoConfirmAt: string | null
}

export interface AdminDisputeListItem {
  id: string; bidId: string; type: string; status: DisputeStatus
  senderName: string | null; travelerName: string | null; refundFrozen: boolean; createdAt: string
  /** Montant du colis (paiement, à défaut prix négocié) et sa devise, en unité principale. Absents sur un back antérieur. */
  amount?: number | null; currency?: string | null
}
export interface AdminDisputeDetail extends AdminDisputeListItem {
  resolution: DisputeResolution | null; resolvedAt: string | null; resolutionNote: string | null
  beneficiaryUserId: string | null
  /** Parties du litige, pour désigner le bénéficiaire d'un fonds de garantie. */
  senderId?: string | null; travelerId?: string | null
  /** Devise du colis (bid) : celle du fonds de garantie. Absente sans bid ou backend pas encore déployé. */
  bidCurrency?: string | null
  /** Versement fonds de garantie déjà fait, sinon null. */
  guaranteeAmountCents?: number | null; guaranteeCurrency?: string | null
  /** Partage chiffré décidé (FLUTTER-E2), en unité principale de la devise. Absent sur un back antérieur. */
  senderRefundAmount?: number | null; travelerPayoutAmount?: number | null; splitCurrency?: string | null
  /** Exécution du partage chez Stripe, null sans partage. */
  split?: AdminDisputeSplit | null
  /** Statut actuel du colis (`BidStatus`), null sans colis. Les quatre champs suivants manquent sur un back antérieur à #809. */
  bidStatus?: string | null
  /** Le back accepte une décision sur le colis : type de déclaration, colis lié, litige ouvert. Absent vaut faux. */
  parcelDecisionAllowed?: boolean
  /** Décisions acceptées pour le statut actuel du colis, dans l'ordre d'affichage. Absent ou vide : aucune. */
  allowedParcelDecisions?: ParcelDecision[] | null
  /** Déclarations de remise et de livraison du colis, les plus récentes d'abord. */
  declarations?: AdminDisputeDeclaration[] | null
}

export type DisputeSplitStatus = 'CLAIMED' | 'SENDER_REFUNDED' | 'COMPLETED'
export interface AdminDisputeSplit {
  id: string; senderRefundAmount: number; travelerPayoutAmount: number; currency: string
  mode: 'REFUND_TRANSFER' | 'PARTIAL_CAPTURE'; status: DisputeSplitStatus; attempts: number
  lastError: string | null; stripeRefundId: string | null; stripeTransferId: string | null; completedAt: string | null
}

/** `GET /admin/disputes/{id}/split-options` : ce qui peut être réparti sur le colis du litige. */
export interface AdminDisputeSplitOptions {
  splittable: boolean
  /** Code de refus RFC 7807 quand `splittable` est faux (espèces, mobile money, hors séquestre…). */
  reasonCode: string | null
  currency: string | null; amount: number | null; commission: number | null
  refunded: number | null; netAvailable: number | null; rail: string | null; paymentStatus: string | null
}

/** Raison lisible d'un partage impossible. */
export const SPLIT_REFUSAL_LABELS: Record<string, string> = {
  'split-not-applicable-cash': 'Envoi payé en espèces : Yadony ne détient pas le prix du transport.',
  'split-mobile-money-unsupported': 'Paiement mobile money : partage non pris en charge, utilisez le remboursement ou la libération intégrale.',
  'split-legacy-unsupported': 'Paiement carte ancien modèle : partage non pris en charge.',
  'payment-not-in-escrow': "Le paiement n'est plus en séquestre.",
  'payment-disputed': 'Chargeback en cours sur ce paiement.',
  'split-already-exists': 'Un partage existe déjà pour ce paiement.',
  'split-nothing-available': 'Aucun net restant à répartir.',
  'split-no-payment': 'Aucun paiement rattaché à ce colis.',
  'split-no-bid': 'Litige sans colis.',
  'dispute-already-resolved': 'Litige déjà résolu.',
}

/** Unités décimales de la devise (franc CFA sans centimes). */
export function currencyDecimals(currency?: string | null): number {
  const c = (currency ?? 'EUR').toUpperCase()
  return c === 'XOF' || c === 'XAF' ? 0 : 2
}
/** Geste tracé dans l'audit d'un incident (du plus récent au plus ancien). */
export interface IncidentHistoryEntry {
  action: string
  detail?: string | null
  at?: string | null
  actorEmail?: string | null
  note?: string | null
}
/** Autre litige ou déclaration d'absence d'une des deux parties. */
export interface RelatedIncident {
  kind: 'DISPUTE' | 'NOSHOW'
  id: string
  /** Type du litige, ou motif de la déclaration d'absence. */
  type: string
  scope?: NoShowScope | null
  /** Litige ouvert, ou absence qui attend encore une décision. */
  open: boolean
  createdAt: string
}
/** `GET /admin/disputes/{id}/context` et `GET /admin/cancellations/{id}/context` (back #658). */
export interface IncidentContext { related: RelatedIncident[]; history: IncidentHistoryEntry[] }

export interface AdminDisputePage { content: AdminDisputeListItem[]; totalElements: number; totalPages: number; number: number; size: number }
export const GUARANTEE_FUND_MAX_CENTS = 20000

/**
 * Plafond du fonds de garantie (200 euros) à l'échelle de la devise du colis, en centièmes de
 * l'unité principale. Saisi « en euros » quelle que soit la devise, le plafond bloquait tout
 * versement réaliste en franc CFA (200 XOF valent 0,30 euro). Barème indicatif, le backend
 * ne plafonne pas.
 */
const UNITS_PER_EUR: Record<string, number> = { EUR: 1, USD: 1.08, CAD: 1.47, GBP: 0.85, CHF: 0.94, XOF: 655.957, XAF: 655.957 }
export function guaranteeFundMaxCents(currency?: string | null): number {
  const rate = UNITS_PER_EUR[(currency ?? 'EUR').toUpperCase()] ?? 1
  return Math.round(GUARANTEE_FUND_MAX_CENTS * rate)
}

// ---------------------------------------------------------------------------
// No-shows (GET /admin/cancellations, dony-back feature/admin-noshows-arbitrage)
// ---------------------------------------------------------------------------

export type NoShowStatus = 'PENDING_CONFIRMATION' | 'CONTESTED' | 'CONFIRMED' | 'RESOLVED'
export type NoShowStatusFilter = NoShowStatus | 'ALL'
/** HANDOVER = absence au départ (remise du colis), DELIVERY = absence à l'arrivée (livraison). */
export type NoShowScope = 'HANDOVER' | 'DELIVERY'
export type NoShowScopeFilter = NoShowScope | 'ALL'
export type NoShowReason = 'SENDER_NO_SHOW' | 'RECIPIENT_NO_SHOW' | 'TRAVELER_DELIVERY_NO_SHOW'
export type NoShowPartyRole = 'SENDER' | 'TRAVELER' | 'RECIPIENT'
/** Décision d'un administrateur ; un rejet donne status=RESOLVED. */
export type NoShowAdminDecision = 'CONFIRMED' | 'REJECTED'

export interface NoShowParty { userId?: string | null; name?: string | null; role: NoShowPartyRole }
export interface NoShowTrip { departureCity?: string | null; arrivalCity?: string | null; departureDate?: string | null }

/** Ligne telle que le back la renvoie (champs nuls omis). */
export interface AdminNoShowRaw {
  id: string; bidId: string
  scope?: NoShowScope | null
  reason: NoShowReason | (string & {})
  status?: NoShowStatus | null
  contestationDeadline?: string | null
  remainingMinutes?: number | null
  createdAt: string
  declarant?: NoShowParty | null
  accused?: NoShowParty | null
  trip?: NoShowTrip | null
  handoverAt?: string | null
  /** Prix du colis en unités principales de `currency`. */
  amount?: number | null
  currency?: string | null
  paymentMethod?: string | null
  paymentStatus?: string | null
  bidStatus?: string | null
  dispute?: { id: string; status: string } | null
  canConfirm?: boolean | null
  canReject?: boolean | null
  /** Statut de la commission (remise en espèces), `amount` est alors nul. */
  commissionStatus?: string | null
  adminDecision?: NoShowAdminDecision | null
  decidedAt?: string | null
  /** Motif interne de l'administrateur, jamais envoyé aux parties. */
  decisionReason?: string | null
  /** Ancien back : UUID de l'auteur et statut sous un autre nom, rien d'autre. */
  cancelledBy?: string | null
  noShowStatus?: NoShowStatus | null
}

/** Ligne normalisée pour l'écran : `legacy` = ancien back (ni portée, ni noms, ni décision de rejet). */
export interface AdminNoShow {
  id: string; bidId: string
  legacy: boolean
  scope: NoShowScope | null
  reason: string
  status: NoShowStatus
  contestationDeadline: string | null
  remainingMinutes: number | null
  createdAt: string
  declarant: NoShowParty | null
  accused: NoShowParty | null
  trip: NoShowTrip | null
  handoverAt: string | null
  amount: number | null
  currency: string | null
  paymentMethod: string | null
  paymentStatus: string | null
  bidStatus: string | null
  dispute: { id: string; status: string } | null
  canConfirm: boolean
  canReject: boolean
  commissionStatus: string | null
  adminDecision: NoShowAdminDecision | null
  decidedAt: string | null
  decisionReason: string | null
}

export interface AdminNoShowPageRaw { content: AdminNoShowRaw[]; totalElements: number; totalPages: number; number: number; size: number }
export interface AdminNoShowPage { content: AdminNoShow[]; totalElements: number; totalPages: number; number: number; size: number }
export interface NoShowFilters { status: NoShowStatusFilter; scope: NoShowScopeFilter }
export type NoShowDecision = 'confirm' | 'reject'
/** `disputePending` : confirmé à l'arrivée, le litige n'existe pas encore (créé après la réponse). */
export type NoShowDecisionResult = { ok: true; message: string; disputePending?: boolean } | { ok: false; message: string; code: string | null }
export const NOSHOW_REASON_MIN = 10
export const NOSHOW_REASON_MAX = 500
