import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import BudgetStats from '@/features/rewards/components/BudgetStats.vue'
import { draftFromSettings } from '@/features/rewards/lib/settingsForm'
import { SETTINGS, STATS } from './fixtures'

const flat = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ')

function mountStats(props: Record<string, unknown> = {}) {
  return mount(BudgetStats, {
    props: {
      draft: draftFromSettings(SETTINGS), errors: {}, stats: STATS, statsError: null, statsUnavailable: false, ...props,
    },
  })
}

describe('BudgetStats', () => {
  it('cartes du mois : budget consommé, frais offerts, solde offert, codes, filleuls', () => {
    const w = mountStats()
    expect(flat(w.find('[data-test="rewards-stat-spent"]').text())).toContain('13,00 €')
    expect(flat(w.find('[data-test="rewards-stat-spent"]').text())).toContain('sur 200,00 € ce mois-ci')
    expect(flat(w.find('[data-test="rewards-stat-fees"]').text())).toContain('8,00 €')
    expect(flat(w.find('[data-test="rewards-stat-wallet"]').text())).toContain('5,00 €')
    expect(w.find('[data-test="rewards-stat-codes"]').text()).toContain('4')
    expect(w.find('[data-test="rewards-stat-codes"]').text()).toContain('1 utilisé')
    expect(w.find('[data-test="rewards-stat-referees"]').text()).toContain('2')
    expect(w.find('[data-test="rewards-stat-referees"]').text()).toContain('sur 6 inscrits')
  })

  it('affiche le mois renvoyé par le serveur, en français', () => {
    expect(mountStats().find('[data-test="rewards-stats-month"]').text()).toBe('Suivi de janvier 2027')
    const dec = mountStats({ stats: { ...STATS, month: '2026-12' } })
    expect(dec.find('[data-test="rewards-stats-month"]').text()).toBe('Suivi de décembre 2026')
  })

  it('budgetEur absent du JSON : « aucun budget fixé »', () => {
    const { budgetEur: _omit, ...noBudget } = STATS
    const w = mountStats({ stats: noBudget })
    expect(w.find('[data-test="rewards-stat-spent"]').text()).toContain('Aucun budget fixé')
  })

  it('pluriels : plusieurs codes utilisés', () => {
    const w = mountStats({ stats: { ...STATS, codesUsed: 3 } })
    expect(w.find('[data-test="rewards-stat-codes"]').text()).toContain('3 utilisés')
  })

  it('barre de progression : part du budget consommée, plafonnée à 100 %', () => {
    expect(mountStats().find('[data-test="rewards-budget-bar"]').attributes('aria-valuenow')).toBe('7')
    const over = mountStats({ stats: { ...STATS, spentEur: 260 } })
    expect(over.find('[data-test="rewards-budget-bar"]').attributes('aria-valuenow')).toBe('100')
    expect(mountStats({ stats: { ...STATS, budgetEur: undefined } }).find('[data-test="rewards-budget-bar"]').exists()).toBe(false)
  })

  it('suivi en échec : le message, les réglages du budget restent là', () => {
    const w = mountStats({ stats: null, statsError: 'Calcul impossible' })
    expect(w.find('[data-test="rewards-stats-error"]').text()).toBe('Calcul impossible')
    expect(w.find('[data-test="rewards-budget-eur"]').exists()).toBe(true)
  })

  it('suivi absent du serveur : « Pas encore disponible sur ce serveur »', () => {
    const w = mountStats({ stats: null, statsUnavailable: true })
    expect(w.find('[data-test="rewards-stats-unavailable"]').text()).toBe('Pas encore disponible sur ce serveur')
  })

  it('champs du budget : valeurs, saisie remontée, erreur sous le champ', async () => {
    const w = mountStats({ errors: { budgetAlertPercent: 'Seuil d’alerte : un nombre entier de 1 à 100.' } })
    expect((w.find('[data-test="rewards-budget-eur"]').element as HTMLInputElement).value).toBe('200')
    expect((w.find('[data-test="rewards-budget-alert"]').element as HTMLInputElement).value).toBe('80')
    await w.find('[data-test="rewards-budget-eur"]').setValue('300')
    expect(w.emitted('change')![0]).toEqual(['monthlyBudgetEur', '300'])
    expect(w.find('[data-test="rewards-error-budgetAlertPercent"]').text()).toContain('de 1 à 100')
  })

  it('dit que le budget alerte sans jamais bloquer les récompenses', () => {
    expect(mountStats().text()).toContain('alerte l’équipe mais ne bloque jamais une récompense de parrainage')
  })
})

describe('BudgetStats : pendant l’enregistrement', () => {
  it('champs du budget désactivés', () => {
    const w = mountStats({ disabled: true })
    expect(w.find('[data-test="rewards-budget-eur"]').attributes('disabled')).toBeDefined()
    expect(w.find('[data-test="rewards-budget-alert"]').attributes('disabled')).toBeDefined()
  })
})
