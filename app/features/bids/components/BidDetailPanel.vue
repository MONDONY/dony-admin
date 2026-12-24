<script setup lang="ts">
import { useEscapeClose } from '@/composables/useEscapeClose'
import { computed, nextTick, ref, watch } from 'vue'
import TabBar, { type TabItem } from '@/components/ui/TabBar.vue'
import BidShoppingTab from './BidShoppingTab.vue'
import BidTrackingTab from './BidTrackingTab.vue'
import BidMoneyTab from './BidMoneyTab.vue'
import BidIncidentsTab from './BidIncidentsTab.vue'
import BidChatTab from './BidChatTab.vue'
import BidDrawerHeader from './BidDrawerHeader.vue'
import BidAlertBanner from './BidAlertBanner.vue'
import BidStepper from './BidStepper.vue'
import BidPartiesRow from './BidPartiesRow.vue'
import BidActionsMenu from './BidActionsMenu.vue'
import BidSummaryTab, { type BidIdentifierRow } from './BidSummaryTab.vue'
import StartSupportConversationDialog from '@/features/support/components/StartSupportConversationDialog.vue'
import BidCancelDialog from './BidCancelDialog.vue'
import BidDisputeDialog from './BidDisputeDialog.vue'
import BidStatusDialog from './BidStatusDialog.vue'
import { useBidAdminActions } from '@/features/bids/composables/useBidAdminActions'
import { cancelMoneyEffect, disputeMoneyEffect, parcelWithTraveler, statusChangeMoneyEffect, statusChangeOptions } from '@/features/bids/lib/bidActions'
import type { AdminBidCancelReason, AdminDisputeReason, AdminForcedBidStatus, DisputeParty } from '@/features/bids/lib/bidActions'
import type { AdminBidDetail, AdminBidTimeline } from '@/features/bids/types/index'
import { placeLabel } from '@/features/bids/lib/bidLabels'
import { useAuthStore } from '@/stores/auth'

export type BidDrawerTab = 'summary' | 'shopping' | 'tracking' | 'money' | 'chat' | 'incidents'

const props = defineProps<{
  bid: AdminBidDetail
  timeline: AdminBidTimeline | null
  open: boolean
  timelineLoading?: boolean
  timelineError?: string | null
  /** Onglet affiché ; inconnu ou masqué : Résumé. */
  section?: BidDrawerTab | string
}>()
const emit = defineEmits<{
  close: []
  /** Onglet Annonces, filtré sur l'annonce du colis. */
  'show-announcement': [announcementId: string]
  /** Onglet Colis, filtré sur les colis du même trajet. */
  'show-trip-bids': [announcementId: string]
  /** Resynchronisation Stripe faite : la fiche est à relire. */
  resynced: []
  /** Colis annulé ou litige ouvert : la fiche est à relire. */
  changed: []
  /** Onglet choisi par l'admin. */
  'update:section': [section: BidDrawerTab]
}>()
/** Le tiroir est lui-même un dialogue modal : sa racine permet à Échap de le fermer (A-R8). */
const drawer = ref<HTMLElement | null>(null)
useEscapeClose(() => emit('close'), () => props.open, () => drawer.value)
const auth = useAuthStore()

/** Ancien back (sans les champs de la fiche détaillée) : sections en « non disponible ». */
const legacy = computed(() => props.bid.trip === undefined && props.bid.money === undefined && props.bid.links === undefined)
const trip = computed(() => props.bid.trip ?? null)
const money = computed(() => props.bid.money ?? null)
const links = computed(() => props.bid.links ?? null)

const title = computed(() => {
  const t = trip.value
  if (t && (t.departureCity || t.arrivalCity)) return `${t.departureCity ?? '?'} → ${t.arrivalCity ?? '?'}`
  return props.bid.corridor || 'Colis'
})
const countries = computed(() => {
  const t = trip.value
  if (!t || (!t.departureCountryCode && !t.arrivalCountryCode)) return null
  return `${placeLabel(null, t.departureCountryCode)} → ${placeLabel(null, t.arrivalCountryCode)}`
})

