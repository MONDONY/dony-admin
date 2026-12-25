<script setup lang="ts">
import type { NodeTone } from '@/features/supervision/lib/cityNodes'

defineProps<{ tone: NodeTone; label: string }>()
const TONES: Record<NodeTone, string> = {
  ok: 'bg-success/10 text-success',
  warn: 'bg-warning/20 text-text',
  bad: 'bg-danger/10 text-danger',
  idle: 'bg-surface-elevated text-text-muted',
}
</script>

<template>
  <span class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold" :class="TONES[tone]">
    <span class="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />{{ label }}
  </span>
</template>
