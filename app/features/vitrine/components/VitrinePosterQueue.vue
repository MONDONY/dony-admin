<script setup lang="ts">
import StateBlock from '@/components/ui/StateBlock.vue'
import { posterName, sentAgoLabel } from '@/features/vitrine/types/index'
import type { AdminVitrinePosterRow } from '@/features/vitrine/types/index'

/** File des affiches à vérifier : vignette, nom et depuis quand, les plus anciennes d'abord. */
withDefaults(defineProps<{
  posters: AdminVitrinePosterRow[]
  loading: boolean
  error?: string | null
  /** Affiche ouverte à droite. */
  selectedId?: string | null
  now?: number
}>(), { error: null, selectedId: null, now: undefined })
const emit = defineEmits<{ select: [id: string]; retry: [] }>()

const rowClass = (selected: boolean) => ['flex w-full items-center gap-3 rounded-btn border px-3 py-2.5 text-left transition-[background-color,border-color,scale] active:scale-[0.99]',
  selected ? 'border-primary bg-primary/5' : 'border-transparent hover:bg-surface-elevated']
</script>

<template>
  <div class="flex min-h-0 flex-col">
    <ul v-if="posters.length" class="flex flex-col gap-1.5 overflow-y-auto p-3" data-test="vitrine-queue">
      <li v-for="p in posters" :key="p.id" :data-test="`vitrine-row-${p.id}`" :data-selected="selectedId === p.id ? 'true' : undefined">
        <button
          type="button" :data-test="`vitrine-open-${p.id}`" :aria-current="selectedId === p.id ? 'true' : undefined"
          :aria-label="`Ouvrir l’affiche de ${posterName(p)}`"
          :class="rowClass(selectedId === p.id)"
          @click="emit('select', p.id)"
        >
          <img
            :src="p.imageUrl" alt="" loading="lazy"
            class="h-14 w-14 shrink-0 rounded-btn object-cover outline outline-1 -outline-offset-1 outline-black/10"
          >
          <span class="min-w-0">
            <span class="block truncate text-sm font-semibold">{{ posterName(p) }}</span>
            <span v-if="sentAgoLabel(p.submittedAt, now)" class="block truncate text-xs tabular-nums text-text-muted">{{ sentAgoLabel(p.submittedAt, now) }}</span>
          </span>
        </button>
      </li>
    </ul>
    <StateBlock :loading="loading" :error="error" :empty="posters.length === 0" empty-label="Aucune affiche à vérifier" empty-test="vitrine-empty" @retry="emit('retry')" />
  </div>
</template>
