import { useApi } from '@/composables/useApi'
import type { SpringPage } from '@/features/gp-pro/types/index'
import type { AdminVitrinePosterRow, VitrineRejectReason } from '@/features/vitrine/types/index'

/** Affiches de vitrine des GP Pro côté administration (GP_PRO_REVIEW), lot B. */
export const vitrineService = {
  listPending(page: number, size: number): Promise<SpringPage<AdminVitrinePosterRow>> {
    return useApi()<SpringPage<AdminVitrinePosterRow>>('/admin/vitrine/posters', {
      query: { status: 'PENDING', page, size },
    })
  },
  approve(id: string): Promise<void> {
    return useApi()<void>(`/admin/vitrine/posters/${encodeURIComponent(id)}/approve`, { method: 'POST' })
  },
  reject(id: string, reason: VitrineRejectReason): Promise<void> {
    return useApi()<void>(`/admin/vitrine/posters/${encodeURIComponent(id)}/reject`, { method: 'POST', body: { reason } })
  },
}
