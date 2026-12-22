import { describe, it, expect, vi, beforeEach } from 'vitest'

const grids = vi.hoisted(() => ({ list: vi.fn() }))
const settings = vi.hoisted(() => ({ list: vi.fn() }))
vi.mock('@/features/commission-grid/services/commissionGridService', () => ({ commissionGridService: grids }))
vi.mock('@/features/settings/services/settingsService', () => ({ settingsService: settings }))

import { useFeeGrid } from '@/features/rewards/composables/useFeeGrid'

const GRID = {
  id: 'g1', effectiveFrom: '2026-10-01T08:00:00',
  tiers: [{ fromEur: 0, rate: 0.07 }], minimums: { EUR: 1 },
}
const RATE = [{ key: 'commission_rate', value: '0.05', type: 'DECIMAL', updatedAt: null, updatedByEmail: null }]
const empty = { history: { content: [], page: 0, size: 1, totalElements: 0, totalPages: 0, last: true } }

describe('useFeeGrid', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    grids.list.mockResolvedValue({ current: GRID, ...empty })
    settings.list.mockResolvedValue(RATE)
  })

  it('grille en vigueur : ses tranches et son minimum en euros', async () => {
    const f = useFeeGrid()
    await f.load()
    expect(grids.list).toHaveBeenCalledWith(0, 1)
    expect(f.grid.value).toEqual({ tiers: [{ fromEur: 0, rate: 0.07 }], minimumEur: 1 })
    expect(f.label.value).toBe('grille de commission en vigueur')
  })

  it('aucune grille : le taux unique commission_rate, sans minimum', async () => {
    grids.list.mockResolvedValue(empty)
    const f = useFeeGrid()
    await f.load()
    expect(f.grid.value).toEqual({ tiers: [{ fromEur: 0, rate: 0.05 }], minimumEur: 0 })
    expect(f.label.value).toBe('taux unique de commission')
  })

  it('lectures en échec : pas de grille, jamais d’exception', async () => {
    grids.list.mockRejectedValue(new Error('404'))
    settings.list.mockRejectedValue(new Error('500'))
    const f = useFeeGrid()
    await expect(f.load()).resolves.toBeUndefined()
    expect(f.grid.value).toBeNull()
  })

  it('grille illisible mais taux unique lisible : le taux unique', async () => {
    grids.list.mockRejectedValue(new Error('boom'))
    const f = useFeeGrid()
    await f.load()
    expect(f.grid.value?.tiers[0]?.rate).toBe(0.05)
  })
})
