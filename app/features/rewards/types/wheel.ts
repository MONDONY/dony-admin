/**
 * Roues des récompenses (page Récompenses), contrat `GET/PUT /admin/rewards/wheels` (yadony-back).
 * Champs nuls ABSENTS du JSON. Les probabilités arrivent en points de base (10 000 = 100 %) et les
 * attentes en minutes : l'écran montre des pourcentages et des heures (voir `lib/wheelForm.ts`).
 */

export type WheelKind = 'normal' | 'gold'

/** Sections enregistrables une à une : `PUT /admin/rewards/wheels/{section}`. */
export type WheelSection = 'normal' | 'gold' | 'objectives' | 'gold-sources' | 'countries' | 'display'

export type PrizeType = 'FEE_CODE' | 'WALLET'
export type PrizeAudience = 'ALL' | 'SENDER' | 'TRAVELER'

export interface WheelPrize {
  id?: string
  type: PrizeType
  /** `FEE_CODE` : part des frais offerte, 1 à 100. */
  percent?: number
  /** `WALLET` : solde offert en euros, 0,50 à 20. */
  amount?: number
  /** `FEE_CODE` : durée de validité du code, en jours. */
  validityDays?: number
  probabilityBp: number
  audience: PrizeAudience
  active: boolean
}

interface WheelCommon {
  active: boolean
  chances: number
  monthlyWinCap: number
  minAge: number
  chancesExpiryDays: number
  prizes: WheelPrize[]
}
export interface NormalWheel extends WheelCommon { cooldownMinutes: number }
export interface GoldWheel extends WheelCommon { monthlyWalletWinCap: number }
export type Wheel = NormalWheel | GoldWheel

export type ObjectiveType = 'ACCOUNT_COMPLETED' | 'PAYMENT_METHOD_ADDED' | 'PARCEL_SENT' | 'TRIP_FIRST_PARCEL'
export type GoldSourceType = 'PARCEL_DELIVERED' | 'REFEREE_DELIVERED'
export interface ObjectiveSetting { type: ObjectiveType; chances: number; active: boolean }
export interface GoldSourceSetting { type: GoldSourceType; chances: number; active: boolean }

export type LegalStatus = 'OPEN' | 'TO_CHECK' | 'AUTHORIZATION_REQUIRED'
export interface CountrySetting {
  callingCode: string
  country: string
  open: boolean
  /** Lecture seule. */
  legalStatus: LegalStatus
}

export type DisplayMoment =
  | 'APP_OPEN' | 'PARCEL_ACCEPTED' | 'DELIVERY_CONFIRMED' | 'KYC_VERIFIED'
  | 'TRIP_PUBLISHED' | 'REQUEST_PUBLISHED' | 'SEARCH_NO_TRIP_RESULTS'
export type DisplayContent = 'NORMAL' | 'GOLD' | 'OBJECTIVE'
export type DisplayFrequency = 'DAILY' | 'WEEKLY' | 'ALWAYS'
export interface DisplayMomentSetting {
  moment: DisplayMoment
  content: DisplayContent
  delaySeconds: number
  frequency: DisplayFrequency
  active: boolean
}
export interface DisplaySettings {
  maxPerDay: number
  laterBeforePause: number
  pauseDays: number
  moments: DisplayMomentSetting[]
}

export interface WheelsSettings {
  normal: NormalWheel
  gold: GoldWheel
  objectives: ObjectiveSetting[]
  goldSources: GoldSourceSetting[]
  countries: CountrySetting[]
  display: DisplaySettings
}

/** Corps de chaque PUT : la section seule. */
export interface WheelSectionBodies {
  normal: NormalWheel
  gold: GoldWheel
  objectives: ObjectiveSetting[]
  'gold-sources': GoldSourceSetting[]
  countries: Pick<CountrySetting, 'callingCode' | 'country' | 'open'>[]
  display: DisplaySettings
}

export interface WheelStats {
  /** `2027-01`. */
  month: string
  players: number
  spins: number
  wins: number
  codesIssued: number
  codesUsed: number
  walletGrantedEur: number
  waivedFeesEur: number
  moments: { moment: DisplayMoment; shown: number; played: number; later: number }[]
  /** Paires d'identifiants qui se livrent entre eux de façon répétée. */
  suspicious: { userIdA: string; userIdB: string; deliveries: number }[]
}

/** Clé de section du brouillon dans `useWheels` (les `PUT` vont vers `gold-sources`). */
export type DraftSection = 'normal' | 'gold' | 'objectives' | 'goldSources' | 'countries' | 'display'
