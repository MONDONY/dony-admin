<script setup lang="ts">
import ToneBadge from './ToneBadge.vue'
import { STATE_LABELS } from '@/features/supervision/lib/serviceTexts'
import { toneOf } from '@/features/supervision/lib/cityNodes'
import type { ServiceState } from '@/features/supervision/types/index'

defineProps<{ state: ServiceState | undefined }>()
</script>

<template>
  <ToneBadge :tone="toneOf(state)" :label="STATE_LABELS[state ?? 'UNKNOWN']" />
</template>
