import { computed, ref } from 'vue'
import { commissionGridService } from '@/features/commission-grid/services/commissionGridService'
import { settingsService } from '@/features/settings/services/settingsService'
import { toFeeGrid } from '@/features/rewards/lib/feeSimulator'
import type { CommissionGrid } from '@/features/commission-grid/types/index'

/**
 * Grille de frais de l'exemple chiffré : la grille de commission en vigueur (onglet Tarification),
 * sinon le taux unique `commission_rate`. Une lecture qui échoue laisse simplement l'exemple
 * indisponible : il ne doit jamais gêner l'enregistrement des réglages.
 */
export function useFeeGrid() {
  const current = ref<CommissionGrid | null>(null)
  const flatRate = ref<string | null>(null)

  async function load() {
    const [grids, settings] = await Promise.allSettled([commissionGridService.list(0, 1), settingsService.list()])
    current.value = grids.status === 'fulfilled' ? grids.value.current ?? null : null
    flatRate.value = settings.status === 'fulfilled'
      ? settings.value.find(s => s.key === 'commission_rate')?.value ?? null
      : null
  }

  const grid = computed(() => toFeeGrid(current.value, flatRate.value))
  const label = computed(() => current.value?.tiers?.length ? 'grille de commission en vigueur' : 'taux unique de commission')

  return { grid, label, load }
}
