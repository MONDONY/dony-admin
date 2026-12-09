<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  BANNER_CARD_OVERLAP, BANNER_HEIGHT, BANNER_WIDTH, VITRINE_REJECT_REASONS, bannerObjectPosition, posterName, sentAgoLabel,
} from '@/features/vitrine/types/index'
import type { AdminVitrinePosterRow, VitrineRejectReason } from '@/features/vitrine/types/index'

/**
 * Une affiche à vérifier : l'image entière, l'aperçu du bandeau tel que le verront les
 * expéditeurs (cadré par `focalY`), l'affiche en ligne s'il y en a une, puis la décision.
 * Refuser exige un motif, lu par le pro dans sa notification.
 */
const props = withDefaults(defineProps<{
  poster: AdminVitrinePosterRow
  canDecide: boolean
  busy?: boolean
  error?: string | null
  now?: number
}>(), { busy: false, error: null, now: undefined })
const emit = defineEmits<{ approve: []; reject: [reason: VitrineRejectReason] }>()

const reason = ref<VitrineRejectReason | null>(null)
// Un motif choisi pour une affiche ne doit jamais partir avec la suivante.
watch(() => props.poster.id, () => { reason.value = null })

const name = computed(() => posterName(props.poster))
/** Nom de la personne, quand le titre est son nom commercial. */
const person = computed(() => {
  const d = props.poster.displayName?.trim()
  return d && d !== name.value ? d : null
})
const sent = computed(() => sentAgoLabel(props.poster.submittedAt, props.now))
const bannerStyle = { width: `${BANNER_WIDTH}px`, height: `${BANNER_HEIGHT}px` }
const veilStyle = { height: `${BANNER_CARD_OVERLAP}px` }
const objectPosition = computed(() => bannerObjectPosition(props.poster.focalY))

function onReject() {
  if (reason.value && !props.busy) emit('reject', reason.value)
}

const btn = 'inline-flex h-11 items-center justify-center whitespace-nowrap rounded-full px-6 text-sm font-semibold transition-[background-color,scale] active:scale-[0.96] disabled:opacity-40 disabled:active:scale-100'
</script>

<template>
  <article class="flex min-w-0 flex-wrap items-start gap-6 rounded-card border border-border bg-surface p-5" data-test="vitrine-case">
    <img
      :src="poster.imageUrl" :alt="`Affiche envoyée par ${name}`" data-test="vitrine-poster-image"
      class="max-h-[620px] w-[330px] shrink-0 rounded-card object-contain bg-bg outline outline-1 -outline-offset-1 outline-black/10"
    >

    <div class="flex min-w-[390px] flex-1 flex-col">
      <h2 class="font-display text-2xl font-bold text-balance" data-test="vitrine-case-title">{{ name }}</h2>
      <p class="mt-1 text-sm text-text-muted">
        <template v-if="person">{{ person }}</template><template v-if="person && sent"> · </template><template v-if="sent">{{ sent }}</template>
      </p>

      <h3 class="mb-1.5 mt-5 text-sm font-semibold">Aperçu du bandeau</h3>
      <div
        class="relative overflow-hidden rounded-card bg-surface-elevated outline outline-1 -outline-offset-1 outline-black/10"
        :style="bannerStyle" data-test="vitrine-banner"
      >
        <img
          :src="poster.imageUrl" alt="" data-test="vitrine-banner-image"
          class="h-full w-full object-cover" :style="{ objectPosition }"
        >
        <div class="absolute inset-x-0 bottom-0 bg-white/85" :style="veilStyle" data-test="vitrine-banner-veil" aria-hidden="true" />
      </div>
      <p class="mt-1.5 text-xs text-text-muted" data-test="vitrine-banner-caption">La partie voilée est cachée par la carte du profil.</p>

      <h3 class="mb-1.5 mt-5 text-sm font-semibold">Affiche en ligne</h3>
      <img
        v-if="poster.liveImageUrl" :src="poster.liveImageUrl" alt="Affiche actuellement en ligne" data-test="vitrine-live-image"
        class="h-28 w-28 rounded-btn object-cover outline outline-1 -outline-offset-1 outline-black/10"
      >
      <p v-else class="text-sm text-text-muted" data-test="vitrine-live-none">Aucune affiche en ligne pour l’instant : le bandeau est gris.</p>

      <template v-if="canDecide">
        <fieldset class="mt-5" :disabled="busy">
          <legend class="mb-1.5 text-sm font-semibold">Motif en cas de refus</legend>
          <label
            v-for="r in VITRINE_REJECT_REASONS" :key="r.value" :data-test="`vitrine-reason-${r.value}`"
            class="flex cursor-pointer items-center gap-2 py-1 text-sm"
          >
            <input v-model="reason" type="radio" name="vitrine-reason" :value="r.value" class="accent-primary">
            {{ r.label }}
          </label>
        </fieldset>

        <p
          v-if="error" data-test="vitrine-decision-error" role="alert"
          class="mt-4 rounded-btn border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger text-pretty"
        >{{ error }}</p>

        <div class="mt-5 flex flex-wrap gap-2.5">
          <button
            type="button" data-test="vitrine-approve" :disabled="busy"
            :class="[btn, 'bg-success text-white hover:bg-success/90']"
            @click="emit('approve')"
          >Valider</button>
          <button
            type="button" data-test="vitrine-reject" :disabled="busy || !reason"
            :class="[btn, 'border border-danger text-danger hover:bg-danger/10']"
            @click="onReject"
          >Refuser</button>
        </div>
        <p class="mt-2 text-xs text-text-muted text-pretty">
          {{ reason ? 'Le pro est prévenu par notification, avec ce motif.' : 'Choisissez un motif pour refuser. Le pro est prévenu par notification dans les deux cas.' }}
        </p>
      </template>
    </div>
  </article>
</template>
