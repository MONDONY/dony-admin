<script setup lang="ts">
import { onMounted, ref, watchEffect } from 'vue'
import { useExports } from '@/features/exports/composables/useExports'
import { useAuthStore } from '@/stores/auth'
import { EXPORT_DATE_KIND, EXPORT_STATUS_OPTIONS, type ExportType } from '@/features/exports/types/index'

/**
 * Barre d'export d'une liste : statut, période et « Exporter en CSV ». Absente sans EXPORT_RUN.
 * Les filtres sont propres à l'export (ceux de la liste ne s'y appliquent pas).
 */
const props = defineProps<{ type: ExportType }>()

const auth = useAuthStore()
const { isLoading, error, filters, run } = useExports()
watchEffect(() => { filters.type = props.type })

// Évalué au montage : la session n'existe pas au rendu serveur, un `v-if` direct sur
// `auth.can()` ferait diverger l'hydratation.
const allowed = ref(false)
onMounted(() => { allowed.value = auth.can('EXPORT_RUN') })

const statusOptions = () => EXPORT_STATUS_OPTIONS[props.type] ?? []
const dateKind = () => EXPORT_DATE_KIND[props.type] ?? 'Du'
const field = 'min-h-10 rounded-btn border border-border bg-bg px-2 text-sm'
</script>

<template>
  <div v-if="allowed" class="flex flex-col items-end gap-1">
    <div class="flex flex-wrap items-end justify-end gap-2">
      <label v-if="statusOptions().length" class="flex flex-col text-xs text-text-muted">Statut
        <select v-model="filters.status" :data-test="`export-status-${type}`" :class="[field, 'mt-1 text-text']">
          <option v-for="o in statusOptions()" :key="o.label" :value="o.value">{{ o.label }}</option>
        </select>
      </label>
      <label class="flex flex-col text-xs text-text-muted">{{ dateKind() }} du
        <input v-model="filters.from" type="date" :data-test="`export-from-${type}`" :class="[field, 'mt-1 text-text']">
      </label>
      <label class="flex flex-col text-xs text-text-muted">au
        <input v-model="filters.to" type="date" :data-test="`export-to-${type}`" :class="[field, 'mt-1 text-text']">
      </label>
      <button
        type="button" :data-test="`export-csv-${type}`" :disabled="isLoading"
        class="inline-flex min-h-10 items-center whitespace-nowrap rounded-btn border border-border px-3 text-sm transition-[background-color,transform] hover:bg-surface-elevated active:scale-[0.96] disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
        @click="run()"
      >{{ isLoading ? 'Export…' : 'Exporter en CSV' }}</button>
    </div>
    <p v-if="error" :data-test="`export-csv-error-${type}`" role="alert" class="text-xs text-danger">{{ error }}</p>
  </div>
</template>