// ---- Onglets ----
const chatCount = ref<number | null>(null)
const tabs = computed<TabItem<BidDrawerTab>[]>(() => {
  const out: TabItem<BidDrawerTab>[] = [
    { id: 'summary', label: 'Résumé' },
    // Absent d'un colis ordinaire, et d'un back qui ne connaît pas encore ce bloc.
    ...(props.bid.shopping ? [{ id: 'shopping' as const, label: 'Achat en ligne' }] : []),
    { id: 'tracking', label: 'Suivi' },
    { id: 'money', label: 'Argent' },
  ]
  // Pastille : seulement une fois les messages chargés (à l'ouverture de l'onglet).
  if (auth.can('MODERATION_VIEW') && links.value?.conversationId) out.push({ id: 'chat', label: 'Échanges', count: chatCount.value ?? undefined })
  // `null` : pas le droit DISPUTE_VIEW ; `undefined` : ancien back. Dans les deux cas, pas d'onglet.
  const inc = props.bid.incidents
  if (inc != null && auth.can('DISPUTE_VIEW')) {
    const count = inc.disputes.filter(d => d.status === 'OPEN').length + inc.cancellations.length
    out.push({ id: 'incidents', label: 'Incidents', count, alert: true })
  }
  return out
})
const requested = ref<string>(props.section ?? 'summary')
watch(() => props.section, (s) => { requested.value = s ?? 'summary' })
const active = computed<BidDrawerTab>(() => tabs.value.find(t => t.id === requested.value)?.id ?? 'summary')
// Onglet demandé indisponible (inconnu, masqué par un droit) : l'onglet affiché est renvoyé, l'URL suit.
watch([requested, active], ([wanted, shown]) => {
  if (wanted === shown) return
  requested.value = shown
  emit('update:section', shown)
}, { immediate: true })
function selectTab(id: BidDrawerTab) {
  requested.value = id
  emit('update:section', id)
}

const supportRecipient = ref<{ id: string; name: string } | null>(null)
watch(supportRecipient, (now, before) => { if (before && !now) refocusActions() })

// ---- Annuler le colis / Ouvrir un litige (super-admin) ----
const actions = useBidAdminActions()
const dialog = ref<'cancel' | 'dispute' | 'status' | null>(null)
const actionsMenu = ref<{ focus: () => void } | null>(null)
/** Modale fermée (annuler, litige, écrire) : le focus revient sur « Actions », jamais sur <body>. */
function refocusActions() { void nextTick(() => actionsMenu.value?.focus()) }
watch(dialog, (now, before) => { if (before && !now) refocusActions() })

const statusMoneyEffects = computed(() => Object.fromEntries(
  (['', 'HANDED_OVER', 'IN_TRANSIT', 'ARRIVED', 'COMPLETED'] as const).map(t => [t, statusChangeMoneyEffect(props.bid, t)])))

function openDialog(kind: 'cancel' | 'dispute' | 'status') {
  actions.reset()
  dialog.value = kind
}
function closeDialog() {
  if (!actions.busy.value) dialog.value = null
}
async function confirmCancel(reason: AdminBidCancelReason, note: string) {
  if (await actions.cancel(props.bid.id, reason, note)) { dialog.value = null; emit('changed') }
}
async function confirmStatus(status: AdminForcedBidStatus, reason: string) {
  if (await actions.changeStatus(props.bid.id, status, reason)) { dialog.value = null; emit('changed') }
}
async function confirmDispute(party: DisputeParty, reason: AdminDisputeReason, description: string) {
  if (await actions.openDispute(props.bid.id, party, reason, description)) { dialog.value = null; emit('changed') }
}

const copied = ref<string | null>(null)
watch(() => props.bid.id, () => {
  copied.value = null; supportRecipient.value = null; dialog.value = null; actions.reset(); chatCount.value = null
  const reset = props.section ?? 'summary'
  if (requested.value !== reset) { requested.value = reset; emit('update:section', active.value) }
})
async function copy(key: string, value: string) {
  try { await navigator.clipboard.writeText(value); copied.value = key } catch { copied.value = null }
}
const identifiers = computed(() => {
  const rows: BidIdentifierRow[] = [{ key: 'bid', label: 'Colis', value: props.bid.id }]
  if (props.bid.trackingNumber) rows.push({ key: 'tracking', label: 'N° de suivi', value: props.bid.trackingNumber })
  if (props.bid.announcementId) rows.push({ key: 'announcement', label: 'Annonce', value: props.bid.announcementId })
  if (money.value?.paymentId) rows.push({ key: 'payment', label: 'Paiement', value: money.value.paymentId })
  if (links.value?.negotiationThreadId) rows.push({ key: 'thread', label: 'Fil de négociation', value: links.value.negotiationThreadId })
  if (links.value?.conversationId) rows.push({ key: 'conversation', label: 'Conversation', value: links.value.conversationId })
  return rows
})
const allIdentifiers = computed(() => identifiers.value.map(r => `${r.label} : ${r.value}`).join('\n'))
</script>

