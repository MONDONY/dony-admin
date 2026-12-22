import { computed, ref, watch } from 'vue'
import { rewardsService } from '@/features/rewards/services/rewardsService'
import { REWARDS_UNAVAILABLE } from '@/features/rewards/types/index'
import type { RewardField, RewardSettings, RewardStats } from '@/features/rewards/types/index'
import {
  draftFromSettings, draftToInput, isDraftDirty, refereeDiscountErasesFee, validateDraft,
  type RewardDraft,
} from '@/features/rewards/lib/settingsForm'
import { extractProblemMessage } from '@/lib/problemDetail'
import { isEndpointMissing } from '@/lib/endpointMissing'

const FIELDS: readonly RewardField[] = [
  'walletAmount', 'discountPercent', 'welcomePercent', 'codeValidityMonths',
  'maxRewardedReferees', 'monthlyBudgetEur', 'budgetAlertPercent',
]

/**
 * État de la page Récompenses : réglages enregistrés, brouillon du formulaire, suivi du mois.
 * `unavailable` : back sans les routes (règle des PR jumelles), mention discrète au lieu d'une erreur.
 */
export function useRewards() {
  const saved = ref<RewardSettings | null>(null)
  const draft = ref<RewardDraft>(draftFromSettings({
    walletAmount: 0, discountPercent: 0, welcomePercent: 0, codeValidityMonths: 0,
    maxRewardedReferees: 0, feeDiscountEnabled: true, budgetAlertPercent: 0,
  }))
  const stats = ref<RewardStats | null>(null)

  const loaded = ref(false)
  const isLoading = ref(false)
  const saving = ref(false)
  const unavailable = ref(false)
  const error = ref<string | null>(null)
  const message = ref<string | null>(null)
  const statsError = ref<string | null>(null)
  const statsUnavailable = ref(false)
  const serverFieldErrors = ref<Partial<Record<RewardField, string>>>({})

  const errors = computed(() => validateDraft(draft.value))
  const dirty = computed(() => saved.value !== null && isDraftDirty(draft.value, saved.value))
  const canSave = computed(() =>
    loaded.value && dirty.value && !saving.value && Object.keys(errors.value).length === 0)
  const fakeRefereeWarning = computed(() => refereeDiscountErasesFee(draft.value))

  // Toucher au formulaire efface l'erreur que le serveur avait posée sur un champ.
  watch(draft, () => { serverFieldErrors.value = {} }, { deep: true })

  async function loadStats() {
    statsError.value = null
    statsUnavailable.value = false
    try {
      stats.value = await rewardsService.stats()
    } catch (e) {
      stats.value = null
      if (isEndpointMissing(e)) statsUnavailable.value = true
      else statsError.value = extractProblemMessage(e, 'Impossible de charger le suivi du budget')
    }
  }

  async function load() {
    isLoading.value = true
    error.value = null
    try {
      const [settings] = await Promise.all([rewardsService.getSettings(), loadStats()])
      saved.value = settings
      draft.value = draftFromSettings(settings)
      unavailable.value = false
      loaded.value = true
    } catch (e) {
      if (isEndpointMissing(e)) unavailable.value = true
      else error.value = extractProblemMessage(e, 'Impossible de charger les réglages des récompenses')
    } finally {
      isLoading.value = false
    }
  }

  /** Changement du sens des remises, déjà confirmé par l'écran ; rien n'est envoyé avant « Enregistrer ». */
  function setMode(feeDiscountEnabled: boolean) {
    draft.value.feeDiscountEnabled = feeDiscountEnabled
  }

  async function save(): Promise<boolean> {
    if (!canSave.value) return false
    saving.value = true
    error.value = null
    message.value = null
    try {
      const res = await rewardsService.updateSettings(draftToInput(draft.value))
      saved.value = res
      draft.value = draftFromSettings(res)
      message.value = 'Réglages enregistrés.'
      await loadStats()
      return true
    } catch (e) {
      const data = (e as { data?: { field?: unknown } } | undefined)?.data
      const field = typeof data?.field === 'string' ? data.field as RewardField : null
      if (isEndpointMissing(e)) {
        error.value = REWARDS_UNAVAILABLE
      } else if (field && FIELDS.includes(field)) {
        serverFieldErrors.value = { [field]: extractProblemMessage(e, 'Valeur refusée') }
      } else {
        error.value = extractProblemMessage(e, 'Enregistrement impossible')
      }
      return false
    } finally {
      saving.value = false
    }
  }

  return {
    saved, draft, stats, loaded, isLoading, saving, unavailable, error, message, statsError, statsUnavailable,
    serverFieldErrors, errors, dirty, canSave, fakeRefereeWarning, unavailableMessage: REWARDS_UNAVAILABLE,
    load, save, setMode,
  }
}
