import type { ServiceError, ServiceHealth, ServiceId, SupervisionSnapshot } from '@/features/supervision/types/index'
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
