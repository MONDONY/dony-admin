<script setup lang="ts">
import { computed } from 'vue'
import { Pause, Play } from 'lucide-vue-next'
import { SPEEDS, type Speed } from '@/features/supervision/composables/useReplay'
import { formatMoment } from '@/features/supervision/lib/serviceTexts'

/** Commandes du rejeu. La frise montre où il s'est passé quelque chose : on touche le moment voulu. */
const props = defineProps<{
  from: Date
  to: Date
  position: number
  progress: number
  playing: boolean
  loading: boolean
  speed: Speed
  skipQuiet: boolean
  /** Une partie des échanges n'a pas été dessinée. */
  partial: boolean
  error: string | null
  /** Activité du serveur par tranche, du début à la fin de la période. */
  series: number[]
}>()
const emit = defineEmits<{ toggle: []; seek: [ms: number]; live: []; 'update:speed': [speed: Speed]; 'update:skipQuiet': [skip: boolean] }>()

const STEPS = 1000
const highest = computed(() => Math.max(1, ...props.series))
function onSlide(e: Event) {
  const share = Number((e.target as HTMLInputElement).value) / STEPS
  emit('seek', props.from.getTime() + share * (props.to.getTime() - props.from.getTime()))
}
</script>

<template>
  <section class="rounded-card border border-border bg-surface p-3" aria-label="Rejeu de la période" data-test="replay-bar">
    <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
      <button type="button" data-test="replay-toggle" class="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-btn bg-primary px-4 text-sm font-bold text-white transition-[scale] active:scale-[0.96]" @click="emit('toggle')">
        <component :is="playing ? Pause : Play" class="h-4 w-4" aria-hidden="true" />{{ playing ? 'Pause' : 'Rejouer' }}
      </button>
      <p class="text-sm font-semibold tabular-nums" data-test="replay-position">{{ formatMoment(position) }}<span v-if="loading && playing" class="font-normal text-text-muted">, lecture…</span></p>
      <div class="flex rounded-btn bg-surface-elevated p-0.5" role="group" aria-label="Vitesse">
        <button
          v-for="s in SPEEDS" :key="s" type="button" :data-test="`replay-speed-${s}`" :aria-pressed="speed === s"
          class="min-h-10 rounded-[12px] px-3 text-sm font-semibold tabular-nums" :class="speed === s ? 'bg-surface shadow-sm' : 'text-text-muted'" @click="emit('update:speed', s)"
        >×{{ s }}</button>
      </div>
      <label class="flex min-h-10 items-center gap-2 text-sm"><input id="replay-skip" type="checkbox" class="h-5 w-5 accent-[#0B5FFF]" :checked="skipQuiet" @change="emit('update:skipQuiet', ($event.target as HTMLInputElement).checked)">Passer les moments calmes</label>
      <button type="button" data-test="replay-live" class="ml-auto min-h-10 whitespace-nowrap max-sm:hidden rounded-btn px-3 text-sm font-semibold text-primary hover:bg-surface-elevated" @click="emit('live')">Revenir au direct</button>
    </div>
    <div class="relative mt-2 h-11">
      <div class="absolute inset-x-0 bottom-0 top-1 flex items-end gap-px" aria-hidden="true">
        <span v-for="(n, i) in series" :key="i" class="min-w-0 flex-1 rounded-[1px]" :class="(i + 0.5) / series.length <= progress ? 'bg-primary' : 'bg-primary/30'" :style="{ height: `${n ? Math.max(8, n / highest * 100) : 2}%` }" />
      </div>
      <input
        id="replay-timeline" type="range" min="0" :max="STEPS" :value="Math.round(progress * STEPS)" data-test="replay-timeline" aria-label="Moment à rejouer" :aria-valuetext="formatMoment(position)"
        class="replay-range absolute inset-0 h-full w-full cursor-pointer" @change="onSlide"
      >
    </div>
    <div class="flex justify-between text-xs tabular-nums text-text-muted"><span>{{ formatMoment(from) }}</span><span>{{ formatMoment(to) }}</span></div>
    <p v-if="error" role="alert" class="mt-2 text-sm text-danger">{{ error }}</p>
    <p v-else-if="partial" data-test="replay-partial" class="mt-2 text-xs text-text-muted">Moment chargé : seule une partie des échanges est dessinée. Les comptages, eux, sont complets.</p>
  </section>
</template>

<style scoped>
.replay-range { appearance: none; background: transparent; }
.replay-range::-webkit-slider-runnable-track { height: 100%; background: transparent; }
.replay-range::-webkit-slider-thumb { appearance: none; width: 4px; height: 44px; border-radius: 2px; background: var(--accent); }
.replay-range::-moz-range-thumb { width: 4px; height: 44px; border: 0; border-radius: 2px; background: var(--accent); }
.replay-range:focus-visible { outline: 3px solid var(--primary); outline-offset: 2px; border-radius: 8px; }
</style>
