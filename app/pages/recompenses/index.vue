<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import TabBar, { type TabItem } from '@/components/ui/TabBar.vue'
import BudgetStats from '@/features/rewards/components/BudgetStats.vue'
import CountriesCard from '@/features/rewards/components/CountriesCard.vue'
import DisplayForm from '@/features/rewards/components/DisplayForm.vue'
import ObjectivesForm from '@/features/rewards/components/ObjectivesForm.vue'
import ReferralSettingsForm from '@/features/rewards/components/ReferralSettingsForm.vue'
import WheelForm from '@/features/rewards/components/WheelForm.vue'
import WheelStats from '@/features/rewards/components/WheelStats.vue'
import { useFeeGrid } from '@/features/rewards/composables/useFeeGrid'
import { useRewards } from '@/features/rewards/composables/useRewards'
import { useWheels } from '@/features/rewards/composables/useWheels'
import { refereeDiscountErasesFee } from '@/features/rewards/lib/settingsForm'
import { REWARDS_UNAVAILABLE, REWARD_FIELD_TABS } from '@/features/rewards/types/index'
import type { RewardField } from '@/features/rewards/types/index'
import type { DraftSection } from '@/features/rewards/types/wheel'

definePageMeta({
  middleware: 'admin-only',
  permission: 'REWARD_MANAGE',
  pageTitle: 'Récompenses',
  pageSubtitle: 'Roue, objectifs et parrainage',
})

type Tab = 'roue' | 'roue-or' | 'objectifs' | 'affichage' | 'parrainage' | 'budget'
const TABS: TabItem<Tab>[] = [
  { id: 'roue', label: 'Roue normale' },
  { id: 'roue-or', label: 'Roue en or' },
  { id: 'objectifs', label: 'Objectifs' },
  { id: 'affichage', label: 'Affichage' },
  { id: 'parrainage', label: 'Parrainage' },
  { id: 'budget', label: 'Budget et suivi' },
]
/** Sections de la roue enregistrées par le bouton « Enregistrer » de chaque onglet. */
const WHEEL_TAB_SECTIONS: Partial<Record<Tab, readonly DraftSection[]>> = {
  roue: ['normal', 'countries'],
  'roue-or': ['gold'],
  objectifs: ['objectives', 'goldSources'],
  affichage: ['display'],
}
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
const wheels = useWheels()
onMounted(() => {
  void rewards.load()
  void feeGrid.load()
  void wheels.load()
})

/** Sections de l'onglet courant s'il est un onglet de la roue ; `null` sur Parrainage et Budget. */
const wheelSections = computed(() => WHEEL_TAB_SECTIONS[tab.value] ?? null)
/** Refus du serveur sur un champ qu'aucun formulaire n'affiche. */
const wheelOrphans = computed(() => (wheelSections.value ?? []).flatMap(s => wheels.orphanErrorsOf(s)))
const wheelsReady = computed(() => wheels.loaded.value && !wheels.unavailable.value)
const canSave = computed(() => (wheelSections.value ? wheels.canSave(wheelSections.value) : rewards.canSave.value))
const saving = computed(() => (wheelSections.value ? wheels.saving.value : rewards.saving.value))
const showSave = computed(() => (wheelSections.value ? wheelsReady.value : rewards.loaded.value))
function save() {
  if (wheelSections.value) void wheels.save(wheelSections.value)
  else void rewards.save()
}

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
          v-if="showSave" type="button" data-test="rewards-save"
          :disabled="!canSave"
          class="rounded-btn bg-primary px-5 py-2 text-sm font-medium text-white disabled:opacity-40"
          @click="save"
        >{{ saving ? 'Enregistrement…' : 'Enregistrer' }}</button>
      </div>

      <!-- Onglets de la roue : leur état est celui de `useWheels`, indépendant du parrainage. -->
      <template v-if="wheelSections">
        <p
          v-if="wheels.unavailable.value" data-test="wheels-unavailable"
          class="rounded-card border border-border bg-surface-elevated px-4 py-6 text-center text-sm text-text-muted"
        >{{ REWARDS_UNAVAILABLE }}</p>
        <template v-else>
          <p
            v-if="wheels.message.value" data-test="rewards-message" role="status"
            class="mb-3 rounded-btn border border-success/40 bg-success/10 px-3 py-2 text-sm text-success"
          >{{ wheels.message.value }}</p>
          <p
            v-if="wheels.error.value" data-test="rewards-error" role="alert"
            class="mb-3 rounded-btn border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
          >{{ wheels.error.value }}</p>
          <button
            v-if="wheels.error.value && !wheels.loaded.value && !wheels.isLoading.value" type="button" data-test="rewards-retry"
            class="mb-3 rounded-btn border border-border px-4 py-2 text-sm hover:bg-surface-elevated"
            @click="wheels.load()"
          >Réessayer</button>
          <p
            v-for="o in wheelOrphans" :key="o" data-test="rewards-field-error-banner" role="alert"
            class="mb-3 rounded-btn border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
          >{{ o }}</p>

          <p v-if="!wheels.loaded.value && wheels.isLoading.value" class="text-sm text-text-muted">Chargement…</p>
          <template v-else-if="wheels.loaded.value">
            <WheelForm
              v-if="tab === 'roue'" v-model:draft="wheels.drafts.value.normal" kind="normal"
              :errors="wheels.errorsOf('normal')" :saved-active="wheels.savedActive.value.normal" :disabled="wheels.saving.value"
              @stop="wheels.stop('normal')"
            >
              <CountriesCard v-model:countries="wheels.drafts.value.countries" :disabled="wheels.saving.value" />
            </WheelForm>
            <WheelForm
              v-else-if="tab === 'roue-or'" v-model:draft="wheels.drafts.value.gold" kind="gold"
              :errors="wheels.errorsOf('gold')" :saved-active="wheels.savedActive.value.gold" :disabled="wheels.saving.value"
              @stop="wheels.stop('gold')"
            />
            <ObjectivesForm
              v-else-if="tab === 'objectifs'" v-model:objectives="wheels.drafts.value.objectives"
              v-model:gold-sources="wheels.drafts.value.goldSources"
              :errors="wheels.errorsOf('objectives')" :gold-errors="wheels.errorsOf('goldSources')" :disabled="wheels.saving.value"
            />
            <DisplayForm
              v-else v-model:draft="wheels.drafts.value.display"
              :errors="wheels.errorsOf('display')" :disabled="wheels.saving.value"
            />
          </template>
        </template>
      </template>

      <template v-else>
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
          <div v-else class="flex flex-col gap-4">
            <BudgetStats
              :draft="rewards.draft.value" :errors="fieldErrors" :stats="rewards.stats.value"
              :stats-error="rewards.statsError.value" :stats-unavailable="rewards.statsUnavailable.value" :disabled="rewards.saving.value"
              @change="onChange"
            />
            <WheelStats :stats="wheels.stats.value" :error="wheels.statsError.value" />
          </div>
        </template>
      </template>
    </template>
  </div>
</template>
