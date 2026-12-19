<script setup lang="ts">
import { onMounted, ref, watchEffect } from 'vue'
import { useExports } from '@/features/exports/composables/useExports'
import { useAuthStore } from '@/stores/auth'
import type { ExportType } from '@/features/exports/types/index'

/**
 * Bouton « Exporter en CSV » d'une liste : télécharge l'export complet du type donné
 * (toute la période, sans les filtres de la liste), comme la page Exports. Absent sans EXPORT_RUN.
 */
const props = defineProps<{ type: ExportType }>()

const auth = useAuthStore()
const { isLoading, error, filters, run } = useExports()
watchEffect(() => { filters.type = props.type })

// Évalué au montage : la session n'existe pas au rendu serveur, un `v-if` direct sur
// `auth.can()` ferait diverger l'hydratation.
const allowed = ref(false)
onMounted(() => { allowed.value = auth.can('EXPORT_RUN') })
</script>

<template>
  <div v-if="allowed" class="flex flex-col items-end gap-1">
    <button
      type="button" :data-test="`export-csv-${type}`" :disabled="isLoading"
      class="inline-flex min-h-10 items-center whitespace-nowrap rounded-btn border border-border px-3 text-sm transition-[background-color,transform] hover:bg-surface-elevated active:scale-[0.96] disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      @click="run()"
    >{{ isLoading ? 'Export…' : 'Exporter en CSV' }}</button>
    <p v-if="error" :data-test="`export-csv-error-${type}`" role="alert" class="text-xs text-danger">{{ error }}</p>
  </div>
</template>
