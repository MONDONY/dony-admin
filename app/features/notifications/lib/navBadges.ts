import { badgeLabel } from '@/features/notifications/lib/format'
import type { CounterKey, NotificationCounts } from '@/features/notifications/types/index'
import type { FinanceCounts } from '@/features/transactions/types'

export type BadgeTone = 'neutral' | 'danger'
export interface NavBadge { count: number; label: string; tone: BadgeTone }

/**
 * Entrée du menu → compteurs qui l'alimentent. `danger` : l'attente coûte (alerte ouverte,
 * versement bloqué), le reste est une file de travail ordinaire.
 */
const NAV_COUNTERS: { to: string; keys: CounterKey[]; dangerKeys: CounterKey[] }[] = [
  { to: '/signalements', keys: ['reports'], dangerKeys: [] },
  { to: '/support', keys: ['support'], dangerKeys: [] },
  { to: '/incidents', keys: ['incidents'], dangerKeys: [] },
  { to: '/kyc', keys: ['kyc'], dangerKeys: [] },
  { to: '/gp-pro', keys: ['gpPro', 'gpProReview'], dangerKeys: [] },
  { to: '/transactions', keys: ['heldPayouts', 'walletRefunds'], dangerKeys: ['heldPayouts'] },
  { to: '/users/rgpd', keys: ['gdpr'], dangerKeys: [] },
  { to: '/alertes', keys: ['alerts'], dangerKeys: ['alerts'] },
]

/**
 * Pastille de Transactions : somme des quatre pastilles de section (mêmes nombres que la page).
 * `null` si un des quatre manque ou n'est pas un nombre (réponse incomplète) : jamais de `NaN`.
 */
function financeTotal(f: FinanceCounts): number | null {
  const parts = [f.payments, f.mobileMoney, f.soldes, f.chargebacks] as unknown[]
  return parts.every(n => typeof n === 'number' && Number.isFinite(n)) ? (parts as number[]).reduce((a, b) => a + b, 0) : null
}

/**
 * Badge par route ; absent quand le total est nul ou que les clés manquent (pas de permission).
 * `finance` (`GET /admin/finance/counts`) : quand il répond, la pastille de `/transactions` est la
 * somme de ses quatre sections ; `null` (ancien back, pas encore chargé) ou réponse incomplète =
 * clés actuelles. `vitrine` : affiches de vitrine en attente (`/admin/vitrine/posters`, que les
 * compteurs du back ne portent pas) ; `null` = pas de nombre, pas de pastille.
 */
export function navBadges(counts: NotificationCounts, finance: FinanceCounts | null = null, vitrine: number | null = null): Record<string, NavBadge> {
  const out: Record<string, NavBadge> = {}
  for (const { to, keys, dangerKeys } of NAV_COUNTERS) {
    const fromFinance = to === '/transactions' && finance ? financeTotal(finance) : null
    const count = fromFinance ?? keys.reduce((sum, k) => sum + (counts[k] ?? 0), 0)
    if (count <= 0) continue
    const tone: BadgeTone = dangerKeys.some((k) => (counts[k] ?? 0) > 0) ? 'danger' : 'neutral'
    out[to] = { count, label: badgeLabel(count), tone }
  }
  if (vitrine !== null && vitrine > 0) out['/affiches'] = { count: vitrine, label: badgeLabel(vitrine), tone: 'neutral' }
  return out
}
