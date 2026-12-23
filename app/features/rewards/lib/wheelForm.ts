import { parseDecimalInput } from '@/features/commission-grid/utils/grid'
import type {
  CountrySetting, DisplayContent, DisplayFrequency, DisplayMoment, DisplaySettings,
  GoldSourceType, GoldWheel, NormalWheel, ObjectiveType, PrizeAudience, PrizeType,
  Wheel, WheelKind, WheelPrize, WheelSectionBodies, WheelStats, WheelsSettings,
} from '@/features/rewards/types/wheel'

/**
 * Formulaires des roues : brouillons en texte brut (un champ vide ou à moitié tapé ne devient pas 0),
 * conversion sans perte vers le contrat (points de base, minutes) et bornes du back
 * (`RewardWheelService`), reprises ici pour griser l'enregistrement avant l'aller-retour.
 * Les erreurs sont indexées par le chemin que le back renvoie dans `field` (`prizes[2].probabilityBp`).
 */

export const BP_FULL = 10_000
export const MAX_ACTIVE_PRIZES = 9

export type WheelErrors = Record<string, string>

const isInt = (n: number) => Number.isInteger(n)
const text = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n))
const num = (raw: string) => parseDecimalInput(raw) ?? Number.NaN

/** Entier de `min` à `max` ; texte illisible ou décimal = faux. */
function intIn(raw: string, min: number, max: number): boolean {
  const n = parseDecimalInput(raw)
  return n !== null && isInt(n) && n >= min && n <= max
}
const range = (what: string, min: number, max: number) => `${what} : un nombre entier de ${min} à ${max}.`

// ── Pourcentage et points de base ─────────────────────────────────────────────

export const bpToPercentText = (bp: number) => String(bp / 100)

/** « 12,5 » → 1250 ; au-delà de deux décimales il faudrait arrondir : refusé (`null`). */
export function percentTextToBp(raw: string): number | null {
  const n = parseDecimalInput(raw)
  if (n === null) return null
  const bp = Math.round(n * 100)
  return Math.abs(n * 100 - bp) < 1e-6 ? bp : null
}

// ── Attente avant une nouvelle série ──────────────────────────────────────────

export type CooldownUnit = 'h' | 'min'

/** Heures quand le compte est rond (300 → « 5 h »), minutes sinon (90 → « 90 min »). */
export function minutesToCooldown(minutes: number): { value: string; unit: CooldownUnit } {
  return minutes % 60 === 0 ? { value: String(minutes / 60), unit: 'h' } : { value: String(minutes), unit: 'min' }
}

/** Minutes entières, ou `null` si la saisie n'en fait pas un nombre exact (« 0,001 h »). */
export function cooldownToMinutes(raw: string, unit: CooldownUnit): number | null {
  const n = parseDecimalInput(raw)
  if (n === null) return null
  const minutes = unit === 'h' ? n * 60 : n
  const rounded = Math.round(minutes)
  return Math.abs(minutes - rounded) < 1e-6 ? rounded : null
}

// ── Roue ──────────────────────────────────────────────────────────────────────

export interface PrizeDraft {
  id?: string
  type: PrizeType
  /** Pourcentage (`FEE_CODE`) ou montant en euros (`WALLET`). */
  value: string
  validityDays: string
  /** Probabilité en pourcentage. */
  probability: string
  audience: PrizeAudience
  active: boolean
}

export interface WheelDraft {
  active: boolean
  chances: string
  cooldownValue: string
  cooldownUnit: CooldownUnit
  monthlyWinCap: string
  monthlyWalletWinCap: string
  minAge: string
  chancesExpiryDays: string
  prizes: PrizeDraft[]
}

export function newPrize(kind: WheelKind): PrizeDraft {
  return {
    type: 'FEE_CODE', value: '', validityDays: kind === 'gold' ? '30' : '14', probability: '',
    audience: 'ALL', active: true,
  }
}

function prizeDraftFrom(p: WheelPrize): PrizeDraft {
  return {
    ...(p.id ? { id: p.id } : {}),
    type: p.type,
    value: text(p.type === 'WALLET' ? p.amount : p.percent),
    validityDays: text(p.validityDays),
    probability: bpToPercentText(p.probabilityBp),
    audience: p.audience,
    active: p.active,
  }
}

