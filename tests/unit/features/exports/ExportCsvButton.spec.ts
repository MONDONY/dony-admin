import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { seedAuth } from '~/tests/helpers/auth'

const svc = vi.hoisted(() => ({ fetchBlob: vi.fn() }))
vi.mock('@/features/exports/services/exportService', () => ({ exportService: svc }))
const download = vi.hoisted(() => vi.fn())
vi.mock('@/lib/downloadBlob', () => ({ downloadBlob: download }))

import ExportCsvButton from '@/features/exports/components/ExportCsvButton.vue'

const mountIt = async (type: 'announcements' | 'package-requests') => {
  const w = mount(ExportCsvButton, { props: { type } })
  await flushPromises()
  return w
}

describe('ExportCsvButton', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    svc.fetchBlob.mockResolvedValue(new Blob(['id\n']))
  })

  it.each(['announcements', 'package-requests'] as const)('télécharge l’export %s en un clic', async (type) => {
    seedAuth('ADMIN')
    const w = await mountIt(type)
    await w.get(`[data-test="export-csv-${type}"]`).trigger('click')
    await flushPromises()
    expect(svc.fetchBlob).toHaveBeenCalledWith({ type, from: null, to: null })
    expect(download).toHaveBeenCalledTimes(1)
    expect(download.mock.calls[0][1]).toBe(`export-${type}.csv`)
  })

  it('est absent sans le droit EXPORT_RUN', async () => {
    seedAuth('ADMIN', { EXPORT_RUN: false })
    const w = await mountIt('announcements')
    expect(w.find('[data-test="export-csv-announcements"]').exists()).toBe(false)
  })

  it('désactive le bouton pendant la génération', async () => {
    seedAuth('ADMIN')
    let release!: () => void
    svc.fetchBlob.mockReturnValue(new Promise<Blob>((r) => { release = () => r(new Blob(['x'])) }))
    const w = await mountIt('announcements')
    await w.get('[data-test="export-csv-announcements"]').trigger('click')
    const btn = w.get('[data-test="export-csv-announcements"]')
    expect(btn.attributes('disabled')).toBeDefined()
    expect(btn.text()).toBe('Export…')
    release()
    await flushPromises()
    expect(w.get('[data-test="export-csv-announcements"]').attributes('disabled')).toBeUndefined()
  })

  it('affiche l’erreur et ne télécharge rien quand l’export échoue', async () => {
    seedAuth('ADMIN')
    svc.fetchBlob.mockRejectedValue(new Error('export boom'))
    const w = await mountIt('package-requests')
    await w.get('[data-test="export-csv-package-requests"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-test="export-csv-error-package-requests"]').text()).toBe('export boom')
    expect(download).not.toHaveBeenCalled()
  })
})
