import { useApi } from '@/composables/useApi'
import type { SupervisionSnapshot } from '@/features/supervision/types/index'

export const supervisionService = {
  snapshot(): Promise<SupervisionSnapshot> {
    // `retry: 0` : un échec est une information à montrer tout de suite, la lecture suivante suit.
    return useApi()<SupervisionSnapshot>('/admin/supervision', { timeout: 10_000, retry: 0 })
  },
}
