/** Période regardée : le direct, ou un intervalle passé. */
export interface PastPeriod { from: Date; to: Date; preset: PresetId | null }
export type PresetId = '1h' | '24h' | '7d' | '30d'

const HOUR = 3_600_000
export const PRESETS: readonly { id: PresetId; label: string; ms: number }[] = [
  { id: '1h', label: '1 h', ms: HOUR },
  { id: '24h', label: '24 h', ms: 24 * HOUR },
  { id: '7d', label: '7 j', ms: 7 * 24 * HOUR },
  { id: '30d', label: '30 j', ms: 30 * 24 * HOUR },
]
/** Rejouer plus d'un jour d'un coup n'apprendrait rien : on choisit d'abord un moment. */
export const MAX_REPLAY_MS = 24 * HOUR
/** Durée de garde des lectures d'écran sur le serveur. */
export const READINGS_KEPT_MS = 7 * 24 * HOUR

export function presetPeriod(id: PresetId, now = new Date()): PastPeriod {
  const ms = PRESETS.find(p => p.id === id)!.ms
  return { from: new Date(now.getTime() - ms), to: now, preset: id }
}

/**
 * Période saisie : un jour et deux heures, dans le fuseau de l'appareil. Une fin avant le début passe
 * au lendemain (« 22:00 à 02:00 »), et la fin ne dépasse jamais maintenant. Null si rien n'est valable.
 */
export function customPeriod(day: string, start: string, end: string, now = new Date()): PastPeriod | null {
  const from = new Date(`${day}T${start}`)
  const to = new Date(`${day}T${end}`)
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return null
  if (to <= from) to.setDate(to.getDate() + 1)
  const capped = to > now ? now : to
  return from < capped ? { from, to: capped, preset: null } : null
}
