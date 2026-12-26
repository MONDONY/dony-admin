<script setup lang="ts">
import { computed } from 'vue'
import StateBadge from './StateBadge.vue'
import { textOf, causeOf, formatCount, formatDuration, formatTime } from '@/features/supervision/lib/serviceTexts'
import type { NodeId } from '@/features/supervision/lib/cityNodes'
import type { ServiceHealth, ServiceId, ServiceState, ServiceUsage } from '@/features/supervision/types/index'

/** Fiche du bâtiment choisi : ce qu'il fait, comment il va, et quoi vérifier s'il va mal. */
const props = defineProps<{
  node: NodeId
  state?: ServiceState
  health?: ServiceHealth
  /** Sollicitations sur la période choisie ; remplace les chiffres du direct. */
  usage?: ServiceUsage
  /** Faux quand le serveur ne raconte pas les échanges, ou pour un bâtiment qui n'est pas un service. */
  browsable?: boolean
}>()
const emit = defineEmits<{ browse: [] }>()

const text = computed(() => textOf(props.node))
const troubled = computed(() => props.state === 'DOWN' || props.state === 'UNSTABLE')
const lastFailure = computed(() => props.health?.lastFailureCode
  ? { cause: causeOf({ service: props.node as ServiceId, code: props.health.lastFailureCode }), code: props.health.lastFailureCode, at: props.health.lastFailureAt }
  : null)
/** La base n'est suivie que par ses vérifications : elle n'a pas de volume sur 15 minutes. */
const hasVolume = computed(() => !!props.health && props.node !== 'DATABASE')
</script>

<template>
  <section class="rounded-card border border-border bg-surface p-4" data-test="service-sheet" aria-live="polite">
    <StateBadge v-if="state" :state="state" />
    <h2 class="mt-2 font-display text-xl font-extrabold leading-tight text-balance">{{ text.name }}</h2>
    <p class="mt-1 text-sm text-text-muted text-pretty">{{ text.role }}</p>
    <div v-if="troubled && text.impact" data-test="sheet-advice" class="mt-3 rounded-btn bg-surface-elevated p-3 text-sm">
      <p><b>Pour l’utilisateur :</b> {{ text.impact }}</p>
      <p class="mt-1.5"><b>À vérifier :</b> {{ text.check }}</p>
    </div>
    <dl v-if="usage" data-test="sheet-usage" class="mt-3 text-sm [&>div]:flex [&>div]:justify-between [&>div]:gap-4 [&>div]:border-t [&>div]:border-border [&>div]:py-2 [&_dd]:font-semibold [&_dd]:tabular-nums [&_dt]:text-text-muted">
      <div><dt>{{ node === 'DATABASE' ? 'Requêtes' : 'Appels' }} sur la période</dt><dd>{{ formatCount(usage.calls) }}</dd></div>
      <div><dt>Échecs</dt><dd :class="usage.failures > 0 && 'text-danger'">{{ formatCount(usage.failures) }}</dd></div>
      <div v-if="usage.averageMs != null"><dt>Temps de réponse moyen</dt><dd>{{ formatDuration(usage.averageMs) }}</dd></div>
    </dl>
    <dl v-else-if="health" class="mt-3 text-sm [&>div]:flex [&>div]:justify-between [&>div]:gap-4 [&>div]:border-t [&>div]:border-border [&>div]:py-2 [&_dd]:text-right [&_dd]:font-semibold [&_dd]:tabular-nums [&_dt]:shrink-0 [&_dt]:text-text-muted">
      <template v-if="hasVolume">
        <div><dt>Appels en 15 min</dt><dd data-test="sheet-calls">{{ health.recentCalls }}</dd></div>
        <div><dt>Échecs en 15 min</dt><dd :class="health.recentFailures > 0 && 'text-danger'" data-test="sheet-failures">{{ health.recentFailures }}</dd></div>
      </template>
      <div><dt>Temps de réponse</dt><dd>{{ formatDuration(health.averageMs) }}</dd></div>
      <div><dt>Dernière mesure</dt><dd>{{ formatTime(health.lastCallAt) }}</dd></div>
      <div v-if="lastFailure"><dt>Dernier échec</dt><dd data-test="sheet-last-failure">{{ formatTime(lastFailure.at) }}<br>{{ lastFailure.cause }} ({{ lastFailure.code }})</dd></div>
    </dl>
    <button v-if="browsable" type="button" data-test="sheet-browse" class="mt-3 min-h-11 w-full rounded-btn bg-surface-elevated text-sm font-semibold transition-[background-color] hover:bg-border" @click="emit('browse')">Voir ses échanges</button>
  </section>
</template>
