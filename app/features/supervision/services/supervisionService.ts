import { useApi } from '@/composables/useApi'
import type { ExchangesPage, HistoryPage, HistoryQuery, SupervisionSnapshot, UsagePage } from '@/features/supervision/types/index'

export const supervisionService = {
  snapshot(): Promise<SupervisionSnapshot> {
    // `retry: 0` : un échec est une information à montrer tout de suite, la lecture suivante suit.
    return useApi()<SupervisionSnapshot>('/admin/supervision', { timeout: 10_000, retry: 0 })
  },
  /** Échanges nouveaux ou complétés depuis `after` (la `revision` de la page précédente). */
  exchanges(after: number, everything: boolean): Promise<ExchangesPage> {
    return useApi()<ExchangesPage>('/admin/supervision/exchanges', { query: { after, everything }, timeout: 10_000, retry: 0 })
  },
  /** Sollicitations de chaque service sur une période. */
  usage(from: Date, to: Date): Promise<UsagePage> {
    return useApi()<UsagePage>('/admin/supervision/usage', { query: { from: from.toISOString(), to: to.toISOString() }, timeout: 15_000, retry: 0 })
  },
  /** Échanges enregistrés d'une période, par pages. */
  history({ from, to, ...rest }: HistoryQuery): Promise<HistoryPage> {
    const filters = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== null && v !== undefined && v !== false))
    return useApi()<HistoryPage>('/admin/supervision/history', { query: { from: from.toISOString(), to: to.toISOString(), ...filters }, timeout: 15_000, retry: 0 })
  },
}
