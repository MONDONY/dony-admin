import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import UserKpiGrid from '@/features/user-profile/components/UserKpiGrid.vue'
import type { UserOverviewKpis } from '@/features/user-profile/types/index'

const NULLS: UserOverviewKpis = {
  parcelsInProgress: null, activeTrips: null, heldByCurrency: null, openDisputes: null, totalDisputes: null,
  reportsReceived: null, reportsSent: null, reportsPending: null, averageRating: null, ratingCount: null,
}
const cards = (w: ReturnType<typeof mount>) => w.findAll('[data-test^="kpi-"]').map(c => c.attributes('data-test'))

describe('UserKpiGrid', () => {
  it('tout null : aucune carte', () => {
    expect(cards(mount(UserKpiGrid, { props: { kpis: NULLS } }))).toEqual([])
  })
  it('zéro est affiché (distinct de null)', () => {
    const w = mount(UserKpiGrid, { props: { kpis: { ...NULLS, parcelsInProgress: 0 } } })
    expect(cards(w)).toEqual(['kpi-parcels'])
    expect(w.get('[data-test="kpi-parcels"]').text()).toContain('0')
  })
  it('deux devises : deux lignes, jamais de somme', () => {
    const w = mount(UserKpiGrid, { props: { kpis: { ...NULLS, heldByCurrency: [
      { currency: 'EUR', amountCents: 12000 }, { currency: 'XOF', amountCents: 5000000 },
    ] } } })
    const lines = w.findAll('[data-test="kpi-held-line"]')
    expect(lines).toHaveLength(2)
    expect(lines[0]!.text()).toContain('120')
  })
  it('argent retenu vide : carte avec « Aucun »', () => {
    const w = mount(UserKpiGrid, { props: { kpis: { ...NULLS, heldByCurrency: [] } } })
    expect(w.get('[data-test="kpi-held"]').text()).toContain('Aucun')
  })
  it('litiges, signalements et note', () => {
    const w = mount(UserKpiGrid, { props: { kpis: { ...NULLS, activeTrips: 2, openDisputes: 1, totalDisputes: 3, reportsReceived: 4, reportsPending: 1, averageRating: 4.6, ratingCount: 12 } } })
    expect(cards(w)).toEqual(['kpi-trips', 'kpi-disputes', 'kpi-reports', 'kpi-rating'])
    expect(w.get('[data-test="kpi-rating"]').text()).toContain('4,6 / 5')
    expect(w.get('[data-test="kpi-rating"]').text()).toContain('12')
    expect(w.get('[data-test="kpi-disputes"]').text()).toContain('3')
    expect(w.get('[data-test="kpi-reports"]').text()).toContain('1 en attente')
  })
  it('note sans effectif et signalements sans file', () => {
    const w = mount(UserKpiGrid, { props: { kpis: { ...NULLS, averageRating: 5, reportsReceived: 1 } } })
    expect(w.get('[data-test="kpi-rating"]').text()).toContain('5,0 / 5')
    expect(w.get('[data-test="kpi-reports"]').text()).not.toContain('en attente')
  })

  it('clés absentes (JSON NON_NULL, compte neuf) : aucun plantage, seules les cartes présentes s’affichent', () => {
    const w = mount(UserKpiGrid, { props: { kpis: { parcelsInProgress: 1, openDisputes: 0 } as unknown as UserOverviewKpis } })
    expect(cards(w)).toEqual(['kpi-parcels', 'kpi-disputes'])
    expect(w.find('[data-test="kpi-rating"]').exists()).toBe(false)
  })
})

describe('UserKpiGrid : solde du portefeuille', () => {
  it('une ligne par devise non nulle, jamais de somme', () => {
    const w = mount(UserKpiGrid, { props: { kpis: { ...NULLS, walletBalances: [
      { currency: 'CAD', amountCents: 0 }, { currency: 'EUR', amountCents: 10000 }, { currency: 'XOF', amountCents: 6860300 },
    ] } } })
    const lines = w.findAll('[data-test="kpi-balance-line"]').map(l => l.text().replace(/\s/g, ' '))
    expect(lines).toEqual(['100,00 EUR', '68 603,00 XOF'])
  })
  it('tout à zéro : un seul zéro ; aucun compte : dit en toutes lettres ; absent : aucune carte', () => {
    const zero = mount(UserKpiGrid, { props: { kpis: { ...NULLS, walletBalances: [{ currency: 'EUR', amountCents: 0 }, { currency: 'XOF', amountCents: 0 }] } } })
    expect(zero.findAll('[data-test="kpi-balance-line"]').map(l => l.text())).toEqual(['0,00 EUR'])
    const none = mount(UserKpiGrid, { props: { kpis: { ...NULLS, walletBalances: [] } } })
    expect(none.get('[data-test="kpi-balance"]').text()).toContain('Aucun compte')
    expect(mount(UserKpiGrid, { props: { kpis: NULLS } }).find('[data-test="kpi-balance"]').exists()).toBe(false)
  })
})
