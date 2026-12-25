<script setup lang="ts">
import { computed } from 'vue'
import { RotateCcw, X } from 'lucide-vue-next'
import ToneBadge from './ToneBadge.vue'
import { ORIGIN_LABELS, RESULT_HELP, RESULT_LABELS, RESULT_TONES, exchangeName } from '@/features/supervision/lib/exchangeTexts'
import { NODE_TEXTS, causeOf, formatDuration, formatTime } from '@/features/supervision/lib/serviceTexts'
import { stagesOf, type Stage } from '@/features/supervision/lib/exchangePath'
import type { Exchange } from '@/features/supervision/types/index'

/** Fiche d'un échange : son trajet étape par étape, et quoi vérifier s'il a mal fini. */
const props = defineProps<{ exchange: Exchange }>()
const emit = defineEmits<{ replay: []; close: [] }>()

const stages = computed(() => stagesOf(props.exchange))
const culprit = computed(() => stages.value.find(s => s.failed))

function detail(s: Stage): string {
  if (s.deduced) return 'déduit'
  if (s.node === 'SERVER') return formatDuration(props.exchange.durationMs)
  if (!s.step) return s.node === 'DATABASE' ? `${props.exchange.sqlCount} ${props.exchange.sqlCount > 1 ? 'requêtes' : 'requête'}` : ''
  const times = s.step.calls > 1 ? `${s.step.calls} fois, ` : ''
  // La base en échec n'a pas de durée mesurée : afficher « 0 ms » ferait croire à une réponse rapide.
  return s.node === 'DATABASE' ? 'sans réponse' : times + formatDuration(s.step.durationMs)
}
</script>

<template>
  <section class="rounded-card border border-border bg-surface p-4" data-test="exchange-sheet" aria-live="polite">
    <div class="flex items-start justify-between gap-2">
      <ToneBadge :tone="RESULT_TONES[exchange.result]" :label="RESULT_LABELS[exchange.result]" />
      <div class="-mr-2 -mt-2 flex">
        <button type="button" data-test="exchange-replay" aria-label="Rejouer le trajet" title="Rejouer le trajet" class="grid h-10 w-10 place-items-center rounded-[10px] hover:bg-surface-elevated" @click="emit('replay')"><RotateCcw class="h-4 w-4" aria-hidden="true" /></button>
        <button type="button" data-test="exchange-close" aria-label="Fermer la fiche" title="Fermer la fiche" class="grid h-10 w-10 place-items-center rounded-[10px] hover:bg-surface-elevated" @click="emit('close')"><X class="h-4 w-4" aria-hidden="true" /></button>
      </div>
    </div>
    <h2 class="mt-1 break-words font-display text-xl font-extrabold leading-tight text-balance">{{ exchangeName(exchange) }}</h2>
    <p class="mt-1 text-sm text-text-muted text-pretty">{{ RESULT_HELP[exchange.result] }}</p>

    <div v-if="culprit" data-test="exchange-advice" class="mt-3 rounded-btn bg-surface-elevated p-3 text-sm">
      <p><b>Où ça casse :</b> {{ NODE_TEXTS[culprit.node].name }}. <template v-if="culprit.step?.code">{{ causeOf({ service: culprit.step.service, code: culprit.step.code }) }}</template></p>
      <p class="mt-1.5"><b>À vérifier :</b> {{ NODE_TEXTS[culprit.node].check }}</p>
    </div>

    <ol class="mt-3">
      <li
        v-for="(s, i) in stages" :key="i" :data-test="`exchange-stage-${s.node}`"
        class="relative flex items-baseline gap-3 pb-3 pl-6 text-sm last:pb-0"
      >
        <span v-if="i < stages.length - 1" class="absolute bottom-0 left-[5px] top-3 border-l-2" :class="s.deduced ? 'border-dashed border-text-subtle' : 'border-primary'" aria-hidden="true" />
        <span class="absolute left-0 top-1 h-3 w-3 rounded-full border-2" :class="s.failed ? 'border-danger bg-danger' : s.deduced ? 'border-text-subtle bg-surface' : 'border-primary bg-primary'" aria-hidden="true" />
        <span class="min-w-0 flex-1" :class="s.failed ? 'font-bold text-danger' : 'font-semibold'">{{ NODE_TEXTS[s.node].name }}<span v-if="s.step?.deferred" class="font-normal text-text-muted">, après la réponse</span></span>
        <span class="whitespace-nowrap text-xs tabular-nums text-text-muted">{{ detail(s) }}</span>
      </li>
    </ol>

    <dl class="mt-3 text-sm [&>div]:flex [&>div]:justify-between [&>div]:gap-4 [&>div]:border-t [&>div]:border-border [&>div]:py-2 [&_dd]:min-w-0 [&_dd]:break-words [&_dd]:text-right [&_dd]:font-semibold [&_dt]:shrink-0 [&_dt]:text-text-muted">
      <div><dt>Départ</dt><dd>{{ ORIGIN_LABELS[exchange.origin] }}</dd></div>
      <div><dt>Heure</dt><dd class="tabular-nums">{{ formatTime(exchange.at) }}</dd></div>
      <div><dt>Appel</dt><dd>{{ exchange.method }} {{ exchange.route }}, réponse {{ exchange.httpStatus }}</dd></div>
      <div v-if="exchange.requestId"><dt>Numéro</dt><dd class="select-all">{{ exchange.requestId }}</dd></div>
    </dl>
  </section>
</template>