export function wheelDraftFrom(kind: WheelKind, w: Wheel): WheelDraft {
  const cooldown = kind === 'normal' ? minutesToCooldown((w as NormalWheel).cooldownMinutes) : { value: '', unit: 'h' as const }
  return {
    active: w.active,
    chances: text(w.chances),
    cooldownValue: cooldown.value,
    cooldownUnit: cooldown.unit,
    monthlyWinCap: text(w.monthlyWinCap),
    monthlyWalletWinCap: kind === 'gold' ? text((w as GoldWheel).monthlyWalletWinCap) : '',
    minAge: text(w.minAge),
    chancesExpiryDays: text(w.chancesExpiryDays),
    prizes: w.prizes.map(prizeDraftFrom),
  }
}

function prizeBody(p: PrizeDraft): WheelPrize {
  return {
    ...(p.id ? { id: p.id } : {}),
    type: p.type,
    ...(p.type === 'WALLET'
      ? { amount: num(p.value) }
      : { percent: num(p.value), validityDays: num(p.validityDays) }),
    probabilityBp: percentTextToBp(p.probability) ?? Number.NaN,
    audience: p.audience,
    active: p.active,
  }
}

/** Corps du PUT. À n'appeler que sur un brouillon sans erreur (`validateWheel`). */
export function wheelBody<K extends WheelKind>(kind: K, d: WheelDraft): WheelSectionBodies[K] {
  const common = {
    active: d.active,
    chances: num(d.chances),
    monthlyWinCap: num(d.monthlyWinCap),
    minAge: num(d.minAge),
    chancesExpiryDays: num(d.chancesExpiryDays),
    prizes: d.prizes.map(prizeBody),
  }
  const body = kind === 'normal'
    ? { ...common, cooldownMinutes: cooldownToMinutes(d.cooldownValue, d.cooldownUnit) ?? Number.NaN }
    : { ...common, monthlyWalletWinCap: num(d.monthlyWalletWinCap) }
  return body as WheelSectionBodies[K]
}

const AUDIENCE_LABELS: Record<'SENDER' | 'TRAVELER', string> = { SENDER: 'expéditeurs', TRAVELER: 'voyageurs' }

export function validateWheel(kind: WheelKind, d: WheelDraft): WheelErrors {
  const e: WheelErrors = {}
  if (!intIn(d.chances, 1, 10)) e.chances = range('Chances par série', 1, 10)
  if (kind === 'normal') {
    const minutes = cooldownToMinutes(d.cooldownValue, d.cooldownUnit)
    if (minutes === null || minutes < 5 || minutes > 43_200) {
      e.cooldownMinutes = 'Attente : de 5 min à 720 h (30 jours), en nombre exact de minutes.'
    }
  }
  if (!intIn(d.monthlyWinCap, 1, 100)) e.monthlyWinCap = range('Gains par mois', 1, 100)
  if (kind === 'gold') {
    if (!intIn(d.monthlyWalletWinCap, 1, 100)) e.monthlyWalletWinCap = range('Gains en solde par mois', 1, 100)
    else if (intIn(d.monthlyWinCap, 1, 100) && num(d.monthlyWalletWinCap) > num(d.monthlyWinCap)) {
      e.monthlyWalletWinCap = 'Gains en solde : au plus le nombre de gains par mois.'
    }
  }
  if (!intIn(d.minAge, 18, 99)) e.minAge = range('Âge minimum', 18, 99)
  if (!intIn(d.chancesExpiryDays, 1, 365)) e.chancesExpiryDays = range('Expiration des chances', 1, 365)

  d.prizes.forEach((p, i) => {
    const key = `prizes[${i}]`
    if (p.type === 'WALLET') {
      const amount = parseDecimalInput(p.value)
      const cents = amount === null ? Number.NaN : Math.round(amount * 100)
      if (amount === null || Math.abs(amount * 100 - cents) > 1e-6 || amount < 0.5 || amount > 20) {
        e[`${key}.amount`] = 'Montant : de 0,50 € à 20 €.'
      }
      if (kind !== 'gold') e[`${key}.type`] = 'Le solde offert existe seulement sur la roue en or.'
      else if (p.audience !== 'TRAVELER') e[`${key}.audience`] = 'Le solde offert est réservé aux voyageurs.'
    } else {
      if (!intIn(p.value, 1, 100)) e[`${key}.percent`] = range('Pourcentage', 1, 100)
      if (!intIn(p.validityDays, 1, 365)) e[`${key}.validityDays`] = range('Validité en jours', 1, 365)
    }
    const bp = percentTextToBp(p.probability)
    if (bp === null || bp < 1 || bp > BP_FULL) e[`${key}.probabilityBp`] = 'Probabilité : de 0,01 % à 100 %, deux décimales au plus.'
  })

  // « Tous » compte dans chaque public, pour le nombre de lots comme pour la somme.
  const audiences = ['SENDER', 'TRAVELER'] as const
  const names = (list: readonly ('SENDER' | 'TRAVELER')[]) => list.map(a => AUDIENCE_LABELS[a]).join(' et les ')
  const tooMany = audiences.filter(a => activeCount(d.prizes, a) > MAX_ACTIVE_PRIZES)
  // 100 % pile est refusé : « perdu » doit rester possible.
  const tooLikely = audiences.filter(a => activeBp(d.prizes, a) >= BP_FULL)
  if (tooMany.length) {
    e.prizes = `Plus de ${MAX_ACTIVE_PRIZES} lots actifs pour les ${names(tooMany)} (« Tous » compte pour chacun) : éteignez-en ou retirez-en.`
  } else if (tooLikely.length) {
    e.prizes = `Le total des lots actifs atteint 100 % pour les ${names(tooLikely)} : laissez une chance de perdre.`
  }
  return e
}

