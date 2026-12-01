import type { AdminPermission } from '@/stores/auth'
import type { AdminDisputeDetail, ParcelDecision } from '@/features/incidents/types/index'
import { extractProblemMessage } from '@/lib/problemDetail'
import { isEndpointMissing, problemCode } from '@/lib/endpointMissing'

/**
 * Décision de l'admin sur le colis d'un litige de déclaration (back #809). Le back est la seule
 * autorité : `parcelDecisionAllowed` et `allowedParcelDecisions` disent quels gestes proposer, dans
 * quel ordre. L'écran ne recalcule ni les types éligibles ni la compatibilité avec le statut du colis ;
 * il croise seulement la liste avec les droits de l'admin pour éviter un 403 évident.
 */

const KNOWN = new Set<string>(['HANDED_OVER', 'DELIVERED', 'NOT_HANDED_OVER'])

/** Note interne d'une décision sur le colis : 1000 caractères au plus (contrat du back). */
export const PARCEL_NOTE_MAX = 1000

export interface ParcelDecisionText {
  /** Libellé du geste dans la liste. */
  label: string
  /** Ce que la décision déclenche, en une phrase. */
  help: string
  /** Précisions montrées avant de confirmer. */
  more: string[]
  /** Bouton de confirmation. */
  confirmLabel: string
  /** Message après succès. */
  done: string
  /** `danger` : décision destructive (annulation et remboursement). */
  tone: 'primary' | 'danger'
}

const NOTIFIED = 'Le litige est clos et les deux parties sont prévenues.'

export const PARCEL_DECISIONS: Record<ParcelDecision, ParcelDecisionText> = {
  HANDED_OVER: {
    label: 'Colis remis',
    help: 'Le colis est considéré comme remis au voyageur. Le code de retrait est créé et envoyé, comme après un scan de départ.',
    more: ['Colis payé au dépôt : le voyageur est payé dès cette décision.', NOTIFIED],
    confirmLabel: 'Marquer comme remis',
    done: 'Colis décidé remis. Le litige est clos.',
    tone: 'primary',
  },
  DELIVERED: {
    label: 'Colis livré',
    help: 'Le colis est considéré comme livré. Le voyageur est payé, comme après la saisie du code de livraison.',
    more: [NOTIFIED],
    confirmLabel: 'Marquer comme livré',
    done: 'Colis décidé livré. Le litige est clos et le voyageur payé.',
    tone: 'primary',
  },
  NOT_HANDED_OVER: {
    label: 'Colis pas remis',
    help: 'Le colis n’a jamais été remis. Il est annulé et l’expéditeur est remboursé intégralement. Cette action est définitive.',
    more: [NOTIFIED],
    confirmLabel: 'Marquer comme non remis',
    done: 'Colis décidé non remis : il est annulé et l’expéditeur remboursé.',
    tone: 'danger',
  },
}

/** Décisions proposées par le back, dans son ordre ; aucune sur un ancien back ou quand il refuse. */
export function availableParcelDecisions(
  d: Pick<AdminDisputeDetail, 'parcelDecisionAllowed' | 'allowedParcelDecisions'> | null | undefined,
): ParcelDecision[] {
  if (d?.parcelDecisionAllowed !== true || !Array.isArray(d.allowedParcelDecisions)) return []
  const list: ParcelDecision[] = []
  for (const x of d.allowedParcelDecisions) if (KNOWN.has(x) && !list.includes(x)) list.push(x)
  return list
}

/** Droits exigés en plus de `DISPUTE_RESOLVE` : miroir de `requireParcelDecisionAuthorities` du back. */
const EXTRA_PERMISSIONS: Record<ParcelDecision, AdminPermission[]> = {
  HANDED_OVER: ['PAYMENT_RELEASE'],
  DELIVERED: ['PAYMENT_RELEASE'],
  NOT_HANDED_OVER: ['ADMIN_MANAGE', 'PAYMENT_REFUND'],
}

export const decisionPermissions = (decision: ParcelDecision): AdminPermission[] => ['DISPUTE_RESOLVE', ...EXTRA_PERMISSIONS[decision]]

// eslint-disable-next-line no-unused-vars -- paramètre d'un type de fonction, pas une variable
export function canDecide(can: (p: AdminPermission) => boolean, decision: ParcelDecision): boolean {
  return decisionPermissions(decision).every((p) => can(p))
}

export function missingPermissionHint(decision: ParcelDecision): string {
  return `Droits insuffisants : il faut ${EXTRA_PERMISSIONS[decision].join(' et ')} pour cette décision.`
}

const STALE_CODES = new Set(['dispute-not-open', 'dispute-already-resolved'])

function httpStatus(e: unknown): number | undefined {
  const err = e as { statusCode?: number; status?: number; response?: { status?: number } } | null | undefined
  return err?.statusCode ?? err?.status ?? err?.response?.status
}

function backDetail(e: unknown): string | null {
  const detail = (e as { data?: { detail?: unknown } } | null | undefined)?.data?.detail
  return typeof detail === 'string' && detail.trim() ? detail : null
}

/** Le litige n'est plus ouvert (tranché ailleurs) : l'écran doit relire le litige. */
export function isStaleDisputeError(e: unknown): boolean {
  return httpStatus(e) === 409 || STALE_CODES.has(problemCode(e) ?? '')
}

/** Refus du back traduit pour l'admin ; `decision` précise les droits qui manquent. */
export function parcelDecisionErrorMessage(e: unknown, decision?: ParcelDecision): string {
  const code = problemCode(e)
  if (code && STALE_CODES.has(code)) return 'Ce litige a déjà été tranché. Les informations viennent d’être rechargées.'
  // Le `detail` du back suit la langue du navigateur et parle à l'utilisateur de l'app : le texte de l'admin prime.
  if (code === 'trip-not-departed') return 'Le trajet n’est pas encore parti : la livraison ne peut être décidée qu’après le départ.'
  if (code === 'feature-disabled') return 'La confirmation de remise et de livraison est désactivée sur cet environnement.'
  if (code === 'parcel-decision-permission-required') {
    return decision
      ? missingPermissionHint(decision)
      : 'Droits insuffisants : remis ou livré exige PAYMENT_RELEASE, pas remis exige ADMIN_MANAGE et PAYMENT_REFUND.'
  }
  if (code === 'parcel-decision-incompatible') return backDetail(e) ?? 'Cette décision ne correspond plus au statut actuel du colis.'
  if (code === 'parcel-decision-not-allowed') return backDetail(e) ?? 'Ce litige ne permet pas de décider du statut du colis.'
  if (isEndpointMissing(e)) return 'Action indisponible : le serveur n’est pas encore à jour.'
  if (httpStatus(e) === 403) return 'Vous n’avez pas les droits pour décider du statut du colis.'
  return extractProblemMessage(e, 'Décision impossible pour le moment. Réessayez.')
}
