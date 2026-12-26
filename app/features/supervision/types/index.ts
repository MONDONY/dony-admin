export type ServiceId =
  | 'SERVER' | 'DATABASE' | 'STRIPE' | 'MOBILE_MONEY' | 'IDENTITY'
  | 'STORAGE' | 'NOTIFICATIONS' | 'MESSAGING' | 'MESSAGE_FUNCTION' | 'EMAIL'
  | 'SMS' | 'CALLS' | 'ADDRESSES' | 'FLIGHTS' | 'ASSISTANT' | 'OTHER'

export type ServiceState = 'UP' | 'SLOW' | 'UNSTABLE' | 'DOWN' | 'UNKNOWN' | 'DISABLED'

export interface ServiceHealth {
  service: ServiceId
  state: ServiceState
  /** Appels depuis le démarrage du serveur ; l'écart entre deux lectures donne l'activité. */
  totalCalls: number
  recentCalls: number
  recentFailures: number
  averageMs: number | null
  lastCallAt: string | null
  lastFailureAt: string | null
  lastFailureCode: string | null
}

export interface ServiceError {
  id: number
  at: string
  service: ServiceId
  code: string
  requestId: string | null
  method: string | null
  route: string | null
  httpStatus: number | null
}

export interface SupervisionSnapshot {
  generatedAt: string
  startedAt: string
  checking: boolean
  services: ServiceHealth[]
  errors: ServiceError[]
}

/** Où casse la liaison entre cette page et le serveur, quand elle casse. */
export type LinkState = 'OK' | 'SERVER_DOWN' | 'UNREACHABLE' | 'DATABASE_DOWN'

export type ExchangeKind =
  | 'MESSAGE_SENT' | 'MEDIA_SENT' | 'QUESTION_ASKED' | 'CALL_STARTED'
  | 'PARCEL_REQUESTED' | 'OFFER_MADE' | 'OFFER_ACCEPTED' | 'OFFER_REJECTED' | 'PARCEL_CANCELLED'
  | 'PARCEL_PHOTO' | 'TRACKING_STEP' | 'DELIVERY_CONFIRMED' | 'RECEPTION_CONFIRMED'
  | 'TRIP_PUBLISHED' | 'TRIP_UPDATED' | 'TRIP_ARRIVED'
  | 'CARD_PAYMENT' | 'MOBILE_MONEY_PAYMENT' | 'WALLET_TOPUP' | 'STRIPE_EVENT' | 'MOBILE_MONEY_EVENT'
  | 'SIGN_UP' | 'CODE_SENT' | 'CODE_CHECKED' | 'IDENTITY_CHECK' | 'IDENTITY_EVENT' | 'ASSISTANT_ASKED'

export type ExchangeOrigin =
  | 'APP' | 'SENDER_APP' | 'TRAVELER_APP' | 'WEB' | 'SERVER' | 'STRIPE' | 'MOBILE_MONEY' | 'IDENTITY' | 'OTHER'

export type ExchangeResult = 'DONE' | 'REFUSED' | 'INCOMPLETE' | 'FAILED'

export interface ExchangeStep {
  service: ServiceId
  /** Compté depuis l'arrivée de la requête. */
  startMs: number
  durationMs: number
  calls: number
  failures: number
  code: string | null
  /** L'étape a eu lieu après la réponse (notification, e-mail). */
  deferred: boolean
}

export interface Exchange {
  id: number
  requestId: string | null
  at: string
  /** Null : route hors de la liste des actions. */
  kind: ExchangeKind | null
  origin: ExchangeOrigin
  method: string
  route: string
  httpStatus: number
  durationMs: number
  result: ExchangeResult
  sqlCount: number
  steps: ExchangeStep[]
}

export interface ExchangesPage { startedAt: string; revision: number; exchanges: Exchange[] }

export interface ServiceUsage {
  service: ServiceId
  calls: number
  failures: number
  /** Null pour la base, comptée en requêtes SQL. */
  averageMs: number | null
  /** Appels par tranche de `bucketSeconds`, du début à la fin de la période. */
  series: number[]
}

export interface UsagePage {
  /** Faux tant que le serveur n'a pas préparé son historique. */
  available: boolean
  /** Début de l'historique : avant, zéro voudrait dire « on ne sait pas ». */
  since: string | null
  from: string
  to: string
  bucketSeconds: number
  services: ServiceUsage[]
}

export interface HistoryPage { available: boolean; exchanges: Exchange[]; next: string | null }

export interface HistoryQuery {
  from: Date
  to: Date
  service?: ServiceId | null
  everything?: boolean
  failed?: boolean
  oldestFirst?: boolean
  cursor?: string | null
}