<template>
  <div v-if="open" class="fixed inset-0 z-40 flex justify-end bg-black/30" @click.self="emit('close')">
    <aside
      ref="drawer"
      class="flex h-full w-full max-w-2xl flex-col overflow-y-auto border-l border-border bg-surface"
      role="dialog" aria-modal="true" aria-labelledby="bid-detail-title" data-test="bid-detail"
    >
      <BidDrawerHeader :bid="bid" :title="title" :countries="countries" :copied="copied" @copy="copy('tracking', $event)" @close="emit('close')">
        <template #actions>
          <BidActionsMenu
            ref="actionsMenu"
            :bid="bid" :copied="copied" :identifiers-text="allIdentifiers" :busy="actions.busy.value"
            :cancel-unavailable="actions.cancelUnavailable.value" :dispute-unavailable="actions.disputeUnavailable.value" :status-unavailable="actions.statusUnavailable.value"
            @copy="copy" @open-dialog="openDialog"
          />
        </template>
      </BidDrawerHeader>

      <div class="flex flex-1 flex-col gap-4 px-4 py-5 sm:px-6">
        <!-- Résultat d'un geste : hors de l'en-tête collant pour ne pas manger sa hauteur. -->
        <div v-if="actions.success.value || (actions.error.value && !dialog)" class="flex flex-col gap-2" data-test="bid-action-messages">
          <p v-if="actions.success.value" role="status" data-test="action-success" class="rounded-btn border border-success/40 bg-success/10 px-3 py-2 text-sm text-pretty">{{ actions.success.value }}</p>
          <p v-if="actions.error.value && !dialog" role="alert" data-test="action-error" class="rounded-btn border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger text-pretty">{{ actions.error.value }}</p>
        </div>
        <p
          v-if="legacy" data-test="bid-legacy"
          class="rounded-card border border-warning/30 bg-warning/5 px-4 py-3 text-sm text-pretty"
        >Le serveur n’envoie pas encore le détail du trajet, des personnes et du paiement : ces informations arriveront avec sa prochaine mise à jour.</p>
        <BidAlertBanner :bid="bid" />
        <BidStepper :bid="bid" />
        <BidPartiesRow :bid="bid" @contact="supportRecipient = $event" />

        <div>
          <TabBar
            variant="underline" test-prefix="bid-tab" id-prefix="bid-tab" aria-label="Sections de la fiche colis"
            :tabs="tabs" :model-value="active" @update:model-value="selectTab"
          />
          <div :id="`bid-panel-${active}`" role="region" :aria-labelledby="`bid-tab-${active}`" class="pt-5" :data-test="`bid-panel-${active}`">
            <BidSummaryTab
              v-if="active === 'summary'" :bid="bid" :identifiers="identifiers" :copied="copied" :legacy="legacy"
              @show-announcement="emit('show-announcement', $event)" @show-trip-bids="emit('show-trip-bids', $event)" @copy="copy"
            />

            <BidShoppingTab v-else-if="active === 'shopping'" :bid="bid" @reload-bid="emit('resynced')" />

            <BidTrackingTab
              v-else-if="active === 'tracking'" :bid="bid" :timeline="timeline" :loading="timelineLoading" :error="timelineError"
              @reload-bid="emit('resynced')"
            />
            <BidMoneyTab v-else-if="active === 'money'" :bid="bid" @resynced="emit('resynced')" />
            <BidIncidentsTab v-else-if="active === 'incidents'" :bid="bid" />

            <BidChatTab
              v-else-if="links?.conversationId" :key="links.conversationId" :conversation-id="links.conversationId"
              @loaded="chatCount = $event"
            />
          </div>
        </div>

        <div class="mt-auto pt-2">
          <button
            type="button" data-test="bid-close"
            class="inline-flex min-h-10 items-center rounded-btn border border-border px-4 text-sm transition-[background-color,transform] hover:bg-surface-elevated focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary active:scale-[0.96] motion-reduce:active:scale-100"
            @click="emit('close')"
          >Fermer</button>
        </div>
      </div>

      <BidCancelDialog
        :open="dialog === 'cancel'" :money-effect="cancelMoneyEffect(bid)" :with-traveler="parcelWithTraveler(bid)"
        :busy="actions.busy.value" :error="actions.error.value"
        @confirm="confirmCancel" @cancel="closeDialog"
      />
      <BidStatusDialog
        :open="dialog === 'status'" :options="statusChangeOptions(bid)"
        :money-effects="statusMoneyEffects"
        :busy="actions.busy.value" :error="actions.error.value"
        @confirm="confirmStatus" @cancel="closeDialog"
      />
      <BidDisputeDialog
        :open="dialog === 'dispute'" :money-effect="disputeMoneyEffect(bid)"
        :sender-name="bid.sender?.name ?? bid.senderName" :traveler-name="bid.traveler?.name ?? bid.travelerName"
        :busy="actions.busy.value" :error="actions.error.value"
        @confirm="confirmDispute" @cancel="closeDialog"
      />
      <StartSupportConversationDialog
        :open="supportRecipient !== null" :recipient="supportRecipient"
        @close="supportRecipient = null" @sent="supportRecipient = null"
      />
    </aside>
  </div>
</template>
