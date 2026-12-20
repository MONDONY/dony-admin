import { describe, it, expect, vi, beforeEach } from 'vitest'
vi.mock('@/features/exports/services/exportService')
vi.mock('@/lib/downloadBlob', () => ({ downloadBlob: vi.fn() }))
import { useExports } from '@/features/exports/composables/useExports'
import { EXPORT_TYPES } from '@/features/exports/types/index'
import { exportService } from '@/features/exports/services/exportService'
import { downloadBlob } from '@/lib/downloadBlob'
const svc = exportService as any
const dl = downloadBlob as any

describe('useExports', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    svc.fetchBlob = vi.fn().mockResolvedValue(new Blob(['x'], { type: 'text/csv' }))
  })

  it('run fetches the blob and triggers a download with a typed filename', async () => {
    const e = useExports()
    e.filters.type = 'transactions'
    await e.run()
    expect(svc.fetchBlob).toHaveBeenCalledWith({ type: 'transactions', from: null, to: null, status: null })
    expect(dl).toHaveBeenCalledTimes(1)
    expect(dl.mock.calls[0][1]).toContain('transactions')
    expect(dl.mock.calls[0][1]).toMatch(/\.csv$/)
  })

  it.each(['announcements', 'package-requests'] as const)('exporte le type %s avec un nom de fichier typé', async (type) => {
    const e = useExports()
    e.filters.type = type
    e.filters.from = '2026-12-01'
    e.filters.to = '2026-12-31'
    await e.run()
    expect(svc.fetchBlob).toHaveBeenCalledWith({ type, from: '2026-12-01', to: '2026-12-31', status: null })
    expect(dl.mock.calls[0][1]).toBe(`export-${type}-2026-12-01_2026-12-31.csv`)
  })

  it('propose annonces et demandes d\'envoi dans la liste des types', () => {
    const values = EXPORT_TYPES.map(t => t.value)
    expect(values).toEqual(expect.arrayContaining(['announcements', 'package-requests']))
    expect(EXPORT_TYPES.find(t => t.value === 'package-requests')?.label).toBe('Demandes d\'envoi')
  })

  it('changer de type remet le statut sur « tous »', async () => {
    const e = useExports()
    e.filters.type = 'announcements'
    e.filters.status = 'COMPLETED'
    e.filters.type = 'package-requests'
    await Promise.resolve()
    expect(e.filters.status).toBeNull()
  })

  it('toggles isLoading around the run', async () => {
    const e = useExports()
    let during = false
    svc.fetchBlob.mockImplementation(async () => { during = e.isLoading.value; return new Blob([]) })
    await e.run()
    expect(during).toBe(true)
    expect(e.isLoading.value).toBe(false)
  })

  it('captures errors and does not download', async () => {
    svc.fetchBlob.mockRejectedValue(new Error('export boom'))
    const e = useExports()
    await e.run()
    expect(e.error.value).toBe('export boom')
    expect(dl).not.toHaveBeenCalled()
  })

  it('lit le detail du ProblemDetail reçu en Blob (réponse attendue en blob)', async () => {
    const body = new Blob([JSON.stringify({ detail: 'La période ne peut dépasser 12 mois' })], { type: 'application/problem+json' })
    svc.fetchBlob.mockRejectedValue(Object.assign(new Error('400 Bad Request'), { data: body }))
    const e = useExports()
    await e.run()
    expect(e.error.value).toBe('La période ne peut dépasser 12 mois')
    expect(dl).not.toHaveBeenCalled()
  })
})

