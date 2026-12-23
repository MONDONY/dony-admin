<script setup lang="ts">
import { ref } from 'vue'
import ConfirmActionDialog from '@/components/ui/ConfirmActionDialog.vue'
import PrizesTable from '@/features/rewards/components/PrizesTable.vue'
import WheelInput from '@/features/rewards/components/WheelInput.vue'
import WheelSwitch from '@/features/rewards/components/WheelSwitch.vue'
import type { CooldownUnit, WheelDraft, WheelErrors } from '@/features/rewards/lib/wheelForm'
import type { WheelKind } from '@/features/rewards/types/wheel'

/**
 * Onglets Roue normale et Roue en or : rythme du jeu, état (activation, arrêt immédiat) et lots.
 * `savedActive` : ce que le serveur a ENREGISTRÉ. L'arrêt immédiat n'a de sens que s'il est vrai ;
 * il part tout de suite, sans « Enregistrer » et sans emporter les saisies en cours.
 */
const props = defineProps<{ kind: WheelKind; errors: WheelErrors; savedActive: boolean; disabled?: boolean }>()
const draft = defineModel<WheelDraft>('draft', { required: true })
const emit = defineEmits<{ stop: [] }>()

const name = props.kind === 'gold' ? 'Roue en or' : 'Roue normale'
const confirmStop = ref(false)
function stop() {
  confirmStop.value = false
  emit('stop')
}
</script>

<template>
  <div class="grid gap-4 lg:grid-cols-3">
    <section class="rounded-card border border-border bg-surface p-5">
      <h2 class="font-display text-base font-semibold">Rythme du jeu</h2>
      <p class="mb-3 text-sm text-text-muted">Chances, attente et expiration valent pour les prochaines séries. Le plafond et l’âge s’appliquent dès le tour suivant.</p>
      <div class="flex flex-col gap-4">
        <WheelInput v-model="draft.chances" test-id="wheel-chances" label="Chances par série" :error="errors.chances" :disabled="disabled" />
        <WheelInput
          v-if="kind === 'normal'" v-model="draft.cooldownValue" test-id="wheel-cooldown" label="Attente avant une nouvelle série"
          :error="errors.cooldownMinutes" :disabled="disabled"
        >
          <select
            v-model="draft.cooldownUnit" data-test="wheel-cooldown-unit" aria-label="Unité de l’attente" :disabled="disabled"
            class="rounded-btn border border-border bg-bg p-2 text-sm font-normal"
          >
            <option v-for="u in (['h', 'min'] as CooldownUnit[])" :key="u" :value="u">{{ u === 'h' ? 'heures' : 'minutes' }}</option>
          </select>
        </WheelInput>
        <WheelInput v-model="draft.monthlyWinCap" test-id="wheel-monthly-cap" label="Gains maximum par personne et par mois" :error="errors.monthlyWinCap" :disabled="disabled" />
        <WheelInput
          v-if="kind === 'gold'" v-model="draft.monthlyWalletWinCap" test-id="wheel-wallet-cap" label="Dont gains en solde"
          :error="errors.monthlyWalletWinCap" :disabled="disabled"
        />
        <WheelInput v-model="draft.minAge" test-id="wheel-min-age" label="Âge minimum" unit="ans" :error="errors.minAge" :disabled="disabled" />
        <WheelInput
          v-model="draft.chancesExpiryDays" test-id="wheel-expiry" label="Expiration d’une chance gagnée" unit="jours"
          hint="Une chance gagnée reste jouable jusque-là, sauf si le colis qui l’a donnée est annulé ou remboursé." :error="errors.chancesExpiryDays" :disabled="disabled"
        />
      </div>
    </section>

    <slot />

    <section class="rounded-card border border-border bg-surface p-5">
      <h2 class="font-display text-base font-semibold">État</h2>
      <div class="mt-3 flex items-center justify-between gap-3">
        <p class="text-sm font-medium">{{ name }} active</p>
        <WheelSwitch v-model="draft.active" test-id="wheel-active" :label="`${name} active`" :disabled="disabled" />
      </div>
      <p class="mt-3 text-sm text-text-muted">
        Âge minimum : {{ draft.minAge || '…' }} ans. Les probabilités enregistrées ici sont affichées telles quelles dans les règles de l’app.
      </p>
      <p v-if="!savedActive" class="mt-3 text-sm text-text-muted" data-test="wheel-off-note">
        La roue est éteinte : rien n’est visible dans l’app. L’activation part avec « Enregistrer ».
      </p>
      <button
        v-else type="button" data-test="wheel-stop" :disabled="disabled"
        class="mt-4 rounded-btn border border-danger px-4 py-2 text-sm font-medium text-danger hover:bg-danger/10 disabled:opacity-50"
        @click="confirmStop = true"
      >Arrêter immédiatement</button>
    </section>

    <div class="lg:col-span-3">
      <PrizesTable v-model:draft="draft" :kind="kind" :errors="errors" :disabled="disabled" />
    </div>

    <ConfirmActionDialog
      :open="confirmStop"
      :title="`Arrêter la ${name.toLowerCase()} ?`"
      message="La roue disparaît de l’app pour tout le monde, tout de suite, sans attendre « Enregistrer ». Les chances déjà gagnées sont conservées jusqu’à leur expiration. Vos autres modifications en cours ne sont pas envoyées."
      confirm-label="Arrêter la roue"
      @confirm="stop" @cancel="confirmStop = false"
    />
  </div>
</template>
