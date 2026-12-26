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
import { useSupervision } from '@/features/supervision/composables/useSupervision'
import { useExchanges } from '@/features/supervision/composables/useExchanges'
import { legsOf } from '@/features/supervision/lib/exchangePath'
import { activityLabel, isAction } from '@/features/supervision/lib/exchangeTexts'
import { formatTime } from '@/features/supervision/lib/serviceTexts'
import type { NodeId } from '@/features/supervision/lib/cityNodes'
import type { Exchange, LinkState, ServiceId } from '@/features/supervision/types/index'

/** `compact` : app mobile. Une colonne qui défile avec la page, et pas de fiche tant que rien n'est choisi. */
const props = withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })

const city = ref<InstanceType<typeof CityView> | null>(null)
const sheet = ref<HTMLElement | null>(null)
const selected = ref<NodeId | null>(props.compact ? null : 'SERVER')
const tab = ref<'exchanges' | 'services' | 'errors'>('services')

const { snapshot, services, errors, states, link, loading, unavailable, error, lastReadAt, recentError } =
  useSupervision((activity) => {
    // Appels regroupés : seulement avec un serveur qui ne sait pas encore raconter chaque échange.
    if (supported.value === false) city.value?.drive(activity)
  })

/** Échanges reçus ensemble : leurs camionnettes partent l'une après l'autre, comme ils sont arrivés. */
const SPREAD_SECONDS = 0.5
/** Ouvrir un écran de l'app fait une rafale de lectures : quelques camionnettes suffisent à la montrer. */
const MAX_READINGS_DRAWN = 6
const { exchanges, everything, supported, isFrozen, waiting, toggleFreeze, latest, lastAt } = useExchanges((fresh) => {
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
const current = computed(() => (chosen.value ? latest(chosen.value.id) ?? chosen.value : null))
watch(current, (e, before) => city.value?.highlight(e ? legsOf(e) : [], !!e && e.id !== before?.id))
function selectExchange(e: Exchange) {
  if (props.compact) selected.value = null
  chosen.value = e
  replay()
  showSheet()
}
function replay() { if (current.value) city.value?.travel(legsOf(current.value)) }

const LINK_MESSAGES: Record<Exclude<LinkState, 'OK'>, string> = {
  UNREACHABLE: 'Impossible de joindre Yadony depuis cette page. Vérifiez votre connexion, puis l’entrée du serveur.',
  SERVER_DOWN: 'Le serveur Yadony ne répond pas. S’il redémarre après un déploiement, attendez une minute.',
  DATABASE_DOWN: 'La base de données ne répond pas. Rien ne peut être lu ni enregistré.',
}
const banner = computed(() => (link.value === 'OK' ? error.value : LINK_MESSAGES[link.value]))
const troubled = computed(() => Object.values(states.value).filter(s => s === 'DOWN').length)
const summary = computed(() => {
  if (loading.value) return 'Lecture en cours…'
  if (troubled.value > 0) return troubled.value === 1 ? '1 service en panne' : `${troubled.value} services en panne`
  return 'Aucun service en panne'
})
const tabs = computed(() => [
  ...(supported.value ? [{ id: 'exchanges' as const, label: 'Échanges' }] : []),
  { id: 'services' as const, label: 'Services' },
  { id: 'errors' as const, label: 'Erreurs', count: errors.value.length, alert: true },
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
      <p class="font-display text-lg font-extrabold" :class="troubled > 0 && 'text-danger'" data-test="supervision-summary" role="status">{{ summary }}</p>
      <p class="text-sm tabular-nums text-text-muted">
        <template v-if="lastReadAt">Lu à {{ formatTime(lastReadAt.toISOString()) }}. </template><span v-if="activity" data-test="supervision-activity">{{ `${activity} ` }}</span><template v-if="!compact">{{ supported ? 'Une camionnette est un échange réel ; les plus pâles sont des lectures d’écran.' : 'Une camionnette est un appel réel ; seules quelques-unes sont dessinées.' }}</template>
      </p>
    </div>
    <p v-if="banner" data-test="supervision-banner" role="alert" class="flex items-start gap-2 rounded-card bg-danger/10 p-4 text-sm font-semibold text-danger">
      <TriangleAlert class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{{ banner }}
    </p>
    <div class="grid gap-4" :class="!compact && 'lg:grid-cols-[minmax(0,1fr)_340px]'">
      <div :class="compact ? 'h-[34vh] min-h-[240px]' : 'h-[56vh] min-h-[320px] lg:h-[calc(100vh-220px)] lg:min-h-[520px]'">
        <CityView ref="city" :states="states" :selected="current ? null : selected" :alarm="recentError" @select="select($event)" />
      </div>
      <div class="flex min-w-0 flex-col gap-4" :class="!compact && 'lg:h-[max(520px,calc(100vh-220px))]'">
        <div v-show="current || selected" ref="sheet" class="scroll-mt-4 rounded-card" :class="!compact && 'lg:max-h-[58%] lg:shrink-0 lg:overflow-y-auto'">
          <ExchangeSheet v-if="current" :exchange="current" @replay="replay" @close="chosen = null" />
          <ServiceSheet v-else-if="selected" :node="selected" :state="states[selected]" :health="services[selected as ServiceId]" />
        </div>
        <section class="flex min-h-0 flex-col rounded-card border border-border bg-surface" :class="compact ? 'p-3' : 'p-4 lg:flex-1'">
          <TabBar v-model="tab" :tabs="tabs" aria-label="Échanges, services et erreurs" test-prefix="supervision-tab" />
          <div class="mt-3 min-h-0 px-1" :class="!compact && 'lg:flex-1 lg:overflow-y-auto'">
            <ExchangeList
              v-if="tab === 'exchanges'" v-model:everything="everything" :exchanges="exchanges" :selected="current?.id ?? null"
              :frozen="isFrozen" :waiting="waiting" :page-size="compact ? 30 : undefined" @select="selectExchange" @freeze="toggleFreeze"
            />
            <ServiceList v-else-if="tab === 'services'" :states="states" :services="services" :selected="selected" @select="select($event, true)" />
            <ErrorList v-else :errors="errors" :since="snapshot?.startedAt ?? null" @select="selectService" />
          </div>
        </section>
      </div>
    </div>
  </div>
</template>
