import { computed, onMounted, watch, type ComputedRef } from 'vue'
import { defineStore } from 'pinia'
import { vitrineService } from '@/features/vitrine/services/vitrineService'
import { isEndpointMissing } from '@/lib/endpointMissing'

/**
 * Nombre d'affiches en attente, partagé entre la pastille du menu et l'écran : après une décision,
 * l'écran relit sa file et la pastille suit aussitôt, sans attendre le minuteur des compteurs.
 * `null` : pas encore lu, ou ancien back sans la route.
 */
export const useVitrinePendingStore = defineStore('vitrinePending', {
  state: () => ({ pending: null as number | null }),
  actions: {
    setPending(n: number | null) { this.pending = n },
  },
})

/**
 * Pastille « Affiches à vérifier » : lue au montage puis à chaque rafraîchissement des compteurs
 * du menu (`trigger`, même minuteur que la cloche), seulement si `enabled` (GP_PRO_REVIEW).
 * Les compteurs du back n'ont pas de clé pour la vitrine : on lit le total de la file (une ligne).
 */
export function useNavVitrineCount(trigger: () => unknown, enabled: () => boolean): ComputedRef<number | null> {
  const store = useVitrinePendingStore()
  let seq = 0
  async function refresh() {
    if (!enabled()) return
    const mine = ++seq
    try {
      const res = await vitrineService.listPending(0, 1)
      if (mine === seq) store.setPending(res.totalElements ?? res.content?.length ?? 0)
    } catch (e) {
      // Autre échec : la pastille garde son dernier nombre plutôt que de clignoter.
      if (mine === seq && isEndpointMissing(e)) store.setPending(null)
    }
  }
  onMounted(refresh)
  watch(trigger, refresh)
  return computed(() => (enabled() ? store.pending : null))
}
