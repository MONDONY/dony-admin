import { useApi } from '@/composables/useApi'
import type { RewardSettings, RewardSettingsInput, RewardStats } from '@/features/rewards/types/index'

/** Réglages et suivi des récompenses de parrainage (REWARD_MANAGE). */
export const rewardsService = {
  getSettings(): Promise<RewardSettings> {
    return useApi()<RewardSettings>('/admin/rewards/settings')
  },
  /** Remplace tous les réglages ; 422 `reward-settings-invalid` avec le champ fautif dans `field`. */
  updateSettings(body: RewardSettingsInput): Promise<RewardSettings> {
    return useApi()<RewardSettings>('/admin/rewards/settings', { method: 'PUT', body })
  },
  /** `month` = `2027-01` ; absent = mois en cours à Paris. */
  stats(month?: string): Promise<RewardStats> {
    return useApi()<RewardStats>('/admin/rewards/stats', { query: month ? { month } : {} })
  },
}
