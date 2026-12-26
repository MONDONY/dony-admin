<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { TriangleAlert } from 'lucide-vue-next'
import TabBar from '@/components/ui/TabBar.vue'
import CityView from './CityView.vue'
import ServiceSheet from './ServiceSheet.vue'
import ServiceList from './ServiceList.vue'
import ErrorList from './ErrorList.vue'
import ExchangeList from './ExchangeList.vue'
import ExchangeSheet from './ExchangeSheet.vue'
import PeriodBar from './PeriodBar.vue'
import ReplayBar from './ReplayBar.vue'
import UsageList from './UsageList.vue'
import { useSupervision } from '@/features/supervision/composables/useSupervision'
import { useExchanges } from '@/features/supervision/composables/useExchanges'
import { useHistory } from '@/features/supervision/composables/useHistory'
import { useReplay } from '@/features/supervision/composables/useReplay'
import { legsOf, servicesOf } from '@/features/supervision/lib/exchangePath'
import { activityLabel, isAction } from '@/features/supervision/lib/exchangeTexts'
import { MAX_REPLAY_MS, presetPeriod, READINGS_KEPT_MS, type PastPeriod } from '@/features/supervision/lib/period'
import { formatCount, formatMoment, formatTime, SERVICE_ORDER, textOf } from '@/features/supervision/lib/serviceTexts'
import type { NodeId } from '@/features/supervision/lib/cityNodes'
import type { Exchange, LinkState, ServiceId, ServiceUsage } from '@/features/supervision/types/index'

/** `compact` : app mobile. Une colonne qui défile avec la page, et pas de fiche tant que rien n'est choisi. */
const props = withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })

const city = ref<InstanceType<typeof CityView> | null>(null)
const sheet = ref<HTMLElement | null>(null)
const selected = ref<NodeId | null>(props.compact ? null : 'SERVER')
const tab = ref<'exchanges' | 'services' | 'errors'>('services')
/** Null : le direct. Le direct et le passé ne se mélangent jamais dans la ville. */
const period = ref<PastPeriod | null>(null)
/** Liste réduite aux échanges passés par ce service. */
const onlyService = ref<ServiceId | null>(null)

const { snapshot, services, errors, states, link, loading, unavailable, error, lastReadAt, recentError } =
  useSupervision((activity) => {
    // Appels regroupés : seulement avec un serveur qui ne sait pas encore raconter chaque échange.
    if (supported.value === false && !period.value) city.value?.drive(activity)
  })

/** Échanges reçus ensemble : leurs camionnettes partent l'une après l'autre, comme ils sont arrivés. */
const SPREAD_SECONDS = 0.5
/** Ouvrir un écran de l'app fait une rafale de lectures : quelques camionnettes suffisent à la montrer. */
const MAX_READINGS_DRAWN = 6
const { exchanges, everything, supported, isFrozen, waiting, toggleFreeze, latest, lastAt } = useExchanges((fresh) => {
  if (period.value) return
  let readings = 0
  fresh.filter(e => isAction(e) || ++readings <= MAX_READINGS_DRAWN)
    .forEach((e, i) => city.value?.travel(legsOf(e), i * SPREAD_SECONDS, !isAction(e)))
})
const activity = computed(() => (supported.value && snapshot.value && link.value === 'OK'
  ? activityLabel(lastAt.value, snapshot.value.generatedAt)
  : null))
watch(supported, (yes) => { if (yes) tab.value = 'exchanges' })

const chosen = ref<Exchange | null>(null)
/** Une notification partie après la réponse complète la fiche déjà ouverte. */
const current = computed(() => (chosen.value && !period.value ? latest(chosen.value.id) ?? chosen.value : chosen.value))
watch(current, (e, before) => city.value?.highlight(e ? legsOf(e) : [], !!e && e.id !== before?.id))
function selectExchange(e: Exchange) {
  if (props.compact) selected.value = null
  chosen.value = e
  // Regarder un échange de près : le reste du passé attend, sinon son trajet se perdrait dans la foule.
  if (period.value) {
    replay.pause()
    city.value?.clear()
  }
  drawAgain()
  showSheet()
}
function drawAgain() { if (current.value) city.value?.travel(legsOf(current.value)) }

const history = useHistory(period, computed(() => ({
  service: onlyService.value, everything: everything.value, failed: tab.value === 'errors',
})))
const REPLAY_SPREAD_SECONDS = 0.06
const replay = useReplay((played) => {
  played.forEach((e, i) => city.value?.travel(legsOf(e), i * REPLAY_SPREAD_SECONDS, !isAction(e)))
})
const replayable = computed(() => !!period.value && period.value.to.getTime() - period.value.from.getTime() <= MAX_REPLAY_MS)
watch(period, (p) => {
  chosen.value = null
  city.value?.clear()
  replay.open(p && replayable.value ? p : null)
})
function seek(ms: number) {
  chosen.value = null
  city.value?.clear()
  replay.seek(ms)
}
function toggleReplay() {
  if (replay.playing.value) return replay.pause()
  chosen.value = null
  // Les échanges traversent toute la ville : la caméra restée sur un bâtiment n'en montrerait rien.
  city.value?.highlight([], true)
  replay.play()
}

