export type ServiceId =
  | 'SERVER' | 'DATABASE' | 'STRIPE' | 'MOBILE_MONEY' | 'IDENTITY'
  | 'STORAGE' | 'NOTIFICATIONS' | 'MESSAGING' | 'MESSAGE_FUNCTION' | 'EMAIL'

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
