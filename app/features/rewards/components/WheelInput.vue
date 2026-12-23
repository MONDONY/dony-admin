<script setup lang="ts">
/** Saisie numérique d'une roue : libellé facultatif (sinon `ariaLabel`), unité, erreur sous le champ. */
defineProps<{
  testId: string
  modelValue: string
  label?: string
  ariaLabel?: string
  unit?: string
  hint?: string
  error?: string
  disabled?: boolean
  /** Champ étroit pour une cellule de tableau. */
  compact?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
</script>

<template>
  <div :class="compact ? 'inline-flex flex-col' : ''">
    <label class="block text-sm font-medium text-text">
      <template v-if="label">{{ label }}</template>
      <span :class="['flex items-center gap-2', label ? 'mt-1' : '']">
        <input
          :value="modelValue" :data-test="testId" type="text" inputmode="decimal" autocomplete="off"
          :aria-label="label ? undefined : ariaLabel" :aria-invalid="error ? 'true' : undefined" :disabled="disabled"
          :class="['rounded-btn border bg-bg p-2 text-sm font-normal tabular-nums disabled:opacity-60',
                   compact ? 'w-16 text-right' : 'w-full', error ? 'border-danger' : 'border-border']"
          @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
        >
        <slot />
        <span v-if="unit" class="whitespace-nowrap text-sm font-normal text-text-muted">{{ unit }}</span>
      </span>
    </label>
    <p v-if="hint" class="mt-1 text-xs text-text-muted">{{ hint }}</p>
    <p v-if="error" :data-test="`${testId}-error`" role="alert" class="mt-1 max-w-56 text-xs font-normal text-danger">{{ error }}</p>
  </div>
</template>
