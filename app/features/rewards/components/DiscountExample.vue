<script setup lang="ts">
import { computed } from 'vue'
import { formatAmount } from '@/features/commission-grid/utils/grid'
import { simulateExamples, type DiscountMode, type FeeGrid } from '@/features/rewards/lib/feeSimulator'

/**
 * Exemple sous un pourcentage : les frais Yadony d'un colis à 20, 50 et 200 € (prix du voyageur),
 * sans puis avec la remise, minimum compris. Rien tant que le pourcentage n'est pas un nombre.
 */
const props = defineProps<{ grid: FeeGrid; percent: number; mode: DiscountMode }>()
const rows = computed(() => simulateExamples(props.grid, props.percent, props.mode))
</script>

<template>
  <table v-if="rows.length" class="mt-2 w-full text-xs tabular-nums">
    <thead class="text-left text-text-muted">
      <tr>
        <th class="py-1 font-medium">Colis</th>
        <th class="py-1 font-medium">Frais sans remise</th>
        <th class="py-1 font-medium">Frais avec remise</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="r in rows" :key="r.net" data-test="rewards-example-row" class="border-t border-border">
        <td class="py-1">{{ r.net }}&nbsp;€</td>
        <td class="py-1">{{ formatAmount(r.before, 'EUR') }}</td>
        <td class="py-1 font-medium">{{ formatAmount(r.after, 'EUR') }}</td>
      </tr>
    </tbody>
  </table>
</template>
