<script setup lang="ts">
import { computed, ref } from 'vue'
import PhotoViewer, { type PhotoViewerItem } from '@/components/ui/PhotoViewer.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import { countryName, formatDateTime, formatDay, formatKg } from '@/features/bids/lib/bidLabels'
import { shoppingAddressNote, shoppingCaptureNote, shoppingProblemLabel, shoppingStateMeta } from '@/features/bids/lib/bidShopping'
import type { AdminBidDetail, AdminBidShopping, AdminBidShoppingCapture } from '@/features/bids/types/index'
import { formatMajorAmount } from '@/features/finance/types/index'
import { safeHttpsUrl } from '@/lib/safeInput'

/**
 * Onglet Achat en ligne : ce que les deux parties voient de l'achat, pour aider un client sans lui
 * demander de captures. L'adresse et les captures ne viennent du back qu'avec USER_VIEW. Liens et
 * images sont saisis ou envoyés par des utilisateurs : `https:` seulement.
 */
const props = defineProps<{ bid: AdminBidDetail }>()
const emit = defineEmits<{ 'reload-bid': [] }>()

const s = computed<AdminBidShopping>(() => props.bid.shopping!)
const state = computed(() => shoppingStateMeta(s.value.state))
const items = computed(() => (s.value.items ?? []).map(i => ({
  ...i, link: safeHttpsUrl(i.productUrl), image: safeHttpsUrl(i.imageUrl),
  price: i.priceAmount == null ? null : formatMajorAmount(i.priceAmount, i.priceCurrency),
})))
const orders = computed(() => (s.value.orders ?? []).map(o => ({
  ...o, tracking: safeHttpsUrl(o.trackingUrl), total: o.amount == null ? null : formatMajorAmount(o.amount, o.currency),
})))
const cartLink = computed(() => safeHttpsUrl(s.value.cartUrl))

const address = computed(() => {
  const a = s.value.addressStatus === 'VISIBLE' ? s.value.address : null
  if (!a) return null
  return [a.recipientName, a.street, a.extra, [a.postalCode, a.city].filter(Boolean).join(' '), countryName(a.country), a.phone && `Pour le livreur : ${a.phone}`].filter(Boolean) as string[]
})

const reception = computed(() => s.value.reception ?? null)
/** Le back efface le motif dès qu'une réception conforme suit : un motif présent est un problème encore ouvert. */
const problem = computed(() => (reception.value?.problemReason ? reception.value : null))
const received = computed(() => {
  const at = formatDateTime(reception.value?.receivedAt)
  if (!at) return 'Pas encore reçu'
  return `${at}, ${formatKg(reception.value?.weightKg) ?? 'non pesé'}`
})
const deferral = computed(() => s.value.deferral ?? null)
/** Colis terminé : le back garde le report tel quel, on en parle au passé. */
const ended = computed(() => s.value.state === 'CLOSED')
const stray = computed(() => s.value.stray ?? null)

// ---- Photos et captures : une série par bloc, ouvertes dans la visionneuse ----
function series(urls: (string | null | undefined)[] | null | undefined, caption: string): PhotoViewerItem[] {
  return (urls ?? []).map(safeHttpsUrl).filter((u): u is string => u !== null).map(url => ({ url, caption }))
}
const captureUrl = (c: AdminBidShoppingCapture | null | undefined) => (c?.status === 'AVAILABLE' ? c.url : null)
const groups = computed<Record<string, PhotoViewerItem[]>>(() => ({
  // Sans date : les photos d'un problème levé restent, à côté de celles de la réception conforme.
  reception: series(reception.value?.photoUrls, 'À la réception'),
  stray: series(stray.value?.photoUrls, `Carton arrivé · ${formatDateTime(stray.value?.arrivedAt) ?? '—'}`),
  cart: series([captureUrl(s.value.cartCapture)], 'Capture du panier'),
  ...Object.fromEntries(orders.value.map(o => [`order-${o.id}`, series([captureUrl(o.capture)], 'Capture de la commande')])),
}))
const shown = (group: string) => groups.value[group] ?? []

const viewer = ref<{ group: string; index: number } | null>(null)
/** Relue à chaque rendu : une fiche rechargée renouvelle les URL signées sans fermer la visionneuse. */
const viewerItems = computed(() => (viewer.value ? shown(viewer.value.group) : null))
const returnFocusTo = ref<HTMLElement | null>(null)
/** URL signées expirées : la fiche est relue, la visionneuse reste sur la photo affichée. */
function reloadPhotos(index: number) {
  if (viewer.value) viewer.value = { ...viewer.value, index }
  emit('reload-bid')
}
function openViewer(group: string, index: number, e: MouseEvent) {
  returnFocusTo.value = e.currentTarget instanceof HTMLElement ? e.currentTarget : null
  viewer.value = { group, index }
}

const card = 'rounded-card border border-border bg-surface p-4'
const link = 'inline-flex min-h-10 items-center font-medium text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary'
const thumb = 'h-20 w-20 overflow-hidden rounded-xs transition-transform focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary active:scale-[0.96] motion-reduce:active:scale-100'
const picture = 'h-full w-full object-cover outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10'
</script>

