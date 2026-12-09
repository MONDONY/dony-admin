import { describe, it, expect, vi, beforeEach } from 'vitest'

const apiMock = vi.fn()
vi.mock('@/composables/useApi', () => ({ useApi: () => apiMock }))

import { vitrineService } from '@/features/vitrine/services/vitrineService'

describe('vitrineService', () => {
  beforeEach(() => { apiMock.mockReset(); apiMock.mockResolvedValue(undefined) })

  it('listPending() lit la file PENDING paginée', async () => {
    await vitrineService.listPending(1, 20)
    expect(apiMock).toHaveBeenCalledWith('/admin/vitrine/posters', { query: { status: 'PENDING', page: 1, size: 20 } })
  })

  it('approve() et reject() postent la décision, le refus avec son motif', async () => {
    await vitrineService.approve('p1')
    await vitrineService.reject('p1', 'PHONE_NUMBER')
    expect(apiMock.mock.calls[0]).toEqual(['/admin/vitrine/posters/p1/approve', { method: 'POST' }])
    expect(apiMock.mock.calls[1]).toEqual(['/admin/vitrine/posters/p1/reject', { method: 'POST', body: { reason: 'PHONE_NUMBER' } }])
  })

  it('un identifiant inattendu ne sort jamais de son segment de chemin', async () => {
    await vitrineService.approve('../x?y=1')
    await vitrineService.reject('a/b', 'OTHER')
    expect(apiMock.mock.calls.map((c) => c[0])).toEqual([
      '/admin/vitrine/posters/..%2Fx%3Fy%3D1/approve',
      '/admin/vitrine/posters/a%2Fb/reject',
    ])
  })
})
