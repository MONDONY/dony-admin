import { computed, onMounted, ref, shallowRef, watch, type Ref } from 'vue'
import { supervisionService } from '@/features/supervision/services/supervisionService'
import { extractProblemMessage } from '@/lib/problemDetail'
import { presetPeriod, type PastPeriod } from '@/features/supervision/lib/period'
import type { Exchange, ServiceId, ServiceUsage, UsagePage } from '@/features/supervision/types/index'

export interface HistoryFilter { service: ServiceId | null; everything: boolean; failed: boolean }

/** Comptages et échanges enregistrés de la période choisie. Rien n'est lu tant qu'on est en direct. */
export function useHistory(period: Ref<PastPeriod | null>, filter: Ref<HistoryFilter>) {
  /** Serveur sans historique (404) : la page reste en direct. Null : on ne sait pas encore. */
  const supported: Ref<boolean | null> = ref(null)
  const usage = shallowRef<UsagePage | null>(null)
  const exchanges = shallowRef<Exchange[]>([])
  const next = ref<string | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)

  /** Change à chaque demande : une réponse en retard ne remplace pas une période choisie depuis. */
  let usageRound = 0
  let listRound = 0

  const is404 = (e: unknown) => ((e as { status?: number })?.status ?? (e as { statusCode?: number })?.statusCode) === 404

  async function loadUsage(p: PastPeriod) {
    const mine = ++usageRound
    try {
      const page = await supervisionService.usage(p.from, p.to)
      if (mine !== usageRound) return
      supported.value = true
      usage.value = page
      error.value = null
    } catch (e) {
      if (mine !== usageRound) return
      if (is404(e)) supported.value = false
      else error.value = extractProblemMessage(e, 'Impossible de lire l’historique')
    }
  }

  async function loadExchanges(more = false) {
    const p = period.value
    if (!p) return
    const mine = ++listRound
    loading.value = true
    if (!more) {
      exchanges.value = []
      next.value = null
    }
    try {
      const page = await supervisionService.history({ from: p.from, to: p.to, ...filter.value, cursor: more ? next.value : null })
      if (mine !== listRound) return
      exchanges.value = more ? [...exchanges.value, ...page.exchanges] : page.exchanges
      next.value = page.next
      error.value = null
    } catch (e) {
      if (mine === listRound) error.value = extractProblemMessage(e, 'Impossible de lire l’historique')
    } finally {
      if (mine === listRound) loading.value = false
    }
  }

  // Au départ, une lecture courte dit si le serveur garde un historique : sinon, pas de barre de période.
  onMounted(async () => {
    if (!period.value) await loadUsage(presetPeriod('1h'))
  })
  watch(period, (p) => {
    usage.value = null
    if (p) void loadUsage(p)
    void loadExchanges()
  })
  watch(() => Object.values(filter.value).join(), () => { void loadExchanges() })

  const byService = computed<Partial<Record<ServiceId, ServiceUsage>>>(() =>
    Object.fromEntries((usage.value?.services ?? []).map(s => [s.service, s])))
  /** Début de l'historique, quand la période demandée commence avant lui. */
  const startsAt = computed(() => {
    const since = usage.value?.since
    return period.value && since && Date.parse(since) > period.value.from.getTime() + 60_000 ? since : null
  })
  const pending = computed(() => usage.value !== null && !usage.value.available)

  return { supported, usage, byService, exchanges, next, loading, error, startsAt, pending, more: () => loadExchanges(true) }
}