// ── Résumé chiffré ────────────────────────────────────────────────────────────

/** Probabilité (points de base) de gagner un lot actif pour ce public, « tous » compris. */
function activeBp(prizes: PrizeDraft[], audience: 'SENDER' | 'TRAVELER'): number {
  return prizes
    .filter(p => p.active && (p.audience === 'ALL' || p.audience === audience))
    .reduce((sum, p) => sum + (percentTextToBp(p.probability) ?? 0), 0)
}

/** Nombre de lots actifs pour ce public, « tous » compris. */
function activeCount(prizes: PrizeDraft[], audience: 'SENDER' | 'TRAVELER'): number {
  return prizes.filter(p => p.active && (p.audience === 'ALL' || p.audience === audience)).length
}

/** « Perdu » : le reste jusqu'à 100 %, par public quand les deux diffèrent. */
export function lostRows(prizes: PrizeDraft[]): { audience: PrizeAudience; bp: number }[] {
  const sender = BP_FULL - activeBp(prizes, 'SENDER')
  const traveler = BP_FULL - activeBp(prizes, 'TRAVELER')
  return sender === traveler
    ? [{ audience: 'ALL', bp: sender }]
    : [{ audience: 'SENDER', bp: sender }, { audience: 'TRAVELER', bp: traveler }]
}

/** Chance (en %) qu'une série donne au moins un gain : 1 − perdu^chances, avant les plafonds du mois. */
export function seriesWinPercent(chances: number, lostBp: number): number | null {
  if (!isInt(chances) || chances < 1) return null
  return 100 * (1 - Math.pow(Math.max(0, lostBp) / BP_FULL, chances))
}

/** « 78,4 » ; 100 seulement quand perdre est impossible, jamais par arrondi (99,96 s'affiche 99,9). */
export function formatWinPercent(percent: number): string {
  if (percent >= 100) return '100'
  return Math.min(99.9, Math.round(percent * 10) / 10).toFixed(1).replace('.', ',')
}

/** Solde moyen offert par une série or d'un voyageur, en euros (les codes promo ne sont pas chiffrés). */
export function goldSeriesCostEur(chances: number, prizes: PrizeDraft[]): number | null {
  if (!isInt(chances) || chances < 1) return null
  const centsTimesBp = prizes
    .filter(p => p.active && p.type === 'WALLET' && p.audience === 'TRAVELER')
    .reduce((sum, p) => {
      const term = Math.round(num(p.value) * 100) * (percentTextToBp(p.probability) ?? 0)
      return Number.isNaN(term) ? sum : sum + term
    }, 0)
  return Math.round((chances * centsTimesBp) / BP_FULL) / 100
}

const eur = (raw: string) => `${raw.replace('.', ',')} €`
export function prizeLabel(p: PrizeDraft): string {
  if (p.value.trim() === '') return 'Nouveau lot'
  if (p.type === 'WALLET') return `${eur(p.value.trim())} de solde`
  return num(p.value) === 100 ? 'Frais offerts' : `-${p.value.trim()} % sur les frais`
}

// ── Objectifs et sources de la roue en or ─────────────────────────────────────

export interface ChancesRowDraft<T extends string> { type: T; chances: string; active: boolean }
export type ObjectiveDraft = ChancesRowDraft<ObjectiveType>
export type GoldSourceDraft = ChancesRowDraft<GoldSourceType>

