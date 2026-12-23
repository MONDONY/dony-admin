import { useApi } from '@/composables/useApi'
import type { WheelSection, WheelSectionBodies, WheelStats, WheelsSettings } from '@/features/rewards/types/wheel'

/** Réglages et suivi des roues (REWARD_MANAGE). */
export const wheelsService = {
  get(): Promise<WheelsSettings> {
    return useApi()<WheelsSettings>('/admin/rewards/wheels')
  },
  /**
   * Remplace une section ; la réponse est la section enregistrée.
   * 422 `reward-settings-invalid` avec le chemin du champ fautif dans `field`.
   */
  update<S extends WheelSection>(section: S, body: WheelSectionBodies[S]): Promise<unknown> {
    return useApi()<unknown>(`/admin/rewards/wheels/${section}`, { method: 'PUT', body })
  },
  /** `month` = `2027-01` ; absent = mois en cours. */
  stats(month?: string): Promise<WheelStats> {
    return useApi()<WheelStats>('/admin/rewards/wheels/stats', { query: month ? { month } : {} })
  },
}
