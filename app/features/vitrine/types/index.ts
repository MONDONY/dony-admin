/**
 * Vitrine des GP Pro : affiches de couverture à vérifier par l'équipe.
 *
 * Contrat : lot B du profil voyageur pro (`/admin/vitrine/posters/**`, même garde que la file
 * GP Pro, GP_PRO_REVIEW). Le backend sérialise en NON_NULL : un champ nul est ABSENT du JSON,
 * d'où les champs optionnels.
 */
import { parseServerDate } from '@/lib/serverDate'

export type VitrineRejectReason = 'PHONE_NUMBER' | 'LINK' | 'INAPPROPRIATE' | 'BLURRY' | 'OTHER'

/** Une affiche en attente de vérification. */
export interface AdminVitrinePosterRow {
  id: string
  userId: string
  displayName?: string | null
  businessName?: string | null
  /** Affiche envoyée, gardée entière. */
  imageUrl: string
  /** Bande visible dans le bandeau : 0 = haut, 1 = bas. */
  focalY?: number | null
  submittedAt?: string | null
  /** Affiche actuellement en ligne, qui le reste tant que la nouvelle n'est pas validée. */
  liveImageUrl?: string | null
}

const REJECT_LABELS: Record<VitrineRejectReason, string> = {
  PHONE_NUMBER: 'Numéro de téléphone visible',
  LINK: 'Lien ou adresse de site',
  INAPPROPRIATE: 'Image choquante ou trompeuse',
  BLURRY: 'Photo floue ou illisible',
  OTHER: 'Autre motif',
}

/**
 * Motifs proposés à l'équipe ; le pro lit le libellé dans sa notification. Un numéro de
 * téléphone est permis sur l'affiche (décision du 09/12) : `PHONE_NUMBER` n'est plus proposé,
 * son libellé reste lisible pour une affiche déjà refusée avec ce motif.
 */
export const VITRINE_REJECT_REASONS: readonly { value: VitrineRejectReason; label: string }[] =
  (['LINK', 'INAPPROPRIATE', 'BLURRY', 'OTHER'] as const).map((value) => ({ value, label: REJECT_LABELS[value] }))

export function rejectReasonLabel(r: string): string {
  return REJECT_LABELS[r as VitrineRejectReason] ?? r
}

export const VITRINE_UNAVAILABLE = 'Affiches indisponibles tant que le serveur n’est pas mis à jour.'
export const VITRINE_ALREADY_HANDLED = 'Déjà traitée. La liste a été relue.'

/**
 * Bandeau du profil public dans l'app : 150 de haut sur la largeur de l'écran (390 pour un
 * téléphone courant), l'image cadrée verticalement par `focalY`. La carte d'identité blanche
 * du profil recouvre ses 44 px du bas : l'aperçu les voile pour montrer ce que voit un client.
 */
export const BANNER_WIDTH = 390
export const BANNER_HEIGHT = 150
export const BANNER_CARD_OVERLAP = 44

/** `object-position` du bandeau : centré en largeur, `focalY` en hauteur (0,5 par défaut). */
export function bannerObjectPosition(focalY: number | null | undefined): string {
  const y = typeof focalY === 'number' && Number.isFinite(focalY) ? Math.min(1, Math.max(0, focalY)) : 0.5
  return `50% ${Math.round(y * 1000) / 10}%`
}

/** Nom commercial d'abord (celui du bandeau), sinon le nom de la personne. */
export function posterName(row: { businessName?: string | null; displayName?: string | null }): string {
  return row.businessName?.trim() || row.displayName?.trim() || 'Nom non renseigné'
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** « Envoyée il y a 12 min » ; null sans date exploitable. */
export function sentAgoLabel(iso: string | null | undefined, now: number = Date.now()): string | null {
  const at = parseServerDate(iso)
  if (Number.isNaN(at)) return null
  const elapsed = Math.max(0, now - at)
  if (elapsed < MINUTE) return 'Envoyée à l’instant'
  if (elapsed < HOUR) return `Envoyée il y a ${Math.floor(elapsed / MINUTE)} min`
  if (elapsed < DAY) return `Envoyée il y a ${Math.floor(elapsed / HOUR)} h`
  return `Envoyée il y a ${Math.floor(elapsed / DAY)} j`
}

/** Les plus anciennes d'abord ; une date absente ou illisible passe en dernier. */
export function sortPosters(items: readonly AdminVitrinePosterRow[]): AdminVitrinePosterRow[] {
  return [...items].sort((a, b) => {
    const x = parseServerDate(a.submittedAt)
    const y = parseServerDate(b.submittedAt)
    if (Number.isNaN(x)) return Number.isNaN(y) ? 0 : 1
    if (Number.isNaN(y)) return -1
    return x - y
  })
}

type HttpErrorLike = { statusCode?: number; status?: number; response?: { status?: number } } | undefined

/** 409 : l'affiche n'est plus `PENDING` (décidée par un autre admin, ou remplacée par le pro). */
export function isAlreadyHandled(e: unknown): boolean {
  const err = e as HttpErrorLike
  return (err?.statusCode ?? err?.status ?? err?.response?.status) === 409
}
