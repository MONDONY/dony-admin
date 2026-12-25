<script setup lang="ts">
import { ref } from 'vue'
import { NODE_TEXTS, causeOf, formatTime } from '@/features/supervision/lib/serviceTexts'
import type { ServiceError, ServiceId } from '@/features/supervision/types/index'

defineProps<{ errors: ServiceError[]; since: string | null }>()
const emit = defineEmits<{ select: [service: ServiceId] }>()

/** Une seule erreur dépliée à la fois : la liste reste courte à lire. */
const open = ref<number | null>(null)
function toggle(e: ServiceError) {
  open.value = open.value === e.id ? null : e.id
  if (open.value !== null) emit('select', e.service)
}
</script>

<template>
  <p v-if="errors.length === 0" data-test="errors-empty" class="px-2 py-6 text-center text-sm text-text-muted text-pretty">
    Aucune erreur depuis le démarrage du serveur{{ since ? ` (${formatTime(since)})` : '' }}.
  </p>
  <ul v-else class="-mx-1">
    <li v-for="e in errors" :key="e.id">
      <button
        type="button" :data-test="`error-row-${e.id}`" :aria-expanded="open === e.id"
        class="flex min-h-11 w-full items-start gap-3 rounded-[10px] px-2 py-2 text-left transition-[background-color] hover:bg-surface-elevated"
        @click="toggle(e)"
      >
        <span class="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-danger" aria-hidden="true" />
        <span class="min-w-0 flex-1 text-sm leading-snug">
          <b class="block font-semibold">{{ NODE_TEXTS[e.service].name }}</b>
          <span class="text-text-muted">{{ causeOf(e) }}</span>
        </span>
        <span class="text-xs tabular-nums text-text-muted">{{ formatTime(e.at) }}</span>
      </button>
      <dl
        v-if="open === e.id" :data-test="`error-detail-${e.id}`"
        class="mx-2 mb-2 rounded-btn bg-surface-elevated p-3 text-sm [&_dd]:mb-2 [&_dd]:break-words [&_dd]:font-semibold [&_dt]:text-text-muted"
      >
        <dt>Pour l’utilisateur</dt><dd>{{ NODE_TEXTS[e.service].impact }}</dd>
        <dt>À vérifier</dt><dd>{{ NODE_TEXTS[e.service].check }}</dd>
        <template v-if="e.route"><dt>Appel</dt><dd>{{ e.method }} {{ e.route }} (réponse {{ e.httpStatus }})</dd></template>
        <dt>Code</dt><dd>{{ e.code }}</dd>
        <template v-if="e.requestId"><dt>Numéro de requête</dt><dd class="select-all">{{ e.requestId }}</dd></template>
      </dl>
    </li>
  </ul>
</template>
