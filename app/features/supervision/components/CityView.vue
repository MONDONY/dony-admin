<script setup lang="ts">
import { onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { Home, Minus, Plus, RotateCcw, RotateCw } from 'lucide-vue-next'
import { useTheme } from '@/composables/useTheme'
import { CITY_NODES, toneOf, type NodeId, type NodeTone } from '@/features/supervision/lib/cityNodes'
import type { Leg } from '@/features/supervision/lib/exchangePath'
import type { City } from '@/features/supervision/lib/cityScene'
import type { Activity } from '@/features/supervision/composables/useSupervision'
import type { ServiceState } from '@/features/supervision/types/index'

/**
 * La ville 3D et les noms des bâtiments, en HTML par-dessus le dessin pour rester nets et lisibles.
 * three.js n'est chargé qu'ici : le reste de la console ne le télécharge jamais.
 */
const props = defineProps<{
  states: Partial<Record<NodeId, ServiceState>>
  selected: NodeId | null
  alarm: boolean
}>()
const emit = defineEmits<{ select: [id: NodeId] }>()

const { isDark } = useTheme()
const canvas = ref<HTMLCanvasElement | null>(null)
const stage = ref<HTMLElement | null>(null)
const labels = ref<HTMLElement[]>([])
const status = ref<'loading' | 'ready' | 'failed'>('loading')
const city = shallowRef<City | null>(null)

let raf = 0
let sizes: ResizeObserver | null = null
let gone = false

const tones = () => Object.fromEntries(
  CITY_NODES.map(n => [n.id, n.id === 'TOWER' ? (props.alarm ? 'warn' : 'ok') : toneOf(props.states[n.id])]),
) as Record<NodeId, NodeTone>

function applyState() {
  city.value?.setTones(tones())
  city.value?.setAlarm(props.alarm)
  city.value?.setSelected(props.selected)
}

function placeLabels() {
  CITY_NODES.forEach((n, i) => {
    const el = labels.value[i]
    if (!el || !city.value) return
    const p = city.value.screenOf(n.id)
    el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`
    el.style.visibility = p.visible ? 'visible' : 'hidden'
  })
}

onMounted(async () => {
  try {
    const { createCity } = await import('@/features/supervision/lib/cityScene')
    if (gone || !canvas.value || !stage.value) return
    const motion = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    city.value = createCity(canvas.value, {
      dark: document.documentElement.classList.contains('dark'), motion, onSelect: id => emit('select', id),
    })
    const fit = () => city.value?.resize(stage.value?.clientWidth ?? 0, stage.value?.clientHeight ?? 0)
    fit()
    sizes = new ResizeObserver(fit)
    sizes.observe(stage.value)
    applyState()
    status.value = 'ready'
    let last = performance.now()
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      city.value?.frame(dt, now / 1000)
      placeLabels()
    }
    raf = requestAnimationFrame(loop)
  } catch (e) {
    // Sans WebGL, la liste des services dit la même chose : la page reste utilisable.
    console.warn('Ville 3D indisponible', e)
    status.value = 'failed'
  }
})

onUnmounted(() => {
  gone = true
  cancelAnimationFrame(raf)
  sizes?.disconnect()
  city.value?.dispose()
  city.value = null
})

watch(() => [props.states, props.alarm, props.selected], applyState)
watch(isDark, dark => city.value?.setDark(dark))

function drive(activity: Activity[]) {
  for (const a of activity) city.value?.drive(a.service, a.calls, a.failed)
}
function focus(id: NodeId) { city.value?.focus(id) }
function travel(legs: Leg[], delay = 0, discreet = false) { city.value?.travel(legs, delay, discreet) }
/** Allume un trajet et montre toute la ville : il la traverse souvent d'un bout à l'autre. */
function highlight(legs: Leg[], show: boolean) {
  city.value?.highlight(legs)
  if (show) city.value?.home()
}
/** Vide les routes : le direct et le passé ne se mélangent jamais. */
function clear() { city.value?.clear() }
defineExpose({ drive, focus, travel, highlight, clear })

const LABEL_TONES: Record<NodeTone, string> = {
  ok: 'bg-surface text-text',
  warn: 'bg-warning text-[#0A2540]',
  bad: 'bg-[#C9253D] text-white',
  idle: 'bg-surface text-text-muted',
}
function labelClass(id: NodeId) {
  const tone = tones()[id]
  if (id === props.selected && tone !== 'bad') return 'bg-[#0B5FFF] text-white'
  // Sur un téléphone les noms se chevauchent : seuls restent le bâtiment choisi et ceux qui vont mal.
  return `${LABEL_TONES[tone]}${tone === 'ok' || tone === 'idle' ? ' max-sm:hidden' : ''}`
}

/** Mêmes couleurs que les camionnettes de la ville. */
const LEGEND = [
  { label: 'Vers le serveur', dot: 'bg-[#0B5FFF]' },
  { label: 'Du serveur aux services', dot: 'bg-[#F5B52E]' },
]

const TOOLS = [
  { label: 'Rapprocher', icon: Plus, run: () => city.value?.zoom(0.78) },
  { label: 'Éloigner', icon: Minus, run: () => city.value?.zoom(1.28) },
  { label: 'Tourner à gauche', icon: RotateCcw, run: () => city.value?.turn(-0.4) },
  { label: 'Tourner à droite', icon: RotateCw, run: () => city.value?.turn(0.4) },
  { label: 'Voir toute la ville', icon: Home, run: () => city.value?.home() },
]
</script>

<template>
  <div ref="stage" class="relative h-full w-full overflow-hidden rounded-card border border-border bg-[#dbe6ff] dark:bg-[#0b1530]">
    <canvas
      ref="canvas" class="block h-full w-full cursor-grab touch-pan-y active:cursor-grabbing" role="img"
      aria-label="Ville en 3D : chaque bâtiment est un service de Yadony. La liste des services donne les mêmes informations."
    />
    <div v-show="status === 'ready'" class="pointer-events-none absolute inset-0" aria-hidden="true">
      <span
        v-for="n in CITY_NODES" :key="n.id" ref="labels" :data-test="`city-label-${n.id}`"
        class="absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold shadow-md"
        :class="labelClass(n.id)"
      >{{ n.label }}</span>
    </div>
    <p v-if="status === 'loading'" role="status" class="absolute inset-0 grid place-items-center text-sm font-semibold text-text-muted">La ville se construit…</p>
    <p v-if="status === 'failed'" data-test="city-failed" class="absolute inset-0 grid place-items-center p-6 text-center text-sm font-semibold text-text-muted">
      La vue 3D ne peut pas s’afficher sur cet appareil. La liste des services reste à jour.
    </p>
    <ul v-if="status === 'ready'" data-test="city-legend" aria-label="Couleur des camionnettes" class="pointer-events-none absolute bottom-3 left-3 flex flex-wrap gap-x-4 gap-y-1 rounded-btn bg-surface px-3 py-2 text-xs font-semibold shadow-md">
      <li v-for="l in LEGEND" :key="l.label" class="flex items-center gap-1.5 whitespace-nowrap"><span class="h-2.5 w-2.5 rounded-full" :class="l.dot" aria-hidden="true" />{{ l.label }}</li>
    </ul>
    <div v-if="status === 'ready'" class="absolute right-3 top-3 flex gap-1 rounded-btn bg-surface p-1 shadow-md">
      <button
        v-for="t in TOOLS" :key="t.label" type="button" :aria-label="t.label" :title="t.label"
        class="grid h-10 w-10 place-items-center rounded-[10px] transition-[background-color,scale] hover:bg-surface-elevated active:scale-[0.96]"
        @click="t.run()"
      ><component :is="t.icon" class="h-[18px] w-[18px]" aria-hidden="true" /></button>
    </div>
  </div>
</template>
