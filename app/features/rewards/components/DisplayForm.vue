<script setup lang="ts">
import WheelInput from '@/features/rewards/components/WheelInput.vue'
import WheelSwitch from '@/features/rewards/components/WheelSwitch.vue'
import { CONTENT_LABELS, FREQUENCY_LABELS, MOMENT_META } from '@/features/rewards/lib/wheelLabels'
import type { DisplayDraft, WheelErrors } from '@/features/rewards/lib/wheelForm'
import type { DisplayContent, DisplayFrequency } from '@/features/rewards/types/wheel'

/**
 * Onglet « Affichage » : les moments où la roue s'ouvre, avec contenu, délai et fréquence, puis les
 * garde-fous contre la lassitude. Le contenu « Roue en or » n'existe que pour « Colis livré ».
 */
defineProps<{ errors: WheelErrors; disabled?: boolean }>()
const draft = defineModel<DisplayDraft>('draft', { required: true })

const contents = Object.entries(CONTENT_LABELS) as [DisplayContent, string][]
const frequencies = Object.entries(FREQUENCY_LABELS) as [DisplayFrequency, string][]
const meta = (moment: string) => (MOMENT_META as Record<string, { label: string; condition: string }>)[moment] ?? { label: moment, condition: '' }
</script>

<template>
  <div class="flex flex-col gap-4">
    <section class="rounded-card border border-border bg-surface p-5">
      <h2 class="font-display text-base font-semibold">Moments où la roue s’affiche</h2>
      <p class="mb-3 text-sm text-text-muted">Le modal s’ouvre après le délai choisi, si la personne est toujours sur l’écran.</p>
      <div class="overflow-x-auto">
        <table class="w-full min-w-[44rem] text-sm">
          <thead class="text-left text-xs font-medium text-text-muted">
            <tr>
              <th class="py-2 pr-3">Moment</th><th class="py-2 pr-3">Condition</th><th class="py-2 pr-3">Contenu</th>
              <th class="py-2 pr-3 text-right">Délai</th><th class="py-2 pr-3">Fréquence</th><th class="py-2">Actif</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(m, i) in draft.moments" :key="m.moment" class="border-t border-border align-top" data-test="display-row">
              <td class="py-3 pr-3">{{ meta(m.moment).label }}</td>
              <td class="py-3 pr-3">{{ meta(m.moment).condition }}</td>
              <td class="py-3 pr-3">
                <select
                  v-model="m.content" :data-test="`display-content-${m.moment}`" :aria-label="`Contenu : ${meta(m.moment).label}`"
                  :disabled="disabled" class="rounded-btn border border-border bg-bg p-2 text-sm"
                >
                  <option
                    v-for="[value, label] in contents" :key="value" :value="value"
                    :disabled="value === 'GOLD' && m.moment !== 'DELIVERY_CONFIRMED' && m.content !== 'GOLD'"
                  >{{ label }}</option>
                </select>
                <p v-if="errors[`moments[${i}].content`]" role="alert" class="mt-1 max-w-48 text-xs text-danger">{{ errors[`moments[${i}].content`] }}</p>
              </td>
              <td class="py-3 pr-3 text-right">
                <WheelInput
                  v-model="m.delaySeconds" compact :test-id="`display-delay-${m.moment}`" :aria-label="`Délai : ${meta(m.moment).label}`"
                  unit="s" :disabled="disabled" :error="errors[`moments[${i}].delaySeconds`]"
                />
              </td>
              <td class="py-3 pr-3">
                <select
                  v-model="m.frequency" :data-test="`display-frequency-${m.moment}`" :aria-label="`Fréquence : ${meta(m.moment).label}`"
                  :disabled="disabled" class="rounded-btn border border-border bg-bg p-2 text-sm"
                >
                  <option v-for="[value, label] in frequencies" :key="value" :value="value">{{ label }}</option>
                </select>
              </td>
              <td class="py-3">
                <WheelSwitch v-model="m.active" :test-id="`display-active-${m.moment}`" :label="`Actif : ${meta(m.moment).label}`" :disabled="disabled" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <div class="grid gap-4 lg:grid-cols-2">
      <section class="rounded-card border border-border bg-surface p-5">
        <h2 class="font-display text-base font-semibold">Pour ne pas lasser</h2>
        <div class="mt-3 flex flex-col gap-4">
          <WheelInput v-model="draft.maxPerDay" test-id="display-max-per-day" label="Affichages maximum par personne et par jour" :error="errors.maxPerDay" :disabled="disabled" />
          <WheelInput v-model="draft.laterBeforePause" test-id="display-later" label="« Plus tard » de suite avant une pause" :error="errors.laterBeforePause" :disabled="disabled" />
          <WheelInput v-model="draft.pauseDays" test-id="display-pause" label="Durée de la pause" unit="jours" :error="errors.pauseDays" :disabled="disabled" />
        </div>
      </section>
      <section class="rounded-card border border-border bg-surface p-5">
        <h2 class="font-display text-base font-semibold">Jamais affiché</h2>
        <p class="mt-2 text-sm text-text-muted">
          Pendant un paiement, un formulaire, un appel, un scan de colis ou un litige. Jamais par-dessus une autre fenêtre :
          confirmation de remise, avis à donner et annonces passent avant. Jamais à la toute première ouverture de l’app.
        </p>
      </section>
    </div>
  </div>
</template>
