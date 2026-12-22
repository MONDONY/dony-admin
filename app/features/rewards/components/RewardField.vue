<script setup lang="ts">
import type { RewardField } from '@/features/rewards/types/index'

/** Champ numérique d'un réglage : libellé, unité, aide et erreur portée par le champ. */
defineProps<{
  field: RewardField
  testId: string
  label: string
  modelValue: string
  error?: string
  unit?: string
  hint?: string
  disabled?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
</script>

<template>
  <div>
    <label class="block text-sm font-medium text-text">
      {{ label }}
      <span class="mt-1 flex items-center gap-2">
        <input
          :value="modelValue" :data-test="testId" type="text" inputmode="decimal" autocomplete="off"
          :aria-invalid="error ? 'true' : undefined" :disabled="disabled"
          class="w-full rounded-btn border bg-bg p-2 text-sm font-normal tabular-nums disabled:opacity-60"
          :class="error ? 'border-danger' : 'border-border'"
          @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
        >
        <span v-if="unit" class="text-sm text-text-muted">{{ unit }}</span>
      </span>
    </label>
    <p v-if="hint" class="mt-1 text-xs text-text-muted">{{ hint }}</p>
    <p v-if="error" :data-test="`rewards-error-${field}`" role="alert" class="mt-1 text-xs text-danger">{{ error }}</p>
  </div>
</template>
