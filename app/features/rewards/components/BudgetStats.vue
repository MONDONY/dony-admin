<script setup lang="ts">
import { computed } from 'vue'
import RewardField from '@/features/rewards/components/RewardField.vue'
import { formatAmount } from '@/features/commission-grid/utils/grid'
import { formatMonthFr } from '@/features/rewards/lib/formatMonth'
import { REWARDS_UNAVAILABLE } from '@/features/rewards/types/index'
import type { RewardDraft } from '@/features/rewards/lib/settingsForm'
import type { RewardField as Field, RewardStats } from '@/features/rewards/types/index'

/**
 * Onglet « Budget et suivi » : chiffres du mois et réglages du budget mensuel. Le budget alerte,
 * il ne bloque jamais une récompense. Le brouillon appartient à la page (`change` remonte la saisie).
 */
const props = defineProps<{
  draft: RewardDraft
  errors: Partial<Record<Field, string>>
  stats: RewardStats | null
  statsError: string | null
  statsUnavailable: boolean
  /** Enregistrement en cours : les champs sont gelés. */
  disabled?: boolean
}>()
const emit = defineEmits<{ change: [field: Field, value: string] }>()

const eur = (n: number | null | undefined) => formatAmount(n, 'EUR')
const used = (n: number) => `${n} ${n > 1 ? 'utilisés' : 'utilisé'}`

/** Part du budget consommée, entière et plafonnée : la barre ne déborde pas, le chiffre dit le reste. */
const progress = computed(() => {
  const s = props.stats
  if (!s?.budgetEur || s.budgetEur <= 0) return null
  return Math.min(100, Math.round((s.spentEur / s.budgetEur) * 100))
})
</script>

<template>
  <div class="flex flex-col gap-4">
    <p
      v-if="statsUnavailable" data-test="rewards-stats-unavailable"
      class="rounded-card border border-border bg-surface-elevated px-4 py-3 text-sm text-text-muted"
    >{{ REWARDS_UNAVAILABLE }}</p>
    <p
      v-else-if="statsError" data-test="rewards-stats-error" role="alert"
      class="rounded-btn border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
    >{{ statsError }}</p>

    <p v-if="stats" data-test="rewards-stats-month" class="text-sm font-medium text-text-muted">
      Suivi de {{ formatMonthFr(stats.month) }}
    </p>
    <div v-if="stats" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <div data-test="rewards-stat-spent" class="rounded-card border border-border bg-surface p-4">
        <p class="text-sm text-text-muted">Budget consommé</p>
        <p class="font-display text-2xl font-semibold tabular-nums">{{ eur(stats.spentEur) }}</p>
        <p class="text-xs text-text-muted">
          {{ stats.budgetEur ? `sur ${eur(stats.budgetEur)} ce mois-ci` : 'Aucun budget fixé' }}
        </p>
        <div
          v-if="progress !== null" data-test="rewards-budget-bar" role="progressbar" aria-label="Part du budget consommée"
          aria-valuemin="0" aria-valuemax="100" :aria-valuenow="progress"
          class="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-elevated"
        >
          <div class="h-full bg-primary" :style="{ width: `${progress}%` }" />
        </div>
      </div>
      <div data-test="rewards-stat-fees" class="rounded-card border border-border bg-surface p-4">
        <p class="text-sm text-text-muted">Frais offerts</p>
        <p class="font-display text-2xl font-semibold tabular-nums">{{ eur(stats.waivedFeesEur) }}</p>
        <p class="text-xs text-text-muted">réductions sur les frais Yadony</p>
      </div>
      <div data-test="rewards-stat-wallet" class="rounded-card border border-border bg-surface p-4">
        <p class="text-sm text-text-muted">Solde offert</p>
        <p class="font-display text-2xl font-semibold tabular-nums">{{ eur(stats.walletGrantedEur) }}</p>
        <p class="text-xs text-text-muted">versé aux parrains</p>
      </div>
      <div data-test="rewards-stat-codes" class="rounded-card border border-border bg-surface p-4">
        <p class="text-sm text-text-muted">Codes gagnés</p>
        <p class="font-display text-2xl font-semibold tabular-nums">{{ stats.codesIssued }}</p>
        <p class="text-xs text-text-muted">{{ used(stats.codesUsed) }}</p>
      </div>
      <div data-test="rewards-stat-referees" class="rounded-card border border-border bg-surface p-4">
        <p class="text-sm text-text-muted">Filleuls livrés</p>
        <p class="font-display text-2xl font-semibold tabular-nums">{{ stats.refereesDelivered }}</p>
        <p class="text-xs text-text-muted">sur {{ stats.refereesSignedUp }} inscrits</p>
      </div>
    </div>

    <section class="rounded-card border border-border bg-surface p-5">
      <h2 class="font-display text-base font-semibold">Budget mensuel</h2>
      <p class="mb-3 text-sm text-text-muted">Frais auxquels Yadony renonce, plus le solde offert.</p>
      <div class="grid gap-4 sm:grid-cols-2">
        <RewardField
          field="monthlyBudgetEur" test-id="rewards-budget-eur" label="Budget maximum" unit="€"
          hint="Laissez vide pour ne pas fixer de budget."
          :model-value="draft.monthlyBudgetEur" :error="errors.monthlyBudgetEur" :disabled="disabled"
          @update:model-value="emit('change', 'monthlyBudgetEur', $event)"
        />
        <RewardField
          field="budgetAlertPercent" test-id="rewards-budget-alert" label="M’alerter à" unit="%"
          :model-value="draft.budgetAlertPercent" :error="errors.budgetAlertPercent" :disabled="disabled"
          @update:model-value="emit('change', 'budgetAlertPercent', $event)"
        />
      </div>
      <p class="mt-3 text-sm text-text-muted">
        Le budget alerte l’équipe mais ne bloque jamais une récompense de parrainage. Une récompense déjà gagnée reste toujours valable.
      </p>
    </section>
  </div>
</template>
