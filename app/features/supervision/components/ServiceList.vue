<script setup lang="ts">
import { computed } from 'vue'
import StateBadge from './StateBadge.vue'
import { textOf, SERVICE_ORDER, formatCount, formatDuration } from '@/features/supervision/lib/serviceTexts'
import type { NodeId } from '@/features/supervision/lib/cityNodes'
import type { ServiceHealth, ServiceId, ServiceState } from '@/features/supervision/types/index'

const props = defineProps<{
  states: Partial<Record<NodeId, ServiceState>>
  services: Partial<Record<ServiceId, ServiceHealth>>
  selected: NodeId | null
}>()
const emit = defineEmits<{ select: [id: NodeId] }>()

/** Un service absent de la réponse n'est pas connu du serveur, plus ancien que cette page. */
const rows = computed<NodeId[]>(() => ['ENTRANCE', ...SERVICE_ORDER.filter(id => !Object.keys(props.services).length || props.services[id])])
</script>

<template>
  <ul class="-mx-1">
    <li v-for="id in rows" :key="id">
      <button
        type="button" :data-test="`service-row-${id}`" :aria-pressed="selected === id"
        class="flex min-h-11 w-full items-center gap-3 rounded-[10px] px-2 py-1.5 text-left transition-[background-color] hover:bg-surface-elevated"
        :class="selected === id && 'bg-surface-elevated'"
        @click="emit('select', id)"
      >
        <span class="min-w-0 flex-1 text-sm font-semibold leading-tight">{{ textOf(id).name }}</span>
        <span v-if="id !== 'DATABASE' && services[id as ServiceId]?.recentCalls" class="text-right text-xs leading-tight tabular-nums text-text-muted">{{ formatCount(services[id as ServiceId]!.recentCalls) }} en 15 min<br>{{ formatDuration(services[id as ServiceId]!.averageMs) }}</span>
        <StateBadge :state="states[id]" />
      </button>
    </li>
  </ul>
</template>
