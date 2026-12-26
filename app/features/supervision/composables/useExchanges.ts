import { computed, onMounted, onUnmounted, ref, shallowRef, type Ref } from 'vue'
import { supervisionService } from '@/features/supervision/services/supervisionService'
import { isAction } from '@/features/supervision/lib/exchangeTexts'
import type { Exchange } from '@/features/supervision/types/index'

export const EXCHANGES_POLL_MS = 2500
/** Autant que le serveur en garde : au-delà, les plus anciens sortent de la liste. */
export const MAX_ACTIONS = 500
export const MAX_READINGS = 200

/** Du plus récent au plus ancien. Comme sur le serveur, les lectures ne chassent jamais les actions. */
function keep(exchanges: Iterable<Exchange>): Exchange[] {
  const sorted = [...exchanges].sort((a, b) => b.id - a.id)
  let actions = 0
  let readings = 0
  return sorted.filter(e => (isAction(e) ? ++actions <= MAX_ACTIONS : ++readings <= MAX_READINGS))
}

/**
 * Derniers échanges, relus toutes les 2,5 s tant que la page est visible. Seuls les nouveautés et
 * les échanges complétés (notification partie après la réponse) sont demandés au serveur.
 *
 * Tout est lu, actions et lectures d'écran : la ville montre l'activité réelle, et c'est la liste seule
 * qui se limite aux actions. Sinon, une nuit sans action ressemblait à une panne.
 *
 * @param onNew échanges jamais vus, du plus ancien au plus récent ; pas ceux de la première lecture
 */
// eslint-disable-next-line no-unused-vars -- paramètre d'un type de fonction
export function useExchanges(onNew?: (_exchanges: Exchange[]) => void) {
  const all = shallowRef<Exchange[]>([])
  const everything = ref(false)
  /** Serveur sans ce point d'accès : la page garde ses onglets d'avant. Null : on ne sait pas encore. */
  const supported: Ref<boolean | null> = ref(null)
  const frozen = shallowRef<Exchange[] | null>(null)

  let revision = 0
  let startedAt: string | null = null
  let newest = 0
  let timer: ReturnType<typeof setTimeout> | null = null
  let stopped = true
  /** Change à chaque remise à zéro : une réponse demandée avant ne doit plus être rangée. */
  let round = 0

  function restart() {
    round++
    revision = 0
    startedAt = null
    newest = 0
    all.value = []
    frozen.value = null
  }

  async function read() {
    const mine = round
    try {
      const first = startedAt === null
      const page = await supervisionService.exchanges(revision, true)
      // Au départ, le serveur ne rend que les 100 derniers : les actions sont demandées à part,
      // sinon une rafale de lectures les cacherait.
      const actions = first ? await supervisionService.exchanges(0, false) : null
      if (mine !== round) return
      supported.value = true
      if (startedAt !== null && startedAt !== page.startedAt) {
        // Serveur redémarré : ses numéros repartent de zéro, l'ancienne liste ne lui parle plus.
        restart()
        return
      }
      startedAt = page.startedAt
      revision = page.revision
      const received = [...(actions?.exchanges ?? []), ...page.exchanges]
      if (received.length) {
        const byId = new Map(all.value.map(e => [e.id, e]))
        for (const e of received) byId.set(e.id, e)
        all.value = keep(byId.values())
        const fresh = page.exchanges.filter(e => e.id > newest).sort((a, b) => a.id - b.id)
        newest = Math.max(newest, all.value[0]!.id)
        if (!first && fresh.length) onNew?.(fresh)
      }
    } catch (e) {
      const failure = e as { status?: number; statusCode?: number } | undefined
      // Les autres échecs sont déjà expliqués par la lecture de l'état des services.
      if ((failure?.status ?? failure?.statusCode) === 404) supported.value = false
    } finally {
      schedule()
    }
  }

  function clear() {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }
  function schedule(delay = EXCHANGES_POLL_MS) {
    clear()
    if (stopped || document.hidden || supported.value === false) return
    timer = setTimeout(() => { void read() }, delay)
  }
  function onVisibility() {
    if (document.hidden) clear()
    else schedule(0)
  }

  onMounted(() => {
    stopped = false
    document.addEventListener('visibilitychange', onVisibility)
    void read()
  })
  onUnmounted(() => {
    stopped = true
    round++
    clear()
    document.removeEventListener('visibilitychange', onVisibility)
  })

  const listed = (from: Exchange[]) => (everything.value ? from : from.filter(isAction))
  const exchanges = computed(() => listed(frozen.value ?? all.value))
  const isFrozen = computed(() => frozen.value !== null)
  /** Figer garde la liste à l'écran ; la lecture continue, rien n'est perdu à la reprise. */
  function toggleFreeze() { frozen.value = frozen.value ? null : all.value }
  const waiting = computed(() => (frozen.value ? listed(all.value).filter(e => e.id > (frozen.value![0]?.id ?? 0)).length : 0))
  /** Version la plus à jour d'un échange, même liste figée. */
  const latest = (id: number) => all.value.find(e => e.id === id)

  /** Dernière activité réelle, lectures comprises, même liste figée. */
  const lastAt = computed(() => all.value[0]?.at ?? null)

  return { exchanges, everything, supported, isFrozen, waiting, toggleFreeze, latest, lastAt }
}
