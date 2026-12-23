<script setup lang="ts">
import WheelInput from '@/features/rewards/components/WheelInput.vue'
import WheelSwitch from '@/features/rewards/components/WheelSwitch.vue'
import { GOLD_SOURCE_META, OBJECTIVE_META } from '@/features/rewards/lib/wheelLabels'
import type { ChancesRowDraft, WheelErrors } from '@/features/rewards/lib/wheelForm'

/**
 * Onglet « Objectifs » : ce qui donne des chances sur la roue normale (objectifs) et sur la roue en
 * or (colis livré, filleul livré). Deux sections enregistrées séparément. Un objectif éteint
 * disparaît de l'app. « Filleul livré » remplace l'ancien champ « Chances roue en or » du parrainage.
 */
defineProps<{ errors: WheelErrors; goldErrors: WheelErrors; disabled?: boolean }>()
const objectives = defineModel<ChancesRowDraft<string>[]>('objectives', { required: true })
const goldSources = defineModel<ChancesRowDraft<string>[]>('goldSources', { required: true })

type Meta = { label: string; unlock: string; repeat: string }
const OBJECTIVES = OBJECTIVE_META as Record<string, Meta>
const SOURCES = GOLD_SOURCE_META as Record<string, Meta>
const meta = (table: Record<string, Meta>, type: string): Meta => table[type] ?? { label: type, unlock: '', repeat: '' }
</script>

<template>
  <div class="flex flex-col gap-4">
    <section class="rounded-card border border-border bg-surface p-5">
      <h2 class="font-display text-base font-semibold">Objectifs qui donnent des chances</h2>
      <p class="mb-3 text-sm text-text-muted">Un objectif désactivé disparaît de l’app. Un colis ou un trajet annulé retire les chances non jouées.</p>
      <div class="overflow-x-auto">
        <table class="w-full min-w-[40rem] text-sm">
          <thead class="text-left text-xs font-medium text-text-muted">
            <tr>
              <th class="py-2 pr-3">Objectif</th><th class="py-2 pr-3">Se débloque quand</th>
              <th class="py-2 pr-3 text-right">Chances</th><th class="py-2 pr-3">Répétition</th>
              <th class="py-2 pr-3">Roue</th><th class="py-2">Actif</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="(group, g) in ([{ rows: objectives, table: OBJECTIVES, wheel: 'Normale', errs: errors, prefix: 'objective' }, { rows: goldSources, table: SOURCES, wheel: 'En or', errs: goldErrors, prefix: 'gold-source' }])" :key="g">
              <tr v-for="(r, i) in group.rows" :key="r.type" class="border-t border-border align-top" :data-test="`${group.prefix}-row`">
                <td class="py-3 pr-3">{{ meta(group.table, r.type).label }}</td>
                <td class="py-3 pr-3">{{ meta(group.table, r.type).unlock }}</td>
                <td class="py-3 pr-3 text-right">
                  <WheelInput
                    v-model="r.chances" compact :test-id="`${group.prefix}-chances-${r.type}`" :aria-label="`Chances : ${meta(group.table, r.type).label}`"
                    :disabled="disabled" :error="group.errs[`[${i}].chances`]"
                  />
                </td>
                <td class="py-3 pr-3">{{ meta(group.table, r.type).repeat }}</td>
                <td class="py-3 pr-3">{{ group.wheel }}</td>
                <td class="py-3">
                  <WheelSwitch v-model="r.active" :test-id="`${group.prefix}-active-${r.type}`" :label="`Actif : ${meta(group.table, r.type).label}`" :disabled="disabled" />
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
    </section>

    <section class="rounded-card border border-border bg-surface p-5">
      <h2 class="font-display text-base font-semibold">Ce qui ne peut pas devenir un objectif</h2>
      <p class="mt-1 text-sm text-text-muted">
        Laisser un avis sur les stores, activer les notifications ou la localisation, payer pour jouer. Les règles d’Apple et de Google l’interdisent.
      </p>
    </section>
  </div>
</template>