export function objectivesDraftFrom<T extends string>(rows: { type: T; chances: number; active: boolean }[]): ChancesRowDraft<T>[] {
  return rows.map(r => ({ type: r.type, chances: text(r.chances), active: r.active }))
}

export function objectivesBody<T extends string>(rows: ChancesRowDraft<T>[]): { type: T; chances: number; active: boolean }[] {
  return rows.map(r => ({ type: r.type, chances: num(r.chances), active: r.active }))
}

export function validateChances(rows: ChancesRowDraft<string>[]): WheelErrors {
  const e: WheelErrors = {}
  rows.forEach((r, i) => { if (!intIn(r.chances, 1, 10)) e[`[${i}].chances`] = range('Chances', 1, 10) })
  return e
}

// ── Affichage ─────────────────────────────────────────────────────────────────

export interface MomentDraft {
  moment: DisplayMoment
  content: DisplayContent
  delaySeconds: string
  frequency: DisplayFrequency
  active: boolean
}
export interface DisplayDraft {
  maxPerDay: string
  laterBeforePause: string
  pauseDays: string
  moments: MomentDraft[]
}

export function displayDraftFrom(s: DisplaySettings): DisplayDraft {
  return {
    maxPerDay: text(s.maxPerDay),
    laterBeforePause: text(s.laterBeforePause),
    pauseDays: text(s.pauseDays),
    moments: s.moments.map(m => ({ ...m, delaySeconds: text(m.delaySeconds) })),
  }
}

export function displayBody(d: DisplayDraft): DisplaySettings {
  return {
    maxPerDay: num(d.maxPerDay),
    laterBeforePause: num(d.laterBeforePause),
    pauseDays: num(d.pauseDays),
    moments: d.moments.map(m => ({ ...m, delaySeconds: num(m.delaySeconds) })),
  }
}

export function validateDisplay(d: DisplayDraft): WheelErrors {
  const e: WheelErrors = {}
  if (!intIn(d.maxPerDay, 1, 20)) e.maxPerDay = range('Affichages par jour', 1, 20)
  if (!intIn(d.laterBeforePause, 1, 20)) e.laterBeforePause = range('« Plus tard » de suite', 1, 20)
  if (!intIn(d.pauseDays, 1, 90)) e.pauseDays = range('Durée de la pause', 1, 90)
  d.moments.forEach((m, i) => {
    if (!intIn(m.delaySeconds, 0, 60)) e[`moments[${i}].delaySeconds`] = range('Délai en secondes', 0, 60)
    if (m.content === 'GOLD' && m.moment !== 'DELIVERY_CONFIRMED') {
      e[`moments[${i}].content`] = 'La roue en or s’affiche seulement à la livraison d’un colis.'
    }
  })
  return e
}

// ── Pays et erreurs du serveur ────────────────────────────────────────────────

/** Le statut juridique est en lecture seule : il ne repart pas. */
export function countriesBody(rows: CountrySetting[]): WheelSectionBodies['countries'] {
  return rows.map(c => ({ callingCode: c.callingCode, country: c.country, open: c.open }))
}

/** `objectives[2].chances` et `[2].chances` désignent la même ligne : on garde la forme sans nom de section. */
export function normalizeServerField(field: string): string {
  return field.replace(/^(?:objectives|goldSources|gold-sources|countries)(?=\[)/, '')
}

// ── Lecture défensive du GET ──────────────────────────────────────────────────

const BLANK_COMMON = { active: false, chances: 0, monthlyWinCap: 0, minAge: 0, chancesExpiryDays: 0 }

/** Les champs nuls sont ABSENTS du JSON : une liste manquante est une liste vide, jamais une erreur. */
export function normalizeWheels(raw: Partial<WheelsSettings> | null | undefined): WheelsSettings {
  const r = raw ?? {}
  return {
    normal: { ...BLANK_COMMON, cooldownMinutes: 0, ...r.normal, prizes: r.normal?.prizes ?? [] },
    gold: { ...BLANK_COMMON, monthlyWalletWinCap: 0, ...r.gold, prizes: r.gold?.prizes ?? [] },
    objectives: r.objectives ?? [],
    goldSources: r.goldSources ?? [],
    countries: r.countries ?? [],
    display: { maxPerDay: 0, laterBeforePause: 0, pauseDays: 0, ...r.display, moments: r.display?.moments ?? [] },
  }
}

export function normalizeWheelStats(raw: WheelStats): WheelStats {
  return { ...raw, moments: raw.moments ?? [], suspicious: raw.suspicious ?? [] }
}
