import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue'
import { supervisionService } from '@/features/supervision/services/supervisionService'
import { extractProblemMessage } from '@/lib/problemDetail'
import type {
  LinkState, ServiceError, ServiceHealth, ServiceId, ServiceState, SupervisionSnapshot,
} from '@/features/supervision/types/index'
import type { NodeId } from '@/features/supervision/lib/cityNodes'

export const POLL_MS = 5000
/** Une vérification est en cours : son résultat arrive dans la seconde. */
export const POLL_CHECKING_MS = 1500
const RECENT_ERROR_MS = 5 * 60 * 1000

export interface Activity { service: ServiceId; calls: number; failed: boolean }

interface HttpFailure { status?: number; statusCode?: number; data?: { code?: string } }

/**
 * Lit l'état des services toutes les 5 s tant que la page est visible. Une lecture qui échoue est
 * elle-même une information : `link` dit où la liaison casse (entrée, serveur ou base).
 */
// eslint-disable-next-line no-unused-vars -- paramètre d'un type de fonction
export function useSupervision(onActivity?: (_activity: Activity[]) => void) {
  const snapshot = shallowRef<SupervisionSnapshot | null>(null)
  const link = ref<LinkState>('OK')
  const loading = ref(true)
  const unavailable = ref(false)
  const error = ref<string | null>(null)
  const lastReadAt = ref<Date | null>(null)

  let timer: ReturnType<typeof setTimeout> | null = null
  let reading = false
  let stopped = true

  function activityBetween(before: SupervisionSnapshot, after: SupervisionSnapshot): Activity[] {
    // Redémarrage du serveur : les compteurs repartent de zéro, l'écart ne veut plus rien dire.
    if (before.startedAt !== after.startedAt) return []
    const lastError = before.errors[0]?.id ?? 0
    const failed = after.errors.filter(e => e.id > lastError).map(e => ({ service: e.service, calls: 1, failed: true }))
    const calls = after.services.flatMap((s) => {
      const previous = before.services.find(p => p.service === s.service)
      const count = s.totalCalls - (previous?.totalCalls ?? s.totalCalls)
      return count > 0 ? [{ service: s.service, calls: count, failed: false }] : []
    })
    return [...failed, ...calls]
  }

  function onFailure(e: unknown) {
    const failure = e as HttpFailure
    const status = failure?.status ?? failure?.statusCode
    error.value = null
    if (status === 404) {
      unavailable.value = true
    } else if (status === undefined) {
      link.value = 'UNREACHABLE'
    } else if (status === 503 && failure.data?.code === 'service-busy') {
      link.value = 'DATABASE_DOWN'
    } else if (status >= 500) {
      link.value = 'SERVER_DOWN'
    } else {
      link.value = 'OK'
      error.value = extractProblemMessage(e, 'Impossible de lire l’état des services')
    }
  }

  async function read() {
    if (reading) return
    reading = true
    try {
      const next = await supervisionService.snapshot()
      const before = snapshot.value
      snapshot.value = next
      link.value = 'OK'
      unavailable.value = false
      error.value = null
      lastReadAt.value = new Date()
      if (before && onActivity) {
        const activity = activityBetween(before, next)
        if (activity.length) onActivity(activity)
      }
    } catch (e) {
      onFailure(e)
    } finally {
      reading = false
      loading.value = false
      schedule()
    }
  }

  function clear() {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }

  function schedule() {
    clear()
    // Back sans ce point d'accès : inutile d'insister, il faut une mise à jour.
    if (stopped || document.hidden || unavailable.value) return
    const checking = link.value === 'OK' && snapshot.value?.checking
    timer = setTimeout(() => { void read() }, checking ? POLL_CHECKING_MS : POLL_MS)
  }

  function onVisibility() {
    if (document.hidden) clear()
    else if (!stopped) void read()
  }

  onMounted(() => {
    stopped = false
    document.addEventListener('visibilitychange', onVisibility)
    void read()
  })
  onUnmounted(() => {
    stopped = true
    clear()
    document.removeEventListener('visibilitychange', onVisibility)
  })

  const services = computed<Partial<Record<ServiceId, ServiceHealth>>>(() =>
    Object.fromEntries((snapshot.value?.services ?? []).map(s => [s.service, s])))
  const errors = computed<ServiceError[]>(() => snapshot.value?.errors ?? [])

  /** État affiché : sans liaison avec le serveur, les autres services ne sont plus connus. */
  const states = computed<Partial<Record<NodeId, ServiceState>>>(() => {
    const out: Partial<Record<NodeId, ServiceState>> = {}
    for (const [id, health] of Object.entries(services.value)) {
      out[id as ServiceId] = link.value === 'OK' ? health.state : 'UNKNOWN'
    }
    if (loading.value || unavailable.value) return out
    out.ENTRANCE = link.value === 'UNREACHABLE' ? 'DOWN' : 'UP'
    if (link.value === 'UNREACHABLE' || link.value === 'SERVER_DOWN') out.SERVER = 'DOWN'
    if (link.value === 'DATABASE_DOWN') {
      out.SERVER = 'UP'
      out.DATABASE = 'DOWN'
    }
    return out
  })

  const recentError = computed(() => {
    const latest = errors.value[0]
    const now = snapshot.value ? Date.parse(snapshot.value.generatedAt) : 0
    return !!latest && now - Date.parse(latest.at) < RECENT_ERROR_MS
  })

  return { snapshot, services, errors, states, link, loading, unavailable, error, lastReadAt, recentError, read }
}
