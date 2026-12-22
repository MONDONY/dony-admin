<script setup lang="ts">
import { ref } from 'vue'
import ConfirmActionDialog from '@/components/ui/ConfirmActionDialog.vue'
import DiscountExample from '@/features/rewards/components/DiscountExample.vue'
import RewardField from '@/features/rewards/components/RewardField.vue'
import { parseDecimalInput } from '@/features/commission-grid/utils/grid'
import { isPercentInBounds } from '@/features/rewards/lib/settingsForm'
import type { FeeGrid } from '@/features/rewards/lib/feeSimulator'
import type { RewardDraft } from '@/features/rewards/lib/settingsForm'
import type { RewardField as Field } from '@/features/rewards/types/index'

/**
 * Onglet « Parrainage » : sens des remises, réduction du parrain et du filleul avec un exemple
 * chiffré, solde offert, durée des codes, plafond de filleuls. Le brouillon appartient à la page :
 * ce composant ne le modifie pas, il remonte `change` (champ, saisie) et `set-mode` (sens confirmé).
 */
const props = defineProps<{
  draft: RewardDraft
  errors: Partial<Record<Field, string>>
  /** Grille des exemples ; `null` : rien de lisible, mention « exemple indisponible ». */
  grid: FeeGrid | null
  gridLabel?: string
  fakeRefereeWarning: boolean
  /** Enregistrement en cours : tous les champs sont gelés. */
  disabled?: boolean
}>()
const emit = defineEmits<{ change: [field: Field, value: string]; 'set-mode': [feeDiscountEnabled: boolean] }>()

const PUBLISH_FIRST = 'Publiez d’abord la nouvelle version de l’app : les anciennes versions affichent l’équivalent sur le prix.'
const KEEP_TERMS = 'Les récompenses et les codes déjà émis gardent leurs conditions.'

const pending = ref<boolean | null>(null)
/** Remonter les cases les remet dans l'état du brouillon quand la confirmation est refusée. */
const radioKey = ref(0)

function askMode(feeDiscountEnabled: boolean) {
  if (feeDiscountEnabled === props.draft.feeDiscountEnabled) return
  pending.value = feeDiscountEnabled
}
function confirmMode() {
  if (pending.value !== null) emit('set-mode', pending.value)
  pending.value = null
}
function cancelMode() {
  pending.value = null
  radioKey.value++
}

const mode = (d: RewardDraft) => (d.feeDiscountEnabled ? 'fee' : 'price')
const percent = (raw: string) => parseDecimalInput(raw) ?? Number.NaN
/** L'exemple n'est montré que pour un pourcentage que le back accepterait. */
const showExample = (raw: string) => props.grid !== null && isPercentInBounds(raw, props.draft.feeDiscountEnabled)
</script>

