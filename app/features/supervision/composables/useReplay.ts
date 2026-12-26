import { computed, onUnmounted, ref } from 'vue'
import { supervisionService } from '@/features/supervision/services/supervisionService'
import { extractProblemMessage } from '@/lib/problemDetail'
import type { PastPeriod } from '@/features/supervision/lib/period'
import type { Exchange } from '@/features/supervision/types/index'

export const SPEEDS = [1, 10, 60] as const
export type Speed = (typeof SPEEDS)[number]
export const TICK_MS = 200
/** Camionnettes par battement : au-delà, la ville ne serait plus lisible. */
export const MAX_PER_TICK = 3
/** Un silence plus long que ça, à l'écran, est sauté quand « Passer les moments calmes » est actif. */
const QUIET_MS = 3000
/** Réserve d'avance, en temps d'écran : la page suivante arrive avant qu'on en ait besoin. */
const AHEAD_MS = 20_000

/**
 * Rejoue une période : un curseur avance dans le passé et rend les échanges à l'heure où ils ont eu
 * lieu. Les échanges sont lus par pages, du plus ancien au plus récent.
 *
 * @param onPlay échanges à dessiner maintenant
 */
// eslint-disable-next-line no-unused-vars -- paramètre d'un type de fonction
export function useReplay(onPlay: (_exchanges: Exchange[]) => void) {
  const period = ref<{ from: number; to: number } | null>(null)
  const position = ref(0)
  const playing = ref(false)
  const speed = ref<Speed>(10)
  const skipQuiet = ref(true)
  const loading = ref(false)
  const error = ref<string | null>(null)
  /** Vrai dès qu'une partie n'a pas été dessinée : la page doit le dire. */
  const partial = ref(false)

  let queue: Exchange[] = []
  let cursor: string | null = null
  let complete = false
  let timer: ReturnType<typeof setInterval> | null = null
  let round = 0

  const at = (e: Exchange) => Date.parse(e.at)

  async function load() {
    if (loading.value || complete || !period.value) return
    const mine = round
    loading.value = true
    try {
      const page = await supervisionService.history({
        from: new Date(start), to: new Date(period.value.to), everything: true, oldestFirst: true, cursor,
      })
      if (mine !== round) return
      queue.push(...page.exchanges)
      cursor = page.next
      complete = page.next === null
      error.value = null
    } catch (e) {
      if (mine !== round) return
      error.value = extractProblemMessage(e, 'Impossible de lire la suite')
      pause()
    } finally {
      if (mine === round) loading.value = false
    }
  }
  let start = 0

  function restartFrom(ms: number) {
    round++
    queue = []
    cursor = null
    complete = false
    loading.value = false
    error.value = null
    start = ms
    position.value = ms
  }

  function tick() {
    const p = period.value
    if (!p) return
    const last = queue[queue.length - 1]
    if (!complete && (!last || at(last) < position.value + AHEAD_MS * speed.value)) void load()
    // Réserve vide mais la suite arrive : le temps s'arrête, sinon des échanges seraient sautés.
    if (!complete && !queue.length) return
    let now = position.value + TICK_MS * speed.value
    const upcoming = queue[0]
    if (skipQuiet.value && upcoming && at(upcoming) - now > QUIET_MS * speed.value) now = at(upcoming) - TICK_MS * speed.value
    // Sans la suite, ne pas dépasser le dernier échange connu.
    if (!complete && last) now = Math.min(now, at(last))
    position.value = Math.min(now, p.to)
    let due = 0
    while (due < queue.length && at(queue[due]!) <= position.value) due++
    if (due) {
      const played = queue.splice(0, due)
      if (played.length > MAX_PER_TICK) partial.value = true
      // Les échecs et les actions d'abord : ce sont eux qu'on cherche en rejouant.
      const rank = (e: Exchange) => (e.result === 'FAILED' || e.result === 'INCOMPLETE' ? 0 : e.kind ? 1 : 2)
      onPlay([...played].sort((a, b) => rank(a) - rank(b)).slice(0, MAX_PER_TICK))
    }
    if (complete && !queue.length && (skipQuiet.value || position.value >= p.to)) {
      position.value = p.to
      pause()
    }
  }

  function pause() {
    playing.value = false
    if (timer !== null) clearInterval(timer)
    timer = null
  }
  function play() {
    if (!period.value || playing.value) return
    if (position.value >= period.value.to) restartFrom(period.value.from)
    playing.value = true
    timer = setInterval(tick, TICK_MS)
    void load()
  }
  /** Prépare une période, sans la lancer. Null : retour au direct. */
  function open(p: PastPeriod | null) {
    pause()
    period.value = p ? { from: p.from.getTime(), to: p.to.getTime() } : null
    partial.value = false
    restartFrom(period.value?.from ?? 0)
  }
  function seek(ms: number) {
    if (!period.value) return
    restartFrom(Math.max(period.value.from, Math.min(period.value.to, ms)))
    if (playing.value) void load()
  }
  onUnmounted(pause)

  /** De 0 à 1, pour la frise. */
  const progress = computed(() => {
    const p = period.value
    return p ? (position.value - p.from) / (p.to - p.from) : 0
  })
  return { period, position, progress, playing, speed, skipQuiet, loading, error, partial, open, play, pause, seek }
}
