<script setup lang="ts">
import { computed } from 'vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import { userStatusMeta } from './userStatus'
import { userIdentityLabel } from '@/features/users/userIdentity'
import { formatAmount } from '@/features/finance/types/index'
import { balancesToShow } from '@/features/wallet/lib/balances'
import type { AdminUserListItem } from '@/features/users/types/index'
const props = withDefaults(defineProps<{ user: AdminUserListItem; selectable?: boolean; selected?: boolean; showBalance?: boolean }>(),
  { selectable: false, selected: false, showBalance: false })
const emit = defineEmits<{ select: [id: string]; toggle: [id: string] }>()
const fullName = (u: AdminUserListItem) => [u.firstName, u.lastName].filter(Boolean).join(' ') || '—'
const balances = computed(() => balancesToShow(props.user.walletBalances))
const identity = computed(() => userIdentityLabel(props.user))
</script>

<template>
  <tr
    :data-test="`row-${props.user.id}`"
    class="border-b border-border hover:bg-surface-elevated cursor-pointer transition-colors"
    :class="selectable && selected ? 'bg-primary/5' : ''"
    :aria-selected="selectable ? selected : undefined"
    @click="emit('select', props.user.id)"
  >
    <td v-if="selectable" class="w-10 pl-4 pr-0 py-3" @click.stop>
      <label class="relative flex size-4 items-center justify-center before:absolute before:-inset-3 before:content-['']">
        <input
          type="checkbox" :data-test="`select-${props.user.id}`"
          class="size-4 cursor-pointer accent-primary"
          :checked="selected"
          :aria-label="`Sélectionner ${fullName(props.user)}`"
          @change="emit('toggle', props.user.id)"
        >
      </label>
    </td>
    <td class="px-4 py-3 text-sm font-medium">
      <span class="inline-flex items-center gap-2">
        {{ fullName(props.user) }}
        <span
          v-if="selectable && props.user.recetteTester" data-test="recette-tester-badge"
          class="rounded-full bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning"
        >Testeur</span>
      </span>
    </td>
    <td v-if="showBalance" data-test="cell-balance" class="px-4 py-3 text-right text-sm tabular-nums whitespace-nowrap">
      <span v-if="balances.length === 0" class="text-text-muted" title="Aucun compte ouvert">—</span>
      <div v-for="b in balances" :key="b.currency" :class="b.amountCents === 0 ? 'text-text-muted' : 'font-medium'">{{ formatAmount(b.amountCents, b.currency) }}</div>
    </td>
    <td class="px-4 py-3 text-sm" data-test="cell-identity">
      <span
        :class="identity.isFallback
          ? 'font-mono text-xs text-text-muted'
          : 'text-text-muted'"
        :title="identity.isFallback ? props.user.id : undefined"
      >{{ identity.text }}</span>
    </td>
    <td class="px-4 py-3 text-sm text-text-muted tabular-nums">{{ props.user.phoneNumber }}</td>
    <td class="px-4 py-3 text-sm text-text-muted">{{ props.user.city ?? '—' }}</td>
    <td class="px-4 py-3"><StatusBadge v-bind="userStatusMeta(props.user.status)" /></td>
    <td data-test="cell-kyc" class="px-4 py-3 text-sm text-text-muted">
      {{ props.user.kycAbandoned && props.user.kycStatus === 'NOT_STARTED' ? 'Abandonné' : props.user.kycStatus }}
    </td>
    <td class="px-4 py-3 text-sm text-text-muted tabular-nums">{{ props.user.averageRating ?? '—' }}</td>
  </tr>
</template>