<template>
  <div class="grid gap-4 lg:grid-cols-2">
    <section class="rounded-card border border-border bg-surface p-5 lg:col-span-2">
      <h2 class="font-display text-base font-semibold">Type de réduction</h2>
      <div :key="radioKey" class="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <label class="flex items-center gap-2">
          <input
            type="radio" name="rewards-mode" data-test="rewards-mode-fee" :checked="draft.feeDiscountEnabled" :disabled="disabled"
            @change="askMode(true)"
          >
          Sur les frais Yadony
        </label>
        <label class="flex items-center gap-2">
          <input
            type="radio" name="rewards-mode" data-test="rewards-mode-price" :checked="!draft.feeDiscountEnabled" :disabled="disabled"
            @change="askMode(false)"
          >
          Sur le prix de l’envoi (ancien)
        </label>
      </div>
      <p v-if="draft.feeDiscountEnabled" data-test="rewards-mode-note" class="mt-2 text-xs text-text-muted">{{ PUBLISH_FIRST }}</p>
      <p v-else class="mt-2 text-xs text-text-muted">Remise limitée à 20 % du prix de l’envoi.</p>
    </section>

    <section class="rounded-card border border-border bg-surface p-5">
      <h2 class="font-display text-base font-semibold">Parrain</h2>
      <p class="mb-3 text-sm text-text-muted">Récompense débloquée quand le premier colis du filleul est livré.</p>
      <div class="flex flex-col gap-4">
        <div>
          <RewardField
            field="discountPercent" test-id="rewards-discount-percent" label="Réduction du parrain" unit="%"
            :model-value="draft.discountPercent" :error="errors.discountPercent" :disabled="disabled"
            @update:model-value="emit('change', 'discountPercent', $event)"
          />
          <div v-if="grid && showExample(draft.discountPercent)" data-test="rewards-example-discount">
            <DiscountExample :grid="grid" :percent="percent(draft.discountPercent)" :mode="mode(draft)" />
          </div>
        </div>
        <RewardField
          field="walletAmount" test-id="rewards-wallet-amount" label="Solde offert" unit="€"
          hint="Le solde offert ne paie que les frais des colis payés en espèces."
          :model-value="draft.walletAmount" :error="errors.walletAmount" :disabled="disabled"
          @update:model-value="emit('change', 'walletAmount', $event)"
        />
      </div>
    </section>

    <section class="rounded-card border border-border bg-surface p-5">
      <h2 class="font-display text-base font-semibold">Filleul</h2>
      <p class="mb-3 text-sm text-text-muted">Code de bienvenue pour son premier colis.</p>
      <RewardField
        field="welcomePercent" test-id="rewards-welcome-percent" label="Réduction du filleul" unit="%"
        :model-value="draft.welcomePercent" :error="errors.welcomePercent" :disabled="disabled"
        @update:model-value="emit('change', 'welcomePercent', $event)"
      />
      <div v-if="grid && showExample(draft.welcomePercent)" data-test="rewards-example-welcome">
        <DiscountExample :grid="grid" :percent="percent(draft.welcomePercent)" :mode="mode(draft)" />
      </div>
      <p v-if="!grid" data-test="rewards-example-missing" class="mt-2 text-xs text-text-muted">
        Exemple indisponible : aucune grille de commission lisible.
      </p>
      <p v-else-if="gridLabel" class="mt-2 text-xs text-text-muted">
        Exemple calculé sur le prix du voyageur, d’après la {{ gridLabel }}.
      </p>
      <p
        v-if="fakeRefereeWarning" data-test="rewards-fake-warning" role="status"
        class="mt-3 rounded-btn border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-warning"
      >
        Avec ces réglages, le premier colis d’un filleul factice ne coûterait aucun frais, et le parrain gagnerait
        quand même le solde offert. Vérifiez que c’est voulu : baisser la remise du filleul ou le solde offert
        referme cette porte.
      </p>
    </section>

    <section class="rounded-card border border-border bg-surface p-5 lg:col-span-2">
      <h2 class="font-display text-base font-semibold">Codes</h2>
      <div class="mt-3 grid gap-4 sm:grid-cols-2">
        <RewardField
          field="codeValidityMonths" test-id="rewards-code-validity" label="Validité des codes" unit="mois"
          :model-value="draft.codeValidityMonths" :error="errors.codeValidityMonths" :disabled="disabled"
          @update:model-value="emit('change', 'codeValidityMonths', $event)"
        />
        <RewardField
          field="maxRewardedReferees" test-id="rewards-max-referees" label="Filleuls récompensés au maximum"
          hint="Par parrain."
          :model-value="draft.maxRewardedReferees" :error="errors.maxRewardedReferees" :disabled="disabled"
          @update:model-value="emit('change', 'maxRewardedReferees', $event)"
        />
      </div>
    </section>

    <p class="text-sm text-text-muted lg:col-span-2">{{ KEEP_TERMS }} Seules les nouvelles récompenses suivent ces réglages.</p>

    <ConfirmActionDialog
      :open="pending !== null"
      :title="pending ? 'Passer à une remise sur les frais ?' : 'Revenir à une remise sur le prix ?'"
      :message="pending
        ? `Les nouvelles récompenses porteront sur les frais Yadony. ${PUBLISH_FIRST} ${KEEP_TERMS}`
        : `Les nouvelles récompenses porteront sur le prix de l’envoi, 20 % au plus. ${KEEP_TERMS}`"
      confirm-label="Changer le type" confirm-tone="primary"
      @confirm="confirmMode" @cancel="cancelMode"
    />
  </div>
</template>
