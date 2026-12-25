<script setup lang="ts">
import StateBadge from './StateBadge.vue'
import { NODE_TEXTS, SERVICE_ORDER, formatDuration } from '@/features/supervision/lib/serviceTexts'
import type { NodeId } from '@/features/supervision/lib/cityNodes'
import type { ServiceHealth, ServiceId, ServiceState } from '@/features/supervision/types/index'

defineProps<{
  states: Partial<Record<NodeId, ServiceState>>
  services: Partial<Record<ServiceId, ServiceHealth>>
  selected: NodeId | null
}>()
const emit = defineEmits<{ select: [id: NodeId] }>()

const ROWS: readonly NodeId[] = ['ENTRANCE', ...SERVICE_ORDER]
</script>

<template>
  <ul class="-mx-1">
    <li v-for="id in ROWS" :key="id">
      <button
        type="button" :data-test="`service-row-${id}`" :aria-pressed="selected === id"
        class="flex min-h-11 w-full items-center gap-3 rounded-[10px] px-2 py-1.5 text-left transition-[background-color] hover:bg-surface-elevated"
        :class="selected === id && 'bg-surface-elevated'"
        @click="emit('select', id)"
      >
        <span class="min-w-0 flex-1 text-sm font-semibold leading-tight">{{ NODE_TEXTS[id].name }}</span>
        <span v-if="services[id as ServiceId]?.averageMs != null" class="text-xs tabular-nums text-text-muted">{{ formatDuration(services[id as ServiceId]!.averageMs) }}</span>
        <StateBadge :state="states[id]" />
      </button>
    </li>
  </ul>
</template>
