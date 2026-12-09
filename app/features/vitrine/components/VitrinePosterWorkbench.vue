<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import KeyHint from '@/components/ui/KeyHint.vue'
import PaginationControls from '@/components/ui/PaginationControls.vue'
import VitrinePosterQueue from './VitrinePosterQueue.vue'
import VitrinePosterCase from './VitrinePosterCase.vue'
import { vitrineService } from '@/features/vitrine/services/vitrineService'
import { useGpProList } from '@/features/gp-pro/composables/useGpProList'
import { useVitrineDecision } from '@/features/vitrine/composables/useVitrineDecision'
import { useVitrinePendingStore } from '@/features/vitrine/composables/useVitrinePending'
import { useWorkbenchShortcuts } from '@/features/signalements/composables/useWorkbenchShortcuts'
import { neighbourKey } from '@/features/gp-pro/lib/gpProWorkbench'
import { VITRINE_ALREADY_HANDLED, VITRINE_UNAVAILABLE, posterName, sortPosters } from '@/features/vitrine/types/index'
import type { AdminVitrinePosterRow, VitrineRejectReason } from '@/features/vitrine/types/index'
import { uuidParam } from '@/lib/safeInput'
import { useAuthStore } from '@/stores/auth'

/**
 * Affiches de vitrine à vérifier : la file à gauche (les plus anciennes d'abord), l'affiche ouverte
 * à droite avec l'aperçu du bandeau et la décision. Après une décision, l'affiche quitte la file et
 * la suivante s'ouvre. L'affiche ouverte vit dans l'URL (`?open=<id>`).
 */
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const pendingStore = useVitrinePendingStore()

const list = useGpProList<AdminVitrinePosterRow>(
  (p, s) => vitrineService.listPending(p, s), 'Impossible de charger les affiches')
const decision = useVitrineDecision({ onStale: () => { void reloadAfterStale() } })

const openId = ref<string | null>(null)
/** Résultat de la dernière décision (validée, refusée, déjà traitée), au-dessus de l'affiche. */
const notice = ref<{ text: string; tone: 'success' | 'warning' } | null>(null)
const now = ref(Date.now())

const sorted = computed(() => sortPosters(list.items.value))
const keys = computed(() => sorted.value.map((p) => p.id))
const openPoster = computed(() => sorted.value.find((p) => p.id === openId.value) ?? null)
const canDecide = computed(() => auth.can('GP_PRO_REVIEW') && !decision.unavailable.value)

// ---- URL ----
const queryValue = (name: string) => {
  const v = route.query?.[name]
  return typeof v === 'string' && v ? v : null
}
/** L'identifiant de l'URL devient un segment d'appel d'API : seul un UUID valide est suivi. */
const openParam = () => uuidParam(queryValue('open'))
let lastWritten: string | null = null
function syncQuery() {
  const query: Record<string, string> = {}
  for (const [k, v] of Object.entries(route.query ?? {})) {
    if (k !== 'open' && typeof v === 'string') query[k] = v
  }
  if (openId.value) query.open = openId.value
  lastWritten = openId.value
  void router.replace({ query })
}

// ---- File ----
async function load(page?: number) {
  await list.load(page)
  now.value = Date.now()
  if (!list.unavailable.value && !list.error.value) pendingStore.setPending(list.totalElements.value)
}
/** Ouvre l'affiche à la position `at` (bornée), ou rien si la file est vide. */
function openAt(at: number) {
  const k = keys.value
  openId.value = k.length ? k[Math.min(Math.max(at, 0), k.length - 1)]! : null
}
function select(id: string) {
  if (id === openId.value) return
  openId.value = id
  notice.value = null
  decision.clearError()
  syncQuery()
  void nextTick(() => document.querySelector(`[data-test="vitrine-open-${CSS.escape(id)}"]`)?.scrollIntoView?.({ block: 'nearest' }))
}
async function goToPage(page: number) {
  await load(page)
  openAt(0)
}

