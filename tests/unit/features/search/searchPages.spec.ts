import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { matchPages, SEARCH_PAGES } from '@/features/search/lib/searchPages'
import { maskPhone, normalizeSearch } from '@/features/search/lib/normalize'
import type { AdminPermission } from '@/stores/auth'
import { ALL_NAV_ENTRIES } from '@/components/layout/navConfig'

const all = () => true
const only = (...perms: AdminPermission[]) => (p: AdminPermission) => perms.includes(p)

describe('matchPages', () => {
  it('saisie vide : les premières pages permises', () => {
    expect(matchPages('', all)).toHaveLength(6)
    expect(matchPages('', only('USER_VIEW')).map(p => p.key)).toEqual(['users'])
  })

  it('ignore les accents et la casse, préfère le début du libellé', () => {
    expect(matchPages('verif', all)[0].key).toBe('kyc')
    expect(matchPages('REMBOURSEMENT', all)[0].key).toBe('wallet-refunds')
    expect(matchPages('litiges', all).map(p => p.key)).toEqual(expect.arrayContaining(['chargebacks', 'disputes']))
  })

  it('trouve par mot-clé ou rubrique, et respecte les permissions', () => {
    expect(matchPages('kyc', all).map(p => p.key)).toContain('kyc')
    expect(matchPages('transactions', all).length).toBeGreaterThan(1)
    expect(matchPages('kyc', only('USER_VIEW'))).toEqual([])
    expect(matchPages('zzzz', all)).toEqual([])
  })

  it('trouve l’Assistant IA, seulement avec ASSISTANT_MANAGE', () => {
    expect(matchPages('assistant', all).map(p => p.key)).toContain('assistant')
    expect(matchPages('groq', all).map(p => p.key)).toContain('assistant')
    expect(matchPages('assistant', only('USER_VIEW')).map(p => p.key)).not.toContain('assistant')
    expect(matchPages('assistant', only('ASSISTANT_MANAGE')).map(p => p.key)).toEqual(['assistant'])
  })

  it('trouve GP Pro et ses titulaires à revoir, seulement avec GP_PRO_REVIEW', () => {
    expect(matchPages('gp pro', all).map(p => p.key)).toEqual(expect.arrayContaining(['gp-pro', 'gp-pro-review']))
    expect(matchPages('gp', only('USER_VIEW')).map(p => p.key)).not.toContain('gp-pro')
  })

  it('trouve les affiches à vérifier, seulement avec GP_PRO_REVIEW', () => {
    expect(matchPages('affiche', all).map(p => p.key)).toContain('vitrine-posters')
    expect(matchPages('vitrine', all).map(p => p.key)).toContain('vitrine-posters')
    expect(matchPages('affiche', only('USER_VIEW')).map(p => p.key)).not.toContain('vitrine-posters')
  })

  it('trouve la déclaration DAC7, seulement avec DAC7_REPORT', () => {
    expect(matchPages('dac7', all).map(p => p.key)).toContain('dac7')
    expect(matchPages('impots', all).map(p => p.key)).toContain('dac7')
    expect(matchPages('dac7', only('USER_VIEW')).map(p => p.key)).not.toContain('dac7')
    expect(matchPages('dac7', only('DAC7_REPORT')).map(p => p.key)).toEqual(['dac7'])
  })

  it('trouve les récompenses et leurs onglets, seulement avec REWARD_MANAGE', () => {
    expect(matchPages('parrainage', all).map(p => p.key)).toEqual(expect.arrayContaining(['rewards', 'rewards-referral']))
    expect(matchPages('roue', all).map(p => p.key)).toEqual(expect.arrayContaining(['rewards-wheel', 'rewards-wheel-gold']))
    expect(matchPages('objectifs', all).map(p => p.key)).toContain('rewards-objectives')
    expect(matchPages('lasser', all).map(p => p.key)).toContain('rewards-display')
    expect(matchPages('roue', only('USER_VIEW')).map(p => p.key)).not.toContain('rewards-wheel')
    expect(matchPages('budget', all).map(p => p.key)).toContain('rewards-budget')
    expect(matchPages('recompenses', only('USER_VIEW')).map(p => p.key)).not.toContain('rewards')
    expect(matchPages('recompenses', only('REWARD_MANAGE')).map(p => p.key)).toContain('rewards')
  })

  it('chaque entrée du menu latéral a sa page de recherche, avec la même permission', () => {
    // Le menu se construit depuis `navConfig` : c'est la source unique, la recherche ⌘K doit la couvrir.
    expect(ALL_NAV_ENTRIES.length).toBeGreaterThan(15)
    for (const e of ALL_NAV_ENTRIES) {
      const found = SEARCH_PAGES.some((p) => {
        const path = typeof p.to === 'string' ? p.to : (p.to as { path?: string }).path
        return path === e.to && p.permission === e.permission
      })
      expect(found, `${e.to} (${e.permission}) absent de la recherche ⌘K`).toBe(true)
    }
  })

  it('le menu ne garde aucune entrée écrite à la main hors de navConfig', () => {
    const sidebar = readFileSync(resolve(process.cwd(), 'app/components/layout/AppSidebar.vue'), 'utf8')
    expect(sidebar).not.toMatch(/<NavItem v-if="can\('/)
  })

  it('chaque page a une route et une permission', () => {
    for (const p of SEARCH_PAGES) {
      expect(p.to).toBeTruthy()
      expect(p.permission).toBeTruthy()
    }
  })
})

describe('Transactions : Versements échoués', () => {
  it('entrée « Versements échoués » vers mobile money, vue Échecs, avec PAYMENT_VIEW', () => {
    const p = SEARCH_PAGES.find(x => x.key === 'mobile-money-failed')!
    expect(p.label).toBe('Versements échoués')
    expect(p.parent).toBe('Transactions')
    expect(p.permission).toBe('PAYMENT_VIEW')
    expect(p.to).toEqual({ path: '/transactions', query: { tab: 'mobile-money', view: 'failed' } })
    expect(matchPages('versements echoues', all)[0].key).toBe('mobile-money-failed')
    expect(matchPages('versements', only('USER_VIEW')).map(x => x.key)).not.toContain('mobile-money-failed')
  })
})

describe('normalize', () => {
  it('normalizeSearch retire accents et espaces', () => {
    expect(normalizeSearch('  Vérifications ')).toBe('verifications')
  })
  it('maskPhone garde les 4 derniers chiffres', () => {
    expect(maskPhone('+33 6 12 34 56 78')).toBe('•• •• 5678')
    expect(maskPhone('12')).toBeNull()
    expect(maskPhone(null)).toBeNull()
  })
})