const pastSummary = computed(() => (period.value ? `Du ${formatMoment(period.value.from)} au ${formatMoment(period.value.to)}` : ''))
const pastTotal = computed(() => {
  const server = history.byService.value.SERVER
  if (!server) return history.usage.value ? 'Aucune demande reçue par le serveur.' : 'Lecture en cours…'
  return `${formatCount(server.calls)} ${server.calls > 1 ? 'demandes reçues' : 'demande reçue'} par le serveur, ${formatCount(server.failures)} ${server.failures > 1 ? 'échecs' : 'échec'}.`
})
/** Ce que l'historique ne peut pas dire : à lire avant de conclure « il ne s'est rien passé ». */
const pastNote = computed(() => {
  if (!period.value) return null
  if (history.pending.value) return 'L’historique n’est pas encore prêt sur le serveur. Réessayez dans une minute.'
  if (history.startsAt.value) return `L’historique commence le ${formatMoment(Date.parse(history.startsAt.value))}. Avant, rien n’était enregistré.`
  if (Date.now() - period.value.from.getTime() > READINGS_KEPT_MS + 3_600_000) return 'Au-delà de 7 jours, les lectures d’écran sont effacées. Les actions et les comptages restent complets.'
  return null
})
/** Les deux colonnes ont la hauteur de l'écran ; la barre de période en prend une part. */
const columnHeight = computed(() => (history.supported.value ? 'lg:h-[max(560px,calc(100vh-276px))]' : 'lg:h-[max(520px,calc(100vh-220px))]'))
const NO_USAGE = { calls: 0, failures: 0, averageMs: null, series: [] }
/** Firestore n'est vu que par des vérifications : pas de comptage à montrer. */
const selectedUsage = computed<ServiceUsage | undefined>(() => {
  const id = selected.value as ServiceId
  if (!period.value || !history.usage.value || !SERVICE_ORDER.includes(id) || id === 'MESSAGING') return undefined
  return history.byService.value[id] ?? { service: id, ...NO_USAGE }
})

const listed = computed(() => {
  if (period.value) return history.exchanges.value
  const id = onlyService.value
  return id ? exchanges.value.filter(e => servicesOf(e).includes(id)) : exchanges.value
})
const emptyLabel = computed(() => {
  if (!period.value) return onlyService.value ? 'Aucun échange récent avec ce service. Choisissez une période pour remonter plus loin.' : undefined
  if (history.loading.value) return 'Lecture en cours…'
  if (tab.value === 'errors') return 'Aucun échec sur cette période.'
  return everything.value ? 'Aucun échange sur cette période.' : 'Aucune action sur cette période. « Tout » montre aussi les lectures d’écran.'
})
/** Un service peut n'être appelé que par des lectures : le bouton montre donc tout. */
function browse() {
  onlyService.value = selected.value as ServiceId
  everything.value = true
  tab.value = 'exchanges'
}

const LINK_MESSAGES: Record<Exclude<LinkState, 'OK'>, string> = {
  UNREACHABLE: 'Impossible de joindre Yadony depuis cette page. Vérifiez votre connexion, puis l’entrée du serveur.',
  SERVER_DOWN: 'Le serveur Yadony ne répond pas. S’il redémarre après un déploiement, attendez une minute.',
  DATABASE_DOWN: 'La base de données ne répond pas. Rien ne peut être lu ni enregistré.',
}
const banner = computed(() => (link.value === 'OK' ? error.value ?? (period.value ? history.error.value : null) : LINK_MESSAGES[link.value]))
const troubled = computed(() => Object.values(states.value).filter(s => s === 'DOWN').length)
const summary = computed(() => {
  if (loading.value) return 'Lecture en cours…'
  if (troubled.value > 0) return troubled.value === 1 ? '1 service en panne' : `${troubled.value} services en panne`
  return 'Aucun service en panne'
})
const tabs = computed(() => [
  ...(supported.value ? [{ id: 'exchanges' as const, label: 'Échanges' }] : []),
  { id: 'services' as const, label: 'Services' },
  { id: 'errors' as const, label: 'Erreurs', count: period.value ? undefined : errors.value.length, alert: true },
])

function select(id: NodeId, move = false) {
  chosen.value = null
  // Sur un téléphone, retoucher le même bâtiment referme sa fiche et rend la place à la liste.
  if (props.compact && selected.value === id) {
    selected.value = null
    return
  }
  selected.value = id
  if (id === 'TOWER') tab.value = 'errors'
  if (!move) return
  city.value?.focus(id)
  showSheet()
}
/** Sur un petit écran la fiche est au-dessus de la liste : la montrer après le choix. */
function showSheet() {
  sheet.value?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
}
const selectService = (id: ServiceId) => select(id, true)
</script>

