import type { WheelStats, WheelsSettings } from '@/features/rewards/types/wheel'

/** Réponse du GET /admin/rewards/wheels, valeurs par défaut du contrat (tout éteint). */
export const WHEELS: WheelsSettings = {
  normal: {
    active: false, chances: 3, cooldownMinutes: 300, monthlyWinCap: 2, minAge: 18, chancesExpiryDays: 30,
    prizes: [
      { id: 'p1', type: 'FEE_CODE', percent: 100, validityDays: 14, probabilityBp: 200, audience: 'ALL', active: true },
      { id: 'p2', type: 'FEE_CODE', percent: 80, validityDays: 14, probabilityBp: 600, audience: 'ALL', active: true },
      { id: 'p3', type: 'FEE_CODE', percent: 50, validityDays: 14, probabilityBp: 1200, audience: 'ALL', active: true },
      { id: 'p4', type: 'FEE_CODE', percent: 20, validityDays: 14, probabilityBp: 2000, audience: 'ALL', active: true },
    ],
  },
  gold: {
    active: false, chances: 3, monthlyWinCap: 4, monthlyWalletWinCap: 2, minAge: 18, chancesExpiryDays: 30,
    prizes: [
      { id: 'g1', type: 'WALLET', amount: 1, probabilityBp: 1500, audience: 'TRAVELER', active: true },
      { id: 'g2', type: 'WALLET', amount: 2, probabilityBp: 800, audience: 'TRAVELER', active: true },
      { id: 'g3', type: 'WALLET', amount: 5, probabilityBp: 200, audience: 'TRAVELER', active: true },
      { id: 'g4', type: 'FEE_CODE', percent: 80, validityDays: 30, probabilityBp: 1500, audience: 'ALL', active: true },
      { id: 'g5', type: 'FEE_CODE', percent: 100, validityDays: 30, probabilityBp: 500, audience: 'ALL', active: true },
    ],
  },
  objectives: [
    { type: 'ACCOUNT_COMPLETED', chances: 3, active: true },
    { type: 'PAYMENT_METHOD_ADDED', chances: 1, active: false },
    { type: 'PARCEL_SENT', chances: 3, active: true },
    { type: 'TRIP_FIRST_PARCEL', chances: 3, active: true },
  ],
  goldSources: [
    { type: 'PARCEL_DELIVERED', chances: 3, active: true },
    { type: 'REFEREE_DELIVERED', chances: 3, active: true },
  ],
  countries: [
    { callingCode: '33', country: 'FR', open: true, legalStatus: 'OPEN' },
    { callingCode: '221', country: 'SN', open: false, legalStatus: 'TO_CHECK' },
    { callingCode: '225', country: 'CI', open: false, legalStatus: 'AUTHORIZATION_REQUIRED' },
  ],
  display: {
    maxPerDay: 2, laterBeforePause: 3, pauseDays: 7,
    moments: [
      { moment: 'APP_OPEN', content: 'NORMAL', delaySeconds: 3, frequency: 'DAILY', active: true },
      { moment: 'DELIVERY_CONFIRMED', content: 'GOLD', delaySeconds: 2, frequency: 'ALWAYS', active: true },
      { moment: 'SEARCH_NO_TRIP_RESULTS', content: 'OBJECTIVE', delaySeconds: 2, frequency: 'WEEKLY', active: false },
    ],
  },
}

export const WHEEL_STATS: WheelStats = {
  month: '2027-01', players: 120, spins: 540, wins: 60, codesIssued: 58, codesUsed: 9,
  walletGrantedEur: 4, waivedFeesEur: 22.5,
  moments: [{ moment: 'APP_OPEN', shown: 200, played: 80, later: 60 }],
  suspicious: [{ userIdA: 'aaaa-1', userIdB: 'bbbb-2', deliveries: 6 }],
}
