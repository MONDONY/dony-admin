<script setup lang="ts">
import { computed, ref } from 'vue'
import { Pause, Play, X } from 'lucide-vue-next'
import ToneBadge from './ToneBadge.vue'
import { RESULT_LABELS, RESULT_TONES, exchangeName } from '@/features/supervision/lib/exchangeTexts'
import { formatDuration, formatMoment, formatTime } from '@/features/supervision/lib/serviceTexts'
import type { Exchange } from '@/features/supervision/types/index'

const props = defineProps<{
  exchanges: Exchange[]
  selected: number | null
  everything: boolean
  frozen: boolean
  waiting: number
  /** Service filtré : seuls ses échanges sont là. */
  serviceName?: string | null
  /** Période passée : rien n'arrive, donc rien à figer. */
  past?: boolean
  /** Seulement les échecs : « Actions » ou « Tout » n'y change rien. */
  failuresOnly?: boolean
  emptyLabel?: string
  /** Le serveur a une page de plus. */
  hasMore?: boolean
  /** Montrer la liste par morceaux : là où elle défile avec la page, 500 lignes seraient sans fin. */
  pageSize?: number
}>()
const emit = defineEmits<{ select: [exchange: Exchange]; 'update:everything': [value: boolean]; freeze: []; clearService: []; more: [] }>()

const pages = ref(1)
const shown = computed(() => (props.pageSize ? props.exchanges.slice(0, props.pageSize * pages.value) : props.exchanges))

function showMore() {
  if (shown.value.length < props.exchanges.length) pages.value++
  else emit('more')
}

const VIEWS = [{ all: false, label: 'Actions' }, { all: true, label: 'Tout' }]
</script>

<template>
  <div>
    <div v-if="!failuresOnly" class="mb-2 flex items-center gap-2">
      <div class="flex rounded-btn bg-surface-elevated p-0.5" role="group" aria-label="Échanges à montrer">
        <button
          v-for="v in VIEWS" :key="v.label" type="button" :data-test="`exchanges-${v.all ? 'all' : 'actions'}`" :aria-pressed="everything === v.all"
          class="min-h-9 rounded-[12px] px-3 text-sm font-semibold transition-[background-color]"
          :class="everything === v.all ? 'bg-surface shadow-sm' : 'text-text-muted'"
          @click="emit('update:everything', v.all)"
        >{{ v.label }}</button>
      </div>
      <button
        v-if="!past" type="button" data-test="exchanges-freeze" :aria-pressed="frozen"
        class="ml-auto inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-btn px-3 text-sm font-semibold transition-[background-color] hover:bg-surface-elevated"
        @click="emit('freeze')"
      >
        <component :is="frozen ? Play : Pause" class="h-4 w-4" aria-hidden="true" />{{ frozen ? (waiting ? `Reprendre (${waiting})` : 'Reprendre') : 'Figer' }}
      </button>
    </div>
    <button v-if="serviceName" type="button" data-test="exchanges-clear-service" class="mb-2 inline-flex min-h-9 items-center gap-1.5 rounded-full bg-primary/10 px-3 text-sm font-semibold text-primary" @click="emit('clearService')">
      {{ serviceName }}<X class="h-4 w-4" aria-hidden="true" /><span class="sr-only">Retirer ce filtre</span>
    </button>
    <p v-if="exchanges.length === 0" data-test="exchanges-empty" class="px-2 py-6 text-center text-sm text-text-muted text-pretty">
      {{ emptyLabel ?? 'Aucun échange depuis le démarrage du serveur. Le prochain apparaîtra ici.' }}
    </p>
    <ul v-else class="-mx-1">
      <li v-for="e in shown" :key="e.id">
        <button
          type="button" :data-test="`exchange-row-${e.id}`" :aria-pressed="selected === e.id"
          class="flex min-h-11 w-full items-center gap-3 rounded-[10px] px-2 py-1.5 text-left transition-[background-color] hover:bg-surface-elevated"
          :class="selected === e.id && 'bg-surface-elevated'"
          @click="emit('select', e)"
        >
          <span class="min-w-0 flex-1 text-sm leading-tight">
            <b class="block break-words font-semibold">{{ exchangeName(e) }}</b>
            <span class="text-xs tabular-nums text-text-muted">{{ past ? formatMoment(Date.parse(e.at)) : formatTime(e.at) }}, {{ formatDuration(e.durationMs) }}</span>
          </span>
          <ToneBadge :tone="RESULT_TONES[e.result]" :label="RESULT_LABELS[e.result]" />
        </button>
      </li>
    </ul>
    <button
      v-if="shown.length < exchanges.length || hasMore" type="button" data-test="exchanges-more"
      class="mt-2 min-h-11 w-full rounded-btn bg-surface-elevated text-sm font-semibold"
      @click="showMore"
    >Voir plus</button>
  </div>
</template>
