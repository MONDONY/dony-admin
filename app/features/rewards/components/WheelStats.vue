<script setup lang="ts">
import { formatAmount } from '@/features/commission-grid/utils/grid'
import { formatMonthFr } from '@/features/rewards/lib/formatMonth'
import { MOMENT_META } from '@/features/rewards/lib/wheelLabels'
import type { WheelStats } from '@/features/rewards/types/wheel'

/**
 * Suivi de la roue dans « Budget et suivi » : joueurs, séries, gains, codes, affichages par moment
 * et paires de comptes à vérifier (colis livrés en boucle entre les deux mêmes personnes).
 */
defineProps<{ stats: WheelStats | null; error: string | null }>()

const eur = (n: number) => formatAmount(n, 'EUR')
const momentLabel = (m: string) => (MOMENT_META as Record<string, { label: string }>)[m]?.label ?? m
</script>

<template>
  <section v-if="stats || error" class="flex flex-col gap-4" data-test="wheel-stats">
    <p v-if="error" data-test="wheel-stats-error" role="alert" class="rounded-btn border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">{{ error }}</p>
    <template v-if="stats">
      <p class="text-sm font-medium text-text-muted" data-test="wheel-stats-month">Roue des récompenses, {{ formatMonthFr(stats.month) }}</p>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div data-test="wheel-stat-players" class="rounded-card border border-border bg-surface p-4">
          <p class="text-sm text-text-muted">Joueurs</p>
          <p class="font-display text-2xl font-semibold tabular-nums">{{ stats.players }}</p>
        </div>
        <div data-test="wheel-stat-spins" class="rounded-card border border-border bg-surface p-4">
          <p class="text-sm text-text-muted">Tours joués</p>
          <p class="font-display text-2xl font-semibold tabular-nums">{{ stats.spins }}</p>
          <p class="text-xs text-text-muted">{{ stats.wins }} {{ stats.wins > 1 ? 'gains' : 'gain' }}</p>
        </div>
        <div data-test="wheel-stat-codes" class="rounded-card border border-border bg-surface p-4">
          <p class="text-sm text-text-muted">Codes de la roue</p>
          <p class="font-display text-2xl font-semibold tabular-nums">{{ stats.codesIssued }}</p>
          <p class="text-xs text-text-muted">{{ stats.codesUsed }} {{ stats.codesUsed > 1 ? 'utilisés' : 'utilisé' }}</p>
        </div>
        <div data-test="wheel-stat-wallet" class="rounded-card border border-border bg-surface p-4">
          <p class="text-sm text-text-muted">Solde offert</p>
          <p class="font-display text-2xl font-semibold tabular-nums">{{ eur(stats.walletGrantedEur) }}</p>
        </div>
        <div data-test="wheel-stat-fees" class="rounded-card border border-border bg-surface p-4">
          <p class="text-sm text-text-muted">Frais offerts</p>
          <p class="font-display text-2xl font-semibold tabular-nums">{{ eur(stats.waivedFeesEur) }}</p>
        </div>
      </div>

      <div v-if="stats.moments.length" class="rounded-card border border-border bg-surface p-5" data-test="wheel-stat-moments">
        <h2 class="font-display text-base font-semibold">Affichages par moment</h2>
        <table class="mt-2 w-full text-sm">
          <thead class="text-left text-xs font-medium text-text-muted">
            <tr><th class="py-2">Moment</th><th class="py-2 text-right">Affichés</th><th class="py-2 text-right">Joués</th><th class="py-2 text-right">« Plus tard »</th></tr>
          </thead>
          <tbody>
            <tr v-for="m in stats.moments" :key="m.moment" class="border-t border-border" data-test="wheel-moment-row">
              <td class="py-2">{{ momentLabel(m.moment) }}</td>
              <td class="py-2 text-right tabular-nums">{{ m.shown }}</td>
              <td class="py-2 text-right tabular-nums">{{ m.played }}</td>
              <td class="py-2 text-right tabular-nums">{{ m.later }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="rounded-card border border-border bg-surface p-5" data-test="wheel-suspicious">
        <h2 class="font-display text-base font-semibold">Comptes signalés</h2>
        <p class="text-sm text-text-muted">Des colis livrés en boucle entre les deux mêmes personnes : à regarder avant de croire à un gain honnête.</p>
        <p v-if="!stats.suspicious.length" class="mt-2 text-sm text-text-muted" data-test="wheel-suspicious-empty">Aucune paire signalée ce mois-ci.</p>
        <ul v-else class="mt-2 divide-y divide-border text-sm">
          <li v-for="s in stats.suspicious" :key="`${s.userIdA}-${s.userIdB}`" class="flex flex-wrap items-center gap-x-4 gap-y-1 py-2" data-test="wheel-suspicious-row">
            <NuxtLink :to="`/users/${s.userIdA}`" class="text-primary hover:underline" data-test="wheel-suspicious-a">Compte A</NuxtLink>
            <NuxtLink :to="`/users/${s.userIdB}`" class="text-primary hover:underline" data-test="wheel-suspicious-b">Compte B</NuxtLink>
            <span class="tabular-nums text-text-muted">{{ s.deliveries }} livraisons entre eux</span>
          </li>
        </ul>
      </div>
    </template>
  </section>
</template>
