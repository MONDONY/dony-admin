import type { Exchange, ExchangeStep, ExchangesPage, HistoryPage, ServiceError, ServiceHealth, ServiceId, ServiceUsage, SupervisionSnapshot, UsagePage } from '@/features/supervision/types/index'
import { SERVICE_ORDER } from '@/features/supervision/lib/serviceTexts'

export const STARTED_AT = '2026-12-25T08:00:00Z'
export const NOW = '2026-12-25T14:00:00Z'

export const health = (service: ServiceId, over: Partial<ServiceHealth> = {}): ServiceHealth => ({
  service, state: 'UP', totalCalls: 10, recentCalls: 4, recentFailures: 0, averageMs: 42,
  lastCallAt: NOW, lastFailureAt: null, lastFailureCode: null, ...over,
})

export const failure = (over: Partial<ServiceError> = {}): ServiceError => ({
  id: 1, at: '2026-12-25T13:58:00Z', service: 'STRIPE', code: '502', requestId: 'abc123def456',
  method: 'POST', route: '/bids/checkout', httpStatus: 503, ...over,
})

export function snapshot(services: Partial<Record<ServiceId, Partial<ServiceHealth>>> = {}, over: Partial<SupervisionSnapshot> = {}): SupervisionSnapshot {
  return {
    generatedAt: NOW, startedAt: STARTED_AT, checking: false, errors: [],
    services: SERVICE_ORDER.map(id => health(id, services[id])), ...over,
  }
}

export const step = (service: ServiceId, over: Partial<ExchangeStep> = {}): ExchangeStep => ({
  service, startMs: 5, durationMs: 40, calls: 1, failures: 0, code: null, deferred: false, ...over,
})

export const exchange = (over: Partial<Exchange> = {}): Exchange => ({
  id: 1, requestId: '4be1c09d77aa', at: NOW, kind: 'CARD_PAYMENT', origin: 'SENDER_APP', method: 'POST', route: '/bids/checkout',
  httpStatus: 200, durationMs: 420, result: 'DONE', sqlCount: 0, steps: [], ...over,
})

export const page = (exchanges: Exchange[] = [], revision = 1, startedAt = STARTED_AT): ExchangesPage => ({ startedAt, revision, exchanges })

export const usage = (service: ServiceId, over: Partial<ServiceUsage> = {}): ServiceUsage => ({ service, calls: 12, failures: 0, averageMs: 42, series: [0, 4, 8], ...over })
export const usagePage = (services: ServiceUsage[] = [], over: Partial<UsagePage> = {}): UsagePage => ({
  available: true, since: '2026-11-01T00:00:00Z', from: NOW, to: NOW, bucketSeconds: 60, services, ...over,
})
export const historyPage = (exchanges: Exchange[] = [], next: string | null = null): HistoryPage => ({ available: true, exchanges, next })
