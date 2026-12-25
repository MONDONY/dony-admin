<script setup lang="ts">
import { computed, ref } from 'vue'
import { TriangleAlert } from 'lucide-vue-next'
import TabBar from '@/components/ui/TabBar.vue'
import CityView from './CityView.vue'
import ServiceSheet from './ServiceSheet.vue'
import ServiceList from './ServiceList.vue'
import ErrorList from './ErrorList.vue'
import { useSupervision } from '@/features/supervision/composables/useSupervision'
import { formatTime } from '@/features/supervision/lib/serviceTexts'
import type { NodeId } from '@/features/supervision/lib/cityNodes'
import type { LinkState, ServiceId } from '@/features/supervision/types/index'

const city = ref<InstanceType<typeof CityView> | null>(null)
const sheet = ref<InstanceType<typeof ServiceSheet> | null>(null)
const selected = ref<NodeId>('SERVER')
const tab = ref<'services' | 'errors'>('services')

const { snapshot, services, errors, states, link, loading, unavailable, error, lastReadAt, recentError } =
  useSupervision(activity => city.value?.drive(activity))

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
  { id: 'services' as const, label: 'Services' },
  { id: 'errors' as const, label: 'Erreurs', count: errors.value.length, alert: true },
])

function select(id: NodeId, move = false) {
  selected.value = id
  if (id === 'TOWER') tab.value = 'errors'
  if (!move) return
  city.value?.focus(id)
  // Sur un petit écran la fiche est au-dessus de la liste : la montrer après le choix.
  sheet.value?.$el?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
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
        <template v-if="lastReadAt">Lu à {{ formatTime(lastReadAt.toISOString()) }}. </template>Une camionnette est un appel réel ; seules quelques-unes sont dessinées.
      </p>
    </div>
    <p v-if="banner" data-test="supervision-banner" role="alert" class="flex items-start gap-2 rounded-card bg-danger/10 p-4 text-sm font-semibold text-danger">
      <TriangleAlert class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{{ banner }}
    </p>
    <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div class="h-[56vh] min-h-[320px] lg:h-[calc(100vh-220px)] lg:min-h-[520px]">
        <CityView ref="city" :states="states" :selected="selected" :alarm="recentError" @select="select($event)" />
      </div>
      <div class="flex flex-col gap-4 lg:h-[max(520px,calc(100vh-220px))]">
        <ServiceSheet ref="sheet" class="scroll-mt-4 lg:max-h-[58%] lg:shrink-0 lg:overflow-y-auto" :node="selected" :state="states[selected]" :health="services[selected as ServiceId]" />
        <section class="flex min-h-0 flex-col rounded-card border border-border bg-surface p-4 lg:flex-1">
          <TabBar v-model="tab" :tabs="tabs" aria-label="Services et erreurs" test-prefix="supervision-tab" />
          <div class="mt-3 min-h-0 px-1 lg:flex-1 lg:overflow-y-auto">
            <ServiceList v-if="tab === 'services'" :states="states" :services="services" :selected="selected" @select="select($event, true)" />
            <ErrorList v-else :errors="errors" :since="snapshot?.startedAt ?? null" @select="selectService" />
          </div>
        </section>
      </div>
    </div>
  </div>
</template>
