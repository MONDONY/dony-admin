<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import TabBar, { type TabItem } from '@/components/ui/TabBar.vue'
import BudgetStats from '@/features/rewards/components/BudgetStats.vue'
import ReferralSettingsForm from '@/features/rewards/components/ReferralSettingsForm.vue'
import { useFeeGrid } from '@/features/rewards/composables/useFeeGrid'
import { useRewards } from '@/features/rewards/composables/useRewards'
import { refereeDiscountErasesFee } from '@/features/rewards/lib/settingsForm'
import { REWARDS_UNAVAILABLE, REWARD_FIELD_TABS } from '@/features/rewards/types/index'
import type { RewardField } from '@/features/rewards/types/index'

definePageMeta({
  middleware: 'admin-only',
  permission: 'REWARD_MANAGE',
  pageTitle: 'Récompenses',
  pageSubtitle: 'Réglages du parrainage, budget mensuel et suivi',
})

type Tab = 'parrainage' | 'budget'
const TABS: TabItem<Tab>[] = [
  { id: 'parrainage', label: 'Parrainage' },
  { id: 'budget', label: 'Budget et suivi' },
]
const route = useRoute()
const router = useRouter()
const tabFrom = (q: unknown): Tab => (TABS.some(t => t.id === q) ? q as Tab : 'parrainage')
const tab = ref<Tab>(tabFrom(route.query?.tab))

// Navigation vers la même page avec un autre ?tab= (recherche ⌘K) : la page n'est pas remontée.
watch(() => route.query?.tab, (q) => { tab.value = tabFrom(q) })

/** L'onglet vit dans l'URL (?tab=budget) : liens profonds et recherche ⌘K. */
function setTab(next: Tab) {
  tab.value = next
  const query: Record<string, string> = {}
  for (const [k, v] of Object.entries(route.query ?? {})) {
    if (k !== 'tab' && typeof v === 'string') query[k] = v
  }
  if (next !== 'parrainage') query.tab = next
  router.replace({ query })
}

const rewards = useRewards()
const feeGrid = useFeeGrid()
onMounted(() => {
  void rewards.load()
  void feeGrid.load()
})

/** Erreurs de saisie locales, puis celles que le serveur a posées sur un champ. */
const fieldErrors = computed<Partial<Record<RewardField, string>>>(() => ({
  ...rewards.errors.value, ...rewards.serverFieldErrors.value,
}))
/**
 * Bandeau seulement quand le champ refusé par le serveur est dans l'AUTRE onglet : sur le bon
 * onglet, l'erreur est déjà sous le champ.
 */
const serverError = computed(() => {
  const [field, message] = Object.entries(rewards.serverFieldErrors.value)[0] ?? []
  const fieldTab = REWARD_FIELD_TABS[field as RewardField]
  if (!field || !message || fieldTab === tab.value) return null
  return `${message} (onglet ${TABS.find(t => t.id === fieldTab)?.label})`
})

const fakeRefereeWarning = computed(() => refereeDiscountErasesFee(rewards.draft.value, feeGrid.grid.value))

function onChange(field: RewardField, value: string) {
  rewards.draft.value[field] = value
}
</script>

<template>
  <div>
    <p
      v-if="rewards.unavailable.value" data-test="rewards-unavailable"
      class="rounded-card border border-border bg-surface-elevated px-4 py-6 text-center text-sm text-text-muted"
    >{{ REWARDS_UNAVAILABLE }}</p>

    <template v-else>
      <div class="mb-4 flex flex-wrap items-end gap-3">
        <div class="min-w-0 flex-1">
          <TabBar
            :model-value="tab" :tabs="TABS" variant="underline" aria-label="Sections des récompenses"
            test-prefix="rewards-tab" @update:model-value="setTab"
          />
        </div>
        <button
          v-if="rewards.loaded.value" type="button" data-test="rewards-save"
          :disabled="!rewards.canSave.value"
          class="rounded-btn bg-primary px-5 py-2 text-sm font-medium text-white disabled:opacity-40"
          @click="rewards.save()"
        >{{ rewards.saving.value ? 'Enregistrement…' : 'Enregistrer' }}</button>
      </div>

      <p
        v-if="rewards.message.value" data-test="rewards-message" role="status"
        class="mb-3 rounded-btn border border-success/40 bg-success/10 px-3 py-2 text-sm text-success"
      >{{ rewards.message.value }}</p>
      <p
        v-if="rewards.error.value" data-test="rewards-error" role="alert"
        class="mb-3 rounded-btn border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
      >{{ rewards.error.value }}</p>
      <button
        v-if="rewards.error.value && !rewards.loaded.value && !rewards.isLoading.value" type="button" data-test="rewards-retry"
        class="mb-3 rounded-btn border border-border px-4 py-2 text-sm hover:bg-surface-elevated"
        @click="rewards.load()"
      >Réessayer</button>
      <p
        v-if="serverError" data-test="rewards-field-error-banner" role="alert"
        class="mb-3 rounded-btn border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
      >{{ serverError }}</p>

      <p v-if="!rewards.loaded.value && rewards.isLoading.value" class="text-sm text-text-muted">Chargement…</p>
      <template v-else-if="rewards.loaded.value">
        <ReferralSettingsForm
          v-if="tab === 'parrainage'"
          :draft="rewards.draft.value" :errors="fieldErrors" :grid="feeGrid.grid.value" :grid-label="feeGrid.label.value"
          :fake-referee-warning="fakeRefereeWarning" :disabled="rewards.saving.value"
          @change="onChange" @set-mode="rewards.setMode"
        />
        <BudgetStats
          v-else
          :draft="rewards.draft.value" :errors="fieldErrors" :stats="rewards.stats.value"
          :stats-error="rewards.statsError.value" :stats-unavailable="rewards.statsUnavailable.value" :disabled="rewards.saving.value"
          @change="onChange"
        />
      </template>
    </template>
  </div>
</template>