<template>
  <div class="flex flex-col gap-4 text-sm">
    <!-- Problème : en tête, c'est ce que le support doit traiter. -->
    <section v-if="problem" data-test="shopping-problem" class="rounded-card border border-danger/40 bg-danger/10 p-4" aria-labelledby="shopping-problem-title">
      <h3 id="shopping-problem-title" class="font-semibold text-danger text-balance">Problème signalé : {{ shoppingProblemLabel(problem.problemReason!) }}</h3>
      <p v-if="problem.problemComment" class="mt-1 break-words text-pretty">« {{ problem.problemComment }} »</p>
      <p class="mt-1 text-xs text-text-muted tabular-nums">Par le voyageur, {{ formatDateTime(problem.receivedAt) ?? '—' }}</p>
      <div v-if="shown('reception').length" class="mt-3 flex flex-wrap gap-2">
        <button v-for="(p, i) in shown('reception')" :key="i" type="button" data-test="shopping-photo" :class="thumb" :aria-label="`Agrandir la photo ${i + 1}`" @click="openViewer('reception', i, $event)">
          <img :src="p.url" alt="" loading="lazy" :class="picture">
        </button>
      </div>
      <p v-else-if="problem.photosPurged" data-test="shopping-received-photos" class="mt-2 text-xs text-text-muted">Photos effacées après la durée de conservation.</p>
    </section>

    <section :class="card" aria-labelledby="shopping-order-title">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 id="shopping-order-title" class="font-semibold">Commande</h3>
        <StatusBadge v-bind="state" data-test="shopping-state" />
      </div>
      <dl class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div><dt class="text-text-muted">Boutique</dt><dd class="break-words" data-test="shopping-merchant">{{ s.merchantName || 'Non précisée' }}</dd></div>
        <div>
          <dt class="text-text-muted">Capture du panier</dt>
          <dd data-test="shopping-cart-capture">
            <button v-if="shown('cart').length" type="button" :class="link" @click="openViewer('cart', 0, $event)">Voir la capture</button>
            <template v-else>{{ shoppingCaptureNote(s.cartCapture) }}</template>
          </dd>
        </div>
        <div v-if="cartLink"><dt class="text-text-muted">Panier</dt><dd><a :href="cartLink" target="_blank" rel="noopener noreferrer" data-test="shopping-cart-link" :class="link">Ouvrir le lien</a></dd></div>
      </dl>

      <h4 class="mb-2 mt-4 font-medium">Articles</h4>
      <p v-if="items.length === 0" data-test="shopping-no-item" class="text-text-muted">Aucun article détaillé.</p>
      <ul v-else class="flex flex-col gap-3">
        <li v-for="i in items" :key="i.id" data-test="shopping-item" class="flex items-center gap-3">
          <img v-if="i.image" :src="i.image" alt="" loading="lazy" class="h-12 w-12 shrink-0 rounded-xs object-cover outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10">
          <div class="min-w-0 flex-1">
            <p class="break-words font-medium">{{ i.name }}<span v-if="i.quantity > 1" class="tabular-nums"> × {{ i.quantity }}</span></p>
            <p v-if="i.options" class="break-words text-xs text-text-muted">{{ i.options }}</p>
          </div>
          <div class="shrink-0 text-right">
            <p v-if="i.price" class="tabular-nums">{{ i.price }}<template v-if="i.quantity > 1"> l’unité</template></p>
            <a v-if="i.link" :href="i.link" target="_blank" rel="noopener noreferrer" :class="link">Voir l’article</a>
          </div>
        </li>
      </ul>

      <h4 class="mb-2 mt-4 font-medium">{{ orders.length > 1 ? 'Commandes passées' : 'Commande passée' }}</h4>
      <p v-if="orders.length === 0" data-test="shopping-no-order" class="text-text-muted">Aucune commande enregistrée.</p>
      <div v-else class="divide-y divide-border">
        <dl v-for="o in orders" :key="o.id" data-test="shopping-order" class="grid grid-cols-1 gap-3 py-3 first:pt-0 last:pb-0 sm:grid-cols-2">
          <div><dt class="text-text-muted">Numéro</dt><dd class="break-all" :class="{ 'font-mono text-xs': o.orderNumber }">{{ o.orderNumber || 'Numéro pas donné' }}</dd></div>
          <div><dt class="text-text-muted">Montant</dt><dd class="tabular-nums">{{ o.total ?? 'Non renseigné' }}</dd></div>
          <div><dt class="text-text-muted">Enregistrée le</dt><dd class="tabular-nums">{{ formatDateTime(o.orderedAt) ?? '—' }}</dd></div>
          <div><dt class="text-text-muted">Livraison annoncée</dt><dd class="tabular-nums">{{ formatDay(o.expectedDeliveryDate) ?? 'Non renseignée' }}</dd></div>
          <div>
            <dt class="text-text-muted">Capture</dt>
            <dd data-test="shopping-order-capture">
              <button v-if="shown(`order-${o.id}`).length" type="button" :class="link" @click="openViewer(`order-${o.id}`, 0, $event)">Voir la capture</button>
              <template v-else>{{ shoppingCaptureNote(o.capture) }}</template>
            </dd>
          </div>
          <div v-if="o.tracking"><dt class="text-text-muted">Suivi de la boutique</dt><dd><a :href="o.tracking" target="_blank" rel="noopener noreferrer" data-test="shopping-order-tracking" :class="link">Ouvrir le suivi</a></dd></div>
          <div v-else-if="o.trackingMasked"><dt class="text-text-muted">Suivi de la boutique</dt><dd data-test="shopping-order-tracking-masked">Joint, réservé aux admins qui consultent les fiches utilisateur.</dd></div>
        </dl>
      </div>
    </section>

    <section :class="card" aria-labelledby="shopping-reception-title">
      <h3 id="shopping-reception-title" class="mb-3 font-semibold">Réception chez le voyageur</h3>
      <dl class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div class="sm:col-span-2">
          <dt class="text-text-muted">Adresse</dt>
          <dd data-test="shopping-address" class="break-words text-pretty">
            <template v-if="address"><span v-for="(line, i) in address" :key="i" class="block">{{ line }}</span></template>
            <template v-else>{{ shoppingAddressNote(s.addressStatus) }}</template>
          </dd>
        </div>
        <div><dt class="text-text-muted">Accord du voyageur</dt><dd class="tabular-nums" data-test="shopping-consent">{{ formatDateTime(s.consentAt) ?? 'Pas encore' }}</dd></div>
        <div><dt class="text-text-muted">Adresse vue par l’expéditeur</dt><dd class="tabular-nums" data-test="shopping-address-revealed">{{ formatDateTime(s.addressRevealedAt) ?? 'Pas encore' }}</dd></div>
        <div><dt class="text-text-muted">Attendu chez le voyageur</dt><dd class="tabular-nums" data-test="shopping-expected">{{ formatDay(s.expectedDeliveryDate) ?? 'Non renseignée' }}</dd></div>
        <div><dt class="text-text-muted">Reçu</dt><dd class="tabular-nums" data-test="shopping-received">{{ received }}</dd></div>
      </dl>
      <template v-if="reception && !problem">
        <div v-if="shown('reception').length" class="mt-3 flex flex-wrap gap-2">
          <button v-for="(p, i) in shown('reception')" :key="i" type="button" data-test="shopping-photo" :class="thumb" :aria-label="`Agrandir la photo ${i + 1}`" @click="openViewer('reception', i, $event)">
            <img :src="p.url" alt="" loading="lazy" :class="picture">
          </button>
        </div>
        <p v-else-if="reception.photosPurged" data-test="shopping-received-photos" class="mt-3 text-xs text-text-muted">Photos effacées après la durée de conservation.</p>
      </template>
    </section>

    <section v-if="deferral" :class="card" data-test="shopping-deferral" aria-labelledby="shopping-deferral-title">
      <h3 id="shopping-deferral-title" class="mb-1 font-semibold">Report</h3>
      <p class="text-pretty tabular-nums">
        <template v-if="!deferral.deferredAt">Ajouté à un autre voyage.</template>
        <template v-else>{{ ended ? 'Était resté' : 'Resté' }} à quai depuis le {{ formatDateTime(deferral.deferredAt) ?? '—' }}.</template>
        <template v-if="deferral.count > 1">Reporté {{ deferral.count }} fois.</template>
      </p>
      <p v-if="deferral.waitChosenAt" class="text-text-muted text-pretty tabular-nums">
        L’expéditeur {{ ended ? 'avait choisi d’attendre' : 'attend' }} le prochain voyage ({{ formatDateTime(deferral.waitChosenAt) ?? '—' }}).
      </p>
    </section>

    <section v-if="stray" data-test="shopping-stray" class="rounded-card border border-warning/30 bg-warning/5 p-4" aria-labelledby="shopping-stray-title">
      <h3 id="shopping-stray-title" class="mb-1 font-semibold text-balance">Achat chez le voyageur, colis terminé</h3>
      <p class="text-pretty tabular-nums">Signalé le {{ formatDateTime(stray.arrivedAt) ?? '—' }} : l’achat ne partira plus avec ce colis.</p>
      <p v-if="stray.comment" class="mt-1 break-words text-pretty">« {{ stray.comment }} »</p>
      <div v-if="shown('stray').length" class="mt-3 flex flex-wrap gap-2">
        <button v-for="(p, i) in shown('stray')" :key="i" type="button" data-test="shopping-photo" :class="thumb" :aria-label="`Agrandir la photo ${i + 1}`" @click="openViewer('stray', i, $event)">
          <img :src="p.url" alt="" loading="lazy" :class="picture">
        </button>
      </div>
      <p v-else-if="stray.photosPurged" class="mt-2 text-xs text-text-muted">Photos effacées après la durée de conservation.</p>
    </section>

    <Teleport to="body">
      <PhotoViewer
        :items="viewerItems" :start-index="viewer?.index ?? 0" :return-focus-to="returnFocusTo" title="Achat en ligne" alt="Photo ou capture de l’achat"
        @close="viewer = null" @reload="reloadPhotos"
      />
    </Teleport>
  </div>
</template>
