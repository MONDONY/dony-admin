import { describe, it, expect, vi, beforeEach } from 'vitest'

const apiMock = vi.fn()
vi.mock('@/composables/useApi', () => ({ useApi: () => apiMock }))

import { wheelsService } from '@/features/rewards/services/wheelsService'

describe('wheelsService', () => {
  beforeEach(() => { apiMock.mockReset(); apiMock.mockResolvedValue(undefined) })

  it('get() lit tous les réglages des roues', async () => {
    await wheelsService.get()
    expect(apiMock).toHaveBeenCalledWith('/admin/rewards/wheels')
  })

  it('update() envoie une section seule en PUT, sur la route de la section', async () => {
    const body = [{ type: 'PARCEL_DELIVERED' as const, chances: 3, active: true }]
    await wheelsService.update('gold-sources', body)
    expect(apiMock).toHaveBeenCalledWith('/admin/rewards/wheels/gold-sources', { method: 'PUT', body })
  })

  it('stats() sans mois puis avec un mois', async () => {
    await wheelsService.stats()
    expect(apiMock).toHaveBeenLastCalledWith('/admin/rewards/wheels/stats', { query: {} })
    await wheelsService.stats('2027-01')
    expect(apiMock).toHaveBeenLastCalledWith('/admin/rewards/wheels/stats', { query: { month: '2027-01' } })
  })
})
