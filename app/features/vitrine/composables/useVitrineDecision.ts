import { ref } from 'vue'
import { extractProblemMessage } from '@/lib/problemDetail'
import { isEndpointMissing } from '@/lib/endpointMissing'
import { VITRINE_ALREADY_HANDLED, isAlreadyHandled } from '@/features/vitrine/types/index'

interface Options {
  /** 409 : l'affiche a déjà été traitée, l'appelant relit la liste. */
  onStale?: () => void
}

/**
 * Exécute une décision sur une affiche (valider, refuser). Rend true au succès.
 * `unavailable` : ancien back sans la route, les boutons disparaissent.
 */
export function useVitrineDecision(options: Options = {}) {
  const busy = ref(false)
  const error = ref<string | null>(null)
  const unavailable = ref(false)

  function clearError() { error.value = null }

  async function run(call: () => Promise<unknown>, fallback = 'La décision n’a pas pu être enregistrée'): Promise<boolean> {
    clearError()
    busy.value = true
    try {
      await call()
      return true
    } catch (e) {
      if (isEndpointMissing(e)) {
        unavailable.value = true
        return false
      }
      if (isAlreadyHandled(e)) {
        error.value = VITRINE_ALREADY_HANDLED
        options.onStale?.()
        return false
      }
      error.value = extractProblemMessage(e, fallback)
      return false
    } finally {
      busy.value = false
    }
  }

  return { busy, error, unavailable, clearError, run }
}