// ---- Décisions ----
/** Relit la file ; si l'affiche ouverte l'a quittée, la suivante (même place) s'ouvre. */
async function reloadAndAdvance() {
  const at = Math.max(0, keys.value.indexOf(openId.value ?? ''))
  await load()
  if (!openId.value || !keys.value.includes(openId.value)) openAt(at)
}
async function reloadAfterStale() {
  notice.value = { text: VITRINE_ALREADY_HANDLED, tone: 'warning' }
  decision.clearError()
  await reloadAndAdvance()
}
async function approve() {
  const poster = openPoster.value
  if (!poster) return
  if (!(await decision.run(() => vitrineService.approve(poster.id), 'La validation n’a pas pu être enregistrée'))) return
  notice.value = { text: `Affiche de ${posterName(poster)} validée : elle est en ligne.`, tone: 'success' }
  await reloadAndAdvance()
}
async function reject(reason: VitrineRejectReason) {
  const poster = openPoster.value
  if (!poster) return
  if (!(await decision.run(() => vitrineService.reject(poster.id, reason), 'Le refus n’a pas pu être enregistré'))) return
  notice.value = { text: `Affiche de ${posterName(poster)} refusée : le pro est prévenu avec le motif.`, tone: 'success' }
  await reloadAndAdvance()
}

useWorkbenchShortcuts({
  enabled: () => !decision.busy.value,
  move: (step) => {
    const id = neighbourKey(keys.value, openId.value, step)
    if (id) select(id)
  },
  pick: () => {},
  confirm: () => {},
})

onMounted(async () => {
  await load(0)
  const deepLink = openParam()
  if (deepLink && keys.value.includes(deepLink)) openId.value = deepLink
  else openAt(0)
})
// Page déjà ouverte : un lien vers une autre affiche change seulement la query.
watch(openParam, (v) => {
  if (v === lastWritten) return
  if (v && v !== openId.value && keys.value.includes(v)) openId.value = v
})
</script>

<template>
  <div data-test="vitrine-workbench">
    <p
      v-if="list.unavailable.value" data-test="vitrine-unavailable"
      class="rounded-card border border-border bg-surface-elevated px-4 py-6 text-center text-sm text-text-muted"
    >{{ VITRINE_UNAVAILABLE }}</p>

    <div v-else class="overflow-x-auto">
      <div class="grid min-w-[1000px] grid-cols-[minmax(280px,320px)_1fr] items-start gap-4">
        <section
          aria-label="Affiches à vérifier" data-test="vitrine-queue-panel"
          class="flex max-h-[calc(100vh-13rem)] min-h-[24rem] flex-col overflow-hidden rounded-card border border-border bg-surface"
        >
          <div class="flex items-baseline justify-between gap-2 border-b border-border p-3">
            <h2 class="font-display text-base font-bold">Affiches à vérifier</h2>
            <span class="rounded-full bg-surface-elevated px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset ring-border" data-test="vitrine-count">{{ list.totalElements.value }}</span>
          </div>

          <VitrinePosterQueue
            class="min-h-0 flex-1 overflow-hidden"
            :posters="sorted" :loading="list.isLoading.value" :error="list.error.value"
            :selected-id="openId" :now="now"
            @select="select" @retry="load()"
          />

          <div class="flex flex-col gap-2 border-t border-border bg-bg/50 p-3">
            <PaginationControls v-if="list.totalPages.value > 1" :page="list.currentPage.value" :total-pages="list.totalPages.value" @change="goToPage" />
            <p class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
              <span>Les plus anciennes d’abord</span>
              <span class="inline-flex items-center gap-1"><KeyHint>J</KeyHint><KeyHint>K</KeyHint> naviguer</span>
            </p>
          </div>
        </section>

        <div class="flex min-w-0 flex-col gap-3">
          <p
            v-if="notice" data-test="vitrine-notice" role="status"
            :class="['rounded-btn border px-3 py-2 text-sm text-pretty', notice.tone === 'success' ? 'border-success/40 bg-success/10 text-success' : 'border-warning/40 bg-warning/10 text-warning']"
          >{{ notice.text }}</p>
          <VitrinePosterCase
            v-if="openPoster"
            :poster="openPoster" :can-decide="canDecide" :busy="decision.busy.value" :error="decision.error.value" :now="now"
            @approve="approve" @reject="reject"
          />
          <p
            v-else data-test="vitrine-case-empty"
            class="rounded-card border border-border bg-surface px-5 py-16 text-center text-sm text-text-muted"
          >{{ sorted.length ? 'Choisissez une affiche dans la file.' : 'Rien à vérifier pour l’instant.' }}</p>
        </div>
      </div>
    </div>
  </div>
</template>
