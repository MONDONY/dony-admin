<script setup lang="ts">
import StateBlock from '@/components/ui/StateBlock.vue'
import { computed } from 'vue'
import UserTableRow from './UserTableRow.vue'
import type { AdminUserListItem } from '@/features/users/types/index'

/**
 * `selectable` ajoute une colonne de cases à cocher et le badge « Testeur » (mode recette,
 * staging et ADMIN_MANAGE seulement). Sans lui, le tableau reste celui de toujours.
 */
const props = withDefaults(defineProps<{
  users: AdminUserListItem[]
  loading: boolean
  /** Échec du chargement : montré à la place du « Aucun utilisateur » trompeur. */
  error?: string | null
  selectable?: boolean
  selectedIds?: ReadonlySet<string>
}>(), { selectable: false, selectedIds: () => new Set<string>(), error: null })
const emit = defineEmits<{ select: [id: string]; toggle: [id: string]; 'toggle-page': [ids: string[]]; retry: [] }>()

/** Colonne présente seulement si le serveur donne les soldes (droit PAYMENT_VIEW, back à jour). */
const showBalance = computed(() => props.users.some((u) => u.walletBalances != null))

const pageIds = computed(() => props.users.map((u) => u.id))
const selectedOnPage = computed(() => pageIds.value.filter((id) => props.selectedIds.has(id)).length)
const allOnPage = computed(() => pageIds.value.length > 0 && selectedOnPage.value === pageIds.value.length)
const someOnPage = computed(() => selectedOnPage.value > 0 && !allOnPage.value)
</script>

<template>
  <div class="rounded-card border border-border bg-surface overflow-x-auto">
    <table class="w-full">
      <thead class="bg-surface-elevated text-left text-xs uppercase text-text-muted">
        <tr>
          <th v-if="selectable" class="w-10 pl-4 pr-0 py-2">
            <label class="relative flex size-4 items-center justify-center before:absolute before:-inset-3 before:content-['']">
              <input
                type="checkbox" data-test="select-page"
                class="size-4 cursor-pointer accent-primary"
                :checked="allOnPage" :indeterminate="someOnPage" :disabled="pageIds.length === 0"
                aria-label="Sélectionner tous les utilisateurs de la page"
                @change="emit('toggle-page', pageIds)"
              >
            </label>
          </th>
          <th class="px-4 py-2 font-medium">Nom</th>
          <th v-if="showBalance" data-test="head-balance" class="px-4 py-2 font-medium text-right">Solde</th>
          <th class="px-4 py-2 font-medium">Email</th>
          <th class="px-4 py-2 font-medium">Téléphone</th>
          <th class="px-4 py-2 font-medium">Ville</th>
          <th class="px-4 py-2 font-medium">Statut</th>
          <th class="px-4 py-2 font-medium">KYC</th>
          <th class="px-4 py-2 font-medium">Note</th>
        </tr>
      </thead>
      <tbody>
        <UserTableRow
          v-for="u in users" :key="u.id" :user="u" :show-balance="showBalance"
          :selectable="selectable" :selected="selectedIds.has(u.id)"
          @select="(id) => emit('select', id)" @toggle="(id) => emit('toggle', id)"
        />
      </tbody>
    </table>
    <StateBlock :loading="loading" :error="error" :empty="users.length === 0" empty-label="Aucun utilisateur" @retry="emit('retry')" />
  </div>
</template>
