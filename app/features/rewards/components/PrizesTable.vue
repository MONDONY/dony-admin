<script setup lang="ts">
import { computed } from 'vue'
import WheelInput from '@/features/rewards/components/WheelInput.vue'
import WheelSwitch from '@/features/rewards/components/WheelSwitch.vue'
import { AUDIENCE_LABELS } from '@/features/rewards/lib/wheelLabels'
import {
  bpToPercentText, formatWinPercent, goldSeriesCostEur, lostRows, newPrize, prizeLabel, seriesWinPercent,
  type WheelDraft, type WheelErrors,
} from '@/features/rewards/lib/wheelForm'
import { formatAmount } from '@/features/commission-grid/utils/grid'
import type { PrizeAudience, PrizeType, WheelKind } from '@/features/rewards/types/wheel'

/**
 * Lots et probabilités d'une roue. « Perdu » complète toujours le total à 100 %. Le résumé chiffre
 * une série AVANT l'enregistrement : chance d'au moins un gain = 1 − (perdu)^chances, avant les
 * plafonds du mois ; sur la roue en or, solde moyen offert par série.
 */
const props = defineProps<{ kind: WheelKind; errors: WheelErrors; disabled?: boolean }>()
const draft = defineModel<WheelDraft>('draft', { required: true })

const percentText = (bp: number) => `${bpToPercentText(bp).replace('.', ',')} %`
const audienceOptions = Object.entries(AUDIENCE_LABELS) as [PrizeAudience, string][]

function add() { draft.value.prizes.push(newPrize(props.kind)) }
function remove(i: number) { draft.value.prizes.splice(i, 1) }
function setType(i: number, type: PrizeType) {
  const p = draft.value.prizes[i]!
  p.type = type
  // Le solde est réservé aux voyageurs ; les codes n'ont pas de public imposé.
  if (type === 'WALLET') p.audience = 'TRAVELER'
  else if (p.validityDays === '') p.validityDays = props.kind === 'gold' ? '30' : '14'
}

const lost = computed(() => lostRows(draft.value.prizes))
const chances = computed(() => Number(draft.value.chances.trim().replace(',', '.')))
const wins = computed(() => lost.value.map(r => ({
  audience: r.audience, percent: seriesWinPercent(chances.value, r.bp),
})))
const goldCost = computed(() => (props.kind === 'gold' ? goldSeriesCostEur(chances.value, draft.value.prizes) : null))
</script>

