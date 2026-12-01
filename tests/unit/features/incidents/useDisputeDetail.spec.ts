import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/features/incidents/services/incidentsService', () => {
  const getDisputeMock = vi.fn()
  const resolveDisputeMock = vi.fn()
  const payGuaranteeFundMock = vi.fn()
  return { incidentsService: { getDispute: getDisputeMock, resolveDispute: resolveDisputeMock, payGuaranteeFund: payGuaranteeFundMock,
    getSplitOptions: vi.fn(), resolveDisputeWithSplit: vi.fn(), retrySplit: vi.fn(), decideParcel: vi.fn() } }
}, { spy: false })

const problem = (status: number, data: Record<string, unknown>) => Object.assign(new Error(`[POST] "x": ${status}`), { statusCode: status, data })

import { useDisputeDetail } from '@/features/incidents/composables/useDisputeDetail'
import { incidentsService } from '@/features/incidents/services/incidentsService'

describe('useDisputeDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('open loads dispute', async () => {
    vi.mocked(incidentsService.getDispute).mockResolvedValueOnce({ id: 'd1', status: 'OPEN' })
    const d = useDisputeDetail(); await d.open('d1')
    expect(d.dispute.value?.id).toBe('d1')
  })

  it('resolve calls service + refreshes', async () => {
    vi.mocked(incidentsService.getDispute).mockResolvedValueOnce({ id: 'd1', status: 'OPEN' })
    vi.mocked(incidentsService.resolveDispute).mockResolvedValueOnce({ id: 'd1', status: 'RESOLVED', resolution: 'DISMISSED' })
    const d = useDisputeDetail(); await d.open('d1'); await d.resolve('DISMISSED', 'rien')
    expect(vi.mocked(incidentsService.resolveDispute)).toHaveBeenCalledWith('d1', 'DISMISSED', 'rien')
    expect(d.dispute.value?.status).toBe('RESOLVED')
  })

  it('payGuarantee calls service + refreshes', async () => {
    vi.mocked(incidentsService.getDispute).mockResolvedValueOnce({ id: 'd1', status: 'OPEN' })
    vi.mocked(incidentsService.payGuaranteeFund).mockResolvedValueOnce({ id: 'd1', status: 'RESOLVED', resolution: 'GUARANTEE_PAID' })
    const d = useDisputeDetail(); await d.open('d1'); await d.payGuarantee(15000, 'u1', 'perdu', 'XOF')
    expect(vi.mocked(incidentsService.payGuaranteeFund)).toHaveBeenCalledWith('d1', 15000, 'u1', 'perdu', 'XOF')
    expect(d.dispute.value?.resolution).toBe('GUARANTEE_PAID')
  })

  it('captures action errors (e.g. 422)', async () => {
    vi.mocked(incidentsService.getDispute).mockResolvedValueOnce({ id: 'd1', status: 'OPEN' })
    vi.mocked(incidentsService.payGuaranteeFund).mockRejectedValueOnce(new Error('montant trop élevé'))
    const d = useDisputeDetail(); await d.open('d1'); await d.payGuarantee(99999, 'u1', 'x')
    expect(d.error.value).toBe('montant trop élevé')
  })

  it('affiche le detail du ProblemDetail plutôt que le message technique', async () => {
    vi.mocked(incidentsService.getDispute).mockResolvedValueOnce({ id: 'd1', status: 'OPEN' })
    vi.mocked(incidentsService.payGuaranteeFund).mockRejectedValueOnce(Object.assign(new Error('500 Internal Server Error'), { data: { detail: 'Détail lisible du back' } }))
    const d = useDisputeDetail(); await d.open('d1'); await d.payGuarantee(99999, 'u1', 'x')
    expect(d.error.value).toBe('Détail lisible du back')
  })

  it('open charge les options de partage d un litige ouvert, pas d un litige résolu', async () => {
    vi.mocked(incidentsService.getDispute).mockResolvedValueOnce({ id: 'd1', status: 'OPEN' })
    vi.mocked(incidentsService.getSplitOptions).mockResolvedValueOnce({ splittable: true, netAvailable: 100 })
    const d = useDisputeDetail(); await d.open('d1')
    expect(d.splitOptions.value?.netAvailable).toBe(100)
    vi.mocked(incidentsService.getDispute).mockResolvedValueOnce({ id: 'd2', status: 'RESOLVED' })
    await d.open('d2')
    expect(d.splitOptions.value).toBeNull()
    expect(vi.mocked(incidentsService.getSplitOptions)).toHaveBeenCalledTimes(1)
  })

  it('options indisponibles (back antérieur) : formulaire masqué sans erreur', async () => {
    vi.mocked(incidentsService.getDispute).mockResolvedValueOnce({ id: 'd1', status: 'OPEN' })
    vi.mocked(incidentsService.getSplitOptions).mockRejectedValueOnce(new Error('404'))
    const d = useDisputeDetail(); await d.open('d1')
    expect(d.splitOptions.value).toBeNull()
    expect(d.error.value).toBeNull()
  })

  it('resolveWithSplit et retrySplit relaient au service', async () => {
    vi.mocked(incidentsService.getDispute).mockResolvedValueOnce({ id: 'd1', status: 'OPEN' })
    vi.mocked(incidentsService.resolveDisputeWithSplit).mockResolvedValueOnce({ id: 'd1', status: 'RESOLVED', split: { status: 'SENDER_REFUNDED' } })
    vi.mocked(incidentsService.retrySplit).mockResolvedValueOnce({ id: 'd1', status: 'RESOLVED', split: { status: 'COMPLETED' } })
    const d = useDisputeDetail(); await d.open('d1')
    await d.resolveWithSplit(30, 70, 'motif')
    expect(vi.mocked(incidentsService.resolveDisputeWithSplit)).toHaveBeenCalledWith('d1', 30, 70, 'motif')
    await d.retrySplit()
    expect(d.dispute.value?.split?.status).toBe('COMPLETED')
    d.close()
    expect(d.dispute.value).toBeNull()
  })

  describe('decideParcel', () => {
    const opened = async () => {
      vi.mocked(incidentsService.getDispute).mockResolvedValueOnce({ id: 'd1', status: 'OPEN', type: 'HANDOVER_UNCONFIRMED' })
      const d = useDisputeDetail(); await d.open('d1')
      return d
    }

    it('succès : appelle le service, remplace le litige, renvoie vrai', async () => {
      const d = await opened()
      vi.mocked(incidentsService.decideParcel).mockResolvedValueOnce({ id: 'd1', status: 'RESOLVED', resolution: 'PARCEL_HANDED_OVER' })
      expect(await d.decideParcel('HANDED_OVER', 'ras')).toBe(true)
      expect(vi.mocked(incidentsService.decideParcel)).toHaveBeenCalledWith('d1', 'HANDED_OVER', 'ras')
      expect(d.dispute.value?.resolution).toBe('PARCEL_HANDED_OVER')
      expect(d.deciding.value).toBe(false)
      expect(d.error.value).toBeNull()
    })

    it('deciding pendant l’appel ; un second appel simultané est ignoré', async () => {
      const d = await opened()
      let release!: (_v: unknown) => void
      vi.mocked(incidentsService.decideParcel).mockReturnValueOnce(new Promise((r) => { release = r }))
      const first = d.decideParcel('DELIVERED', 'vu')
      expect(d.deciding.value).toBe(true)
      expect(await d.decideParcel('DELIVERED', 'vu')).toBe(false)
      release({ id: 'd1', status: 'RESOLVED', resolution: 'PARCEL_DELIVERED' })
      expect(await first).toBe(true)
      expect(vi.mocked(incidentsService.decideParcel)).toHaveBeenCalledTimes(1)
      expect(d.deciding.value).toBe(false)
    })

    it('sans litige ouvert : rien n’est envoyé', async () => {
      const d = useDisputeDetail()
      expect(await d.decideParcel('DELIVERED', 'vu')).toBe(false)
      expect(vi.mocked(incidentsService.decideParcel)).not.toHaveBeenCalled()
    })

    it('403 : message de droits de la décision tentée, litige inchangé', async () => {
      const d = await opened()
      vi.mocked(incidentsService.decideParcel).mockRejectedValueOnce(problem(403, { code: 'parcel-decision-permission-required' }))
      expect(await d.decideParcel('NOT_HANDED_OVER', 'jamais remis')).toBe(false)
      expect(d.error.value).toContain('ADMIN_MANAGE et PAYMENT_REFUND')
      expect(d.dispute.value?.status).toBe('OPEN')
      expect(vi.mocked(incidentsService.getDispute)).toHaveBeenCalledTimes(1)
    })

    it('409 : le litige est relu et le message reste', async () => {
      const d = await opened()
      vi.mocked(incidentsService.decideParcel).mockRejectedValueOnce(problem(409, { code: 'dispute-not-open' }))
      vi.mocked(incidentsService.getDispute).mockResolvedValueOnce({ id: 'd1', status: 'RESOLVED', resolution: 'PARCEL_DELIVERED' })
      expect(await d.decideParcel('HANDED_OVER', 'ras')).toBe(false)
      expect(vi.mocked(incidentsService.getDispute)).toHaveBeenCalledTimes(2)
      expect(d.dispute.value?.status).toBe('RESOLVED')
      expect(d.error.value).toContain('Ce litige a déjà été tranché')
    })

    it('409 puis relecture en échec : l’erreur d’origine reste affichée', async () => {
      const d = await opened()
      vi.mocked(incidentsService.decideParcel).mockRejectedValueOnce(problem(409, { code: 'dispute-not-open' }))
      vi.mocked(incidentsService.getDispute).mockRejectedValueOnce(new Error('Réseau coupé'))
      expect(await d.decideParcel('HANDED_OVER', 'ras')).toBe(false)
      expect(d.error.value).toContain('Ce litige a déjà été tranché')
    })

    it('422 incompatible : le détail du back, sans relecture', async () => {
      const d = await opened()
      vi.mocked(incidentsService.decideParcel).mockRejectedValueOnce(problem(422, { code: 'parcel-decision-incompatible', detail: 'Statut du colis incompatible.' }))
      expect(await d.decideParcel('DELIVERED', 'vu')).toBe(false)
      expect(d.error.value).toBe('Statut du colis incompatible.')
      expect(vi.mocked(incidentsService.getDispute)).toHaveBeenCalledTimes(1)
    })

    it('open et close effacent l’erreur', async () => {
      const d = await opened()
      vi.mocked(incidentsService.decideParcel).mockRejectedValueOnce(problem(422, { code: 'trip-not-departed' }))
      await d.decideParcel('DELIVERED', 'vu')
      expect(d.error.value).not.toBeNull()
      d.close()
      expect(d.error.value).toBeNull()
      vi.mocked(incidentsService.decideParcel).mockRejectedValueOnce(problem(422, { code: 'trip-not-departed' }))
      vi.mocked(incidentsService.getDispute).mockResolvedValue({ id: 'd1', status: 'OPEN' })
      await d.open('d1')
      await d.decideParcel('DELIVERED', 'vu')
      expect(d.error.value).not.toBeNull()
      await d.open('d1')
      expect(d.error.value).toBeNull()
    })
  })
})