<template>
  <div v-if="unavailable" data-test="supervision-unavailable" class="rounded-card border border-border bg-surface p-8 text-center text-sm text-text-muted">
    Cette page sera disponible après la prochaine mise à jour du serveur.
  </div>
  <div v-else class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
      <p class="font-display text-lg font-extrabold tabular-nums" :class="!period && troubled > 0 && 'text-danger'" data-test="supervision-summary" role="status">{{ period ? pastSummary : summary }}</p>
      <p v-if="period" data-test="past-total" class="text-sm tabular-nums text-text-muted">{{ pastTotal }}</p>
      <p v-else class="text-sm tabular-nums text-text-muted">
        <template v-if="lastReadAt">Lu à {{ formatTime(lastReadAt.toISOString()) }}. </template><span v-if="activity" data-test="supervision-activity">{{ `${activity} ` }}</span><template v-if="!compact">{{ supported ? 'Chaque demande de l’app est réelle ; les camionnettes les plus pâles sont des lectures d’écran.' : 'Une camionnette est un appel réel ; seules quelques-unes sont dessinées.' }}</template>
      </p>
    </div>
    <PeriodBar v-if="history.supported.value" v-model="period" />
    <p v-if="pastNote" data-test="past-note" class="text-sm text-text-muted text-pretty">{{ pastNote }}</p>
    <p v-if="banner" data-test="supervision-banner" role="alert" class="flex items-start gap-2 rounded-card bg-danger/10 p-4 text-sm font-semibold text-danger">
      <TriangleAlert class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{{ banner }}
    </p>
    <div class="grid gap-4" :class="!compact && 'lg:grid-cols-[minmax(0,1fr)_340px]'">
      <div class="flex min-w-0 flex-col gap-3" :class="!compact && columnHeight">
        <div :class="compact ? 'h-[34vh] min-h-[240px]' : 'h-[56vh] min-h-[320px] lg:h-auto lg:flex-1'">
          <CityView ref="city" :states="period ? {} : states" :selected="current ? null : selected" :alarm="!period && recentError" @select="select($event)" />
        </div>
        <ReplayBar
          v-if="period && replayable" v-model:speed="replay.speed.value" v-model:skip-quiet="replay.skipQuiet.value" :from="period.from" :to="period.to"
          :position="replay.position.value" :progress="replay.progress.value" :playing="replay.playing.value" :loading="replay.loading.value"
          :partial="replay.partial.value" :error="replay.error.value" :series="history.byService.value.SERVER?.series ?? []"
          @toggle="toggleReplay" @seek="seek" @live="period = null"
        />
        <div v-else-if="period" data-test="replay-too-long" class="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface p-4">
          <p class="text-sm text-text-muted text-pretty">Le rejeu dans la ville se fait sur 24 h au plus. Choisissez un jour et une heure, ou :</p>
          <button type="button" data-test="replay-last-day" class="min-h-11 whitespace-nowrap rounded-btn bg-surface-elevated px-4 text-sm font-semibold hover:bg-border" @click="period = presetPeriod('24h')">Dernières 24 h</button>
        </div>
      </div>
      <div class="flex min-w-0 flex-col gap-4" :class="!compact && columnHeight">
        <div v-show="current || selected" ref="sheet" class="scroll-mt-4 rounded-card" :class="!compact && 'lg:max-h-[58%] lg:shrink-0 lg:overflow-y-auto'">
          <ExchangeSheet v-if="current" :exchange="current" @replay="drawAgain" @close="chosen = null" />
          <ServiceSheet
            v-else-if="selected" :node="selected" :state="period ? undefined : states[selected]" :health="period ? undefined : services[selected as ServiceId]"
            :usage="selectedUsage" :browsable="!!supported && SERVICE_ORDER.includes(selected as ServiceId)" @browse="browse"
          />
        </div>
        <section class="flex min-h-0 flex-col rounded-card border border-border bg-surface" :class="compact ? 'p-3' : 'p-4 lg:flex-1'">
          <TabBar v-model="tab" :tabs="tabs" aria-label="Échanges, services et erreurs" test-prefix="supervision-tab" />
          <div class="mt-3 min-h-0 px-1" :class="!compact && 'lg:flex-1 lg:overflow-y-auto'">
            <ExchangeList
              v-if="tab === 'exchanges' || (period && tab === 'errors')" v-model:everything="everything" :exchanges="listed" :selected="current?.id ?? null"
              :frozen="isFrozen" :waiting="waiting" :service-name="onlyService && textOf(onlyService).name" :past="!!period" :failures-only="tab === 'errors'"
              :empty-label="emptyLabel" :has-more="!!period && history.next.value !== null" :page-size="compact ? 30 : undefined"
              @select="selectExchange" @freeze="toggleFreeze" @clear-service="onlyService = null" @more="history.more"
            />
            <UsageList v-else-if="period && tab === 'services'" :usage="history.byService.value" :selected="selected" @select="select($event, true)" />
            <ServiceList v-else-if="tab === 'services'" :states="states" :services="services" :selected="selected" @select="select($event, true)" />
            <ErrorList v-else :errors="errors" :since="snapshot?.startedAt ?? null" @select="selectService" />
          </div>
        </section>
      </div>
    </div>
  </div>
</template>