<template>
  <section class="rounded-card border border-border bg-surface p-5">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="font-display text-base font-semibold">Lots et probabilités</h2>
        <p class="text-sm text-text-muted">« Perdu » complète toujours le total à 100 %.</p>
      </div>
      <button
        type="button" data-test="wheel-prize-add" :disabled="disabled"
        class="rounded-btn bg-primary/10 px-4 py-2 text-sm font-medium text-primary disabled:opacity-50"
        @click="add"
      >Ajouter un lot</button>
    </div>
    <p v-if="errors.prizes" data-test="wheel-error-prizes" role="alert" class="mt-3 rounded-btn border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">{{ errors.prizes }}</p>

    <div class="mt-3 overflow-x-auto">
      <table class="w-full min-w-[44rem] text-sm">
        <thead class="text-left text-xs font-medium text-text-muted">
          <tr>
            <th class="py-2 pr-3">Lot</th>
            <th class="py-2 pr-3">Type</th>
            <th v-if="kind === 'gold'" class="py-2 pr-3">Public</th>
            <th class="py-2 pr-3 text-right">Valeur</th>
            <th class="py-2 pr-3 text-right">Validité</th>
            <th class="py-2 pr-3 text-right">Probabilité</th>
            <th class="py-2 pr-3">Actif</th>
            <th class="py-2"><span class="sr-only">Retirer</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(p, i) in draft.prizes" :key="p.id ?? `new-${i}`" class="border-t border-border align-top" data-test="wheel-prize-row">
            <td class="py-3 pr-3" data-test="wheel-prize-label">{{ prizeLabel(p) }}</td>
            <td class="py-3 pr-3">
              <select
                v-if="kind === 'gold'" :value="p.type" :data-test="`wheel-prize-type-${i}`" :aria-label="`Type du lot ${i + 1}`"
                :disabled="disabled" class="rounded-btn border border-border bg-bg p-2 text-sm"
                @change="setType(i, ($event.target as HTMLSelectElement).value as PrizeType)"
              >
                <option value="FEE_CODE">Code promo</option>
                <option value="WALLET">Solde offert</option>
              </select>
              <span v-else>Code promo</span>
              <p v-if="errors[`prizes[${i}].type`]" role="alert" class="mt-1 text-xs text-danger">{{ errors[`prizes[${i}].type`] }}</p>
            </td>
            <td v-if="kind === 'gold'" class="py-3 pr-3">
              <select
                v-model="p.audience" :data-test="`wheel-prize-audience-${i}`" :aria-label="`Public du lot ${i + 1}`"
                :disabled="disabled || p.type === 'WALLET'" class="rounded-btn border border-border bg-bg p-2 text-sm"
              >
                <option v-for="[value, label] in audienceOptions" :key="value" :value="value">{{ label }}</option>
              </select>
              <p v-if="errors[`prizes[${i}].audience`]" role="alert" class="mt-1 max-w-40 text-xs text-danger">{{ errors[`prizes[${i}].audience`] }}</p>
            </td>
            <td class="py-3 pr-3 text-right">
              <WheelInput
                v-model="p.value" compact :test-id="`wheel-prize-value-${i}`" :aria-label="`Valeur du lot ${i + 1}`"
                :unit="p.type === 'WALLET' ? '€' : '%'" :disabled="disabled"
                :error="errors[`prizes[${i}].${p.type === 'WALLET' ? 'amount' : 'percent'}`]"
              />
            </td>
            <td class="py-3 pr-3 text-right">
              <WheelInput
                v-if="p.type === 'FEE_CODE'" v-model="p.validityDays" compact :test-id="`wheel-prize-validity-${i}`"
                :aria-label="`Validité du lot ${i + 1}`" unit="jours" :disabled="disabled" :error="errors[`prizes[${i}].validityDays`]"
              />
              <span v-else class="text-text-muted">Aucune</span>
            </td>
            <td class="py-3 pr-3 text-right">
              <WheelInput
                v-model="p.probability" compact :test-id="`wheel-prize-probability-${i}`" :aria-label="`Probabilité du lot ${i + 1}`"
                unit="%" :disabled="disabled" :error="errors[`prizes[${i}].probabilityBp`]"
              />
            </td>
            <td class="py-3 pr-3">
              <WheelSwitch v-model="p.active" :test-id="`wheel-prize-active-${i}`" :label="`Lot ${i + 1} actif`" :disabled="disabled" />
            </td>
            <td class="py-3">
              <button
                v-if="!p.id" type="button" :data-test="`wheel-prize-remove-${i}`" :disabled="disabled"
                class="text-sm text-danger hover:underline disabled:opacity-50" @click="remove(i)"
              >Retirer</button>
            </td>
          </tr>
          <tr v-for="row in lost" :key="row.audience" class="border-t border-border" data-test="wheel-lost-row">
            <td class="py-3 pr-3">Perdu{{ row.audience === 'ALL' ? '' : ` (${AUDIENCE_LABELS[row.audience].toLowerCase()})` }}</td>
            <td class="py-3 pr-3" :colspan="kind === 'gold' ? 3 : 2">Aucun gain</td>
            <td class="py-3 pr-3 text-right font-semibold tabular-nums" data-test="wheel-lost-value">{{ percentText(row.bp) }}</td>
            <td colspan="2" />
          </tr>
        </tbody>
      </table>
    </div>

    <div class="mt-3 rounded-btn bg-primary/10 px-4 py-3 text-sm" data-test="wheel-summary">
      <p v-for="w in wins" :key="w.audience" data-test="wheel-win-chance">
        <template v-if="w.percent !== null">
          Avec ces réglages, une série de {{ chances }} {{ chances > 1 ? 'chances' : 'chance' }}<template v-if="w.audience !== 'ALL'"> pour les {{ AUDIENCE_LABELS[w.audience].toLowerCase() }}</template>
          a <strong>{{ formatWinPercent(w.percent) }} %</strong> de chances de donner un gain, avant les plafonds du mois.
        </template>
        <template v-else>Renseignez un nombre de chances valide pour chiffrer une série.</template>
      </p>
      <p v-if="goldCost !== null" data-test="wheel-gold-cost">
        Coût moyen d’une série pour un voyageur : <strong>{{ formatAmount(goldCost, 'EUR') }}</strong> de solde offert (les codes promo ne sont pas chiffrés ici).
      </p>
      <p v-if="kind === 'normal'" class="mt-1 text-text-muted">Les frais minimum s’appliquent après réduction, sauf pour « Frais offerts ».</p>
    </div>
  </section>
</template>
