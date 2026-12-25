<script setup lang="ts">
import { computed } from 'vue'
import { STATE_LABELS } from '@/features/supervision/lib/serviceTexts'
import { toneOf } from '@/features/supervision/lib/cityNodes'
import type { ServiceState } from '@/features/supervision/types/index'

const props = defineProps<{ state: ServiceState | undefined }>()
const TONES = {
  ok: 'bg-success/10 text-success',
  warn: 'bg-warning/20 text-text',
  bad: 'bg-danger/10 text-danger',
  idle: 'bg-surface-elevated text-text-muted',
} as const
const tone = computed(() => TONES[toneOf(props.state)])
</script>

<template>
  <span class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold" :class="tone">
    <span class="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />{{ STATE_LABELS[state ?? 'UNKNOWN'] }}
  </span>
</template>
