import { describe, it, expect, vi, beforeEach } from 'vitest'

const apiMock = vi.fn()
vi.mock('@/composables/useApi', () => ({ useApi: () => apiMock }))

import { rewardsService } from '@/features/rewards/services/rewardsService'
import { SETTINGS_INPUT } from './fixtures'

describe('rewardsService', () => {
  beforeEach(() => { apiMock.mockReset(); apiMock.mockResolvedValue(undefined) })

  it('getSettings() lit les réglages', async () => {
    await rewardsService.getSettings()
    expect(apiMock).toHaveBeenCalledWith('/admin/rewards/settings')
  })

  it('updateSettings() envoie l’objet complet en PUT', async () => {
    await rewardsService.updateSettings(SETTINGS_INPUT)
    expect(apiMock).toHaveBeenCalledWith('/admin/rewards/settings', { method: 'PUT', body: SETTINGS_INPUT })
  })

  it('stats() sans mois : le mois en cours côté back', async () => {
    await rewardsService.stats()
    expect(apiMock).toHaveBeenCalledWith('/admin/rewards/stats', { query: {} })
  })

  it('stats(mois) passe le mois demandé', async () => {
    await rewardsService.stats('2027-01')
    expect(apiMock).toHaveBeenCalledWith('/admin/rewards/stats', { query: { month: '2027-01' } })
  })
})
