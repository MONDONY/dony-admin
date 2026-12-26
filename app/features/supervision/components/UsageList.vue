<script setup lang="ts">
import { computed } from 'vue'
import { formatCount, formatDuration, SERVICE_ORDER, textOf } from '@/features/supervision/lib/serviceTexts'
import type { NodeId } from '@/features/supervision/lib/cityNodes'
import type { ServiceId, ServiceUsage } from '@/features/supervision/types/index'

/** Combien de fois chaque service a été sollicité sur la période, le plus sollicité d'abord. */
const props = defineProps<{ usage: Partial<Record<ServiceId, ServiceUsage>>; selected: NodeId | null }>()
const emit = defineEmits<{ select: [id: NodeId] }>()

/** Firestore n'est vu que par des vérifications : lui donner « 0 appel » serait faux. */
const rows = computed(() => {
  const ids = new Set<ServiceId>([...SERVICE_ORDER.filter(id => id !== 'MESSAGING'), ...Object.keys(props.usage) as ServiceId[]])
  return [...ids]
    .map(id => ({ id, calls: 0, failures: 0, averageMs: null, series: [] as number[], ...props.usage[id] }))
    .sort((a, b) => b.calls - a.calls)
})
const height = (value: number, series: number[]) => `${value ? Math.max(12, value / Math.max(...series) * 100) : 4}%`
const unit = (id: ServiceId, n: number) => `${id === 'DATABASE' ? 'requête' : 'appel'}${n > 1 ? 's' : ''}`
</script>

<template>
  <ul class="-mx-1">
    <li v-for="r in rows" :key="r.id">
      <button
        type="button" :data-test="`usage-row-${r.id}`" :aria-pressed="selected === r.id"
        class="w-full rounded-[10px] px-2 py-2 text-left transition-[background-color] hover:bg-surface-elevated"
        :class="[selected === r.id && 'bg-surface-elevated', r.calls === 0 && 'opacity-60']" @click="emit('select', r.id)"
      >
        <span class="flex items-baseline justify-between gap-3">
          <span class="min-w-0 text-sm font-semibold leading-tight">{{ textOf(r.id).name }}</span>
          <span class="whitespace-nowrap text-sm tabular-nums"><b class="font-display text-lg font-extrabold">{{ formatCount(r.calls) }}</b> {{ unit(r.id, r.calls) }}</span>
        </span>
        <span v-if="r.calls > 0" class="mt-1 flex items-end justify-between gap-3">
          <span class="text-xs tabular-nums text-text-muted">
            <span :class="r.failures > 0 && 'font-bold text-danger'">{{ formatCount(r.failures) }} {{ r.failures > 1 ? 'échecs' : 'échec' }}</span><template v-if="r.averageMs != null">, {{ formatDuration(r.averageMs) }} en moyenne</template>
          </span>
          <span class="flex h-6 w-28 shrink-0 items-end gap-px" aria-hidden="true">
            <span v-for="(n, i) in r.series" :key="i" class="min-w-0 flex-1 rounded-[1px]" :class="n ? 'bg-primary' : 'bg-border'" :style="{ height: height(n, r.series) }" />
          </span>
        </span>
      </button>
    </li>
  </ul>
</template>
