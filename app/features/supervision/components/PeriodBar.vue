<script setup lang="ts">
import { computed, ref } from 'vue'
import { customPeriod, PRESETS, presetPeriod, type PastPeriod } from '@/features/supervision/lib/period'
import { formatMoment } from '@/features/supervision/lib/serviceTexts'

/** Direct, une durée toute faite, ou un jour et deux heures. */
const props = defineProps<{ modelValue: PastPeriod | null }>()
const emit = defineEmits<{ 'update:modelValue': [period: PastPeriod | null] }>()

const choosing = ref(false)
const pad = (n: number) => String(n).padStart(2, '0')
const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
const day = ref(today())
/** Les deux dernières heures : une période proposée par défaut doit déjà avoir eu lieu. */
const hour = new Date().getHours()
const start = ref(`${pad(Math.max(0, hour - 2))}:00`)
const end = ref(`${pad(hour)}:${pad(new Date().getMinutes())}`)
const invalid = ref(false)

const isCustom = computed(() => props.modelValue !== null && props.modelValue.preset === null)
const customLabel = computed(() => (isCustom.value
  ? `${formatMoment(props.modelValue!.from)} à ${formatMoment(props.modelValue!.to)}`
  : 'Choisir'))

function pick(period: PastPeriod | null) {
  choosing.value = false
  emit('update:modelValue', period)
}
function apply() {
  const period = customPeriod(day.value, start.value, end.value)
  invalid.value = period === null
  if (period) pick(period)
}
const cls = (active: boolean) => ['min-h-10 whitespace-nowrap rounded-[12px] px-3 text-sm font-semibold transition-[background-color] max-sm:px-2.5',
  active ? 'bg-primary text-white' : 'bg-surface-elevated text-text hover:bg-border']
const FIELD = 'mt-1 block min-h-11 w-full rounded-btn border border-border bg-bg px-3 text-base'
</script>

<template>
  <div>
    <div class="flex flex-wrap gap-1.5" role="group" aria-label="Période">
      <button type="button" data-test="period-live" :aria-pressed="modelValue === null" :class="cls(modelValue === null)" @click="pick(null)">Direct</button>
      <button
        v-for="p in PRESETS" :key="p.id" type="button" :data-test="`period-${p.id}`" :aria-pressed="modelValue?.preset === p.id"
        :class="cls(modelValue?.preset === p.id)" @click="pick(presetPeriod(p.id))"
      >{{ p.label }}</button>
      <button type="button" data-test="period-custom" :aria-expanded="choosing" :aria-pressed="isCustom" :class="cls(isCustom)" @click="choosing = !choosing">{{ customLabel }}</button>
    </div>
    <form v-if="choosing" data-test="period-form" class="mt-2 grid max-w-md grid-cols-2 gap-3 rounded-card border border-border bg-surface p-4" @submit.prevent="apply">
      <label class="col-span-2 text-sm font-semibold">Jour<input id="period-day" v-model="day" type="date" :max="today()" required :class="FIELD"></label>
      <label class="text-sm font-semibold">De<input id="period-start" v-model="start" type="time" required :class="FIELD"></label>
      <label class="text-sm font-semibold">À<input id="period-end" v-model="end" type="time" required :class="FIELD"></label>
      <p v-if="invalid" data-test="period-invalid" role="alert" class="col-span-2 text-sm text-danger">Cette période n’a pas encore commencé.</p>
      <button type="submit" data-test="period-apply" class="col-span-2 min-h-11 rounded-btn bg-primary text-sm font-bold text-white">Voir cette période</button>
    </form>
  </div>
</template>
