import type { ServiceId, ServiceState } from '@/features/supervision/types/index'

/** Bâtiments de la ville : les services mesurés, plus l'entrée, les apps et la tour des erreurs. */
export type NodeId = ServiceId | 'ENTRANCE' | 'APP' | 'SENDER_APP' | 'TRAVELER_APP' | 'WEB' | 'TOWER'

export interface CityNode {
  id: NodeId
  label: string
  x: number
  z: number
  /** Emprise au sol. */
  w: number
  d: number
  /** Hauteur du bâtiment : le nom flotte juste au-dessus. */
  h: number
}

export const CITY_NODES: readonly CityNode[] = [
  { id: 'SENDER_APP', label: 'App expéditeur', x: -27, z: 10, w: 7, d: 6, h: 8.2 },
  { id: 'TRAVELER_APP', label: 'App voyageur', x: -27, z: -10, w: 7, d: 6, h: 8.2 },
  // Au centre des trois : presque toutes les demandes sont des lectures d'écran, sans rôle connu.
  { id: 'APP', label: 'App Yadony', x: -23.5, z: 0, w: 7, d: 6, h: 8.2 },
  { id: 'WEB', label: 'Site et admin', x: -27, z: -23, w: 7, d: 6, h: 5.6 },
  { id: 'ENTRANCE', label: 'Entrée', x: -11, z: 0, w: 4, d: 6, h: 5 },
  { id: 'SERVER', label: 'Serveur', x: 3, z: 0, w: 13, d: 10, h: 7.2 },
  { id: 'DATABASE', label: 'Base de données', x: 20, z: 0, w: 8, d: 8, h: 6 },
  { id: 'MESSAGING', label: 'Messages', x: -9, z: 17, w: 8, d: 7, h: 5.4 },
  { id: 'MESSAGE_FUNCTION', label: 'Fonction Firebase', x: 5, z: 17, w: 7, d: 7, h: 6.2 },
  { id: 'NOTIFICATIONS', label: 'Notifications', x: -9, z: -16, w: 7, d: 7, h: 7.6 },
  { id: 'MOBILE_MONEY', label: 'pawaPay', x: 5, z: -16, w: 7, d: 7, h: 6 },
  { id: 'STRIPE', label: 'Stripe', x: 20, z: -16, w: 9, d: 7, h: 6.4 },
  { id: 'IDENTITY', label: 'Didit', x: 33, z: -16, w: 7, d: 7, h: 5 },
  { id: 'EMAIL', label: 'Resend', x: 34, z: 0, w: 7, d: 7, h: 5 },
  { id: 'STORAGE', label: 'Photos', x: 20, z: 16, w: 9, d: 7, h: 5.8 },
  { id: 'TOWER', label: 'Erreurs', x: 34, z: 16, w: 7, d: 7, h: 9 },
  { id: 'SMS', label: 'SMS, WhatsApp', x: -2, z: -31, w: 8, d: 7, h: 6.6 },
  { id: 'ASSISTANT', label: 'Assistant IA', x: 12, z: -31, w: 7, d: 7, h: 6.6 },
  { id: 'OTHER', label: 'Autres', x: 26, z: -31, w: 9, d: 7, h: 4.6 },
  { id: 'FLIGHTS', label: 'Travelpayouts', x: 48, z: -16, w: 7, d: 7, h: 7 },
  { id: 'ADDRESSES', label: 'Google', x: 48, z: 0, w: 7, d: 7, h: 6.4 },
  { id: 'CALLS', label: 'Stream', x: 48, z: 16, w: 7, d: 7, h: 5.8 },
]

export type Point = readonly [number, number]

const FROM_SERVER_NORTH: readonly Point[] = [[5, -5], [5, -9]]
const FROM_SERVER_SOUTH: readonly Point[] = [[8.2, 5], [8.2, 9]]

/** Routes au sol, du départ vers l'arrivée. */
export const CITY_ROADS: Readonly<Record<string, readonly Point[]>> = {
  'SENDER_APP>MESSAGING': [[-27, 13], [-27, 17], [-13, 17]],
  'TRAVELER_APP>MESSAGING': [[-23.5, -10], [-18, -10], [-18, 17], [-13, 17]],
  'APP>MESSAGING': [[-20, 0], [-18, 0], [-18, 17], [-13, 17]],
  'MESSAGING>MESSAGE_FUNCTION': [[-5, 17], [1.5, 17]],
  'MESSAGE_FUNCTION>ENTRANCE': [[5, 13.5], [5, 9], [-11, 9], [-11, 3]],
  'SENDER_APP>ENTRANCE': [[-23.5, 10], [-18, 10], [-18, 0], [-13, 0]],
  'TRAVELER_APP>ENTRANCE': [[-23.5, -10], [-18, -10], [-18, 0], [-13, 0]],
  'APP>ENTRANCE': [[-20, 0], [-13, 0]],
  'WEB>ENTRANCE': [[-23.5, -23], [-18, -23], [-18, 0], [-13, 0]],
  'ENTRANCE>SERVER': [[-9, 0], [-3.5, 0]],
  'SERVER>DATABASE': [[9.5, 0], [16, 0]],
  'SERVER>MOBILE_MONEY': [[5, -5], [5, -12.5]],
  'SERVER>STRIPE': [...FROM_SERVER_NORTH, [20, -9], [20, -12.5]],
  'SERVER>IDENTITY': [...FROM_SERVER_NORTH, [33, -9], [33, -12.5]],
  'SERVER>NOTIFICATIONS': [...FROM_SERVER_NORTH, [-9, -9], [-9, -12.5]],
  'SERVER>STORAGE': [...FROM_SERVER_SOUTH, [20, 9], [20, 12.5]],
  'SERVER>EMAIL': [...FROM_SERVER_SOUTH, [34, 9], [34, 3.5]],
  'SERVER>TOWER': [...FROM_SERVER_SOUTH, [34, 9], [34, 12.5]],
  // Ruelle entre Mobile Money et Stripe, vers la rangée du fond.
  'SERVER>SMS': [...FROM_SERVER_NORTH, [12, -9], [12, -24], [-2, -24], [-2, -27.5]],
  'SERVER>ASSISTANT': [...FROM_SERVER_NORTH, [12, -9], [12, -27.5]],
  'SERVER>OTHER': [...FROM_SERVER_NORTH, [12, -9], [12, -24], [26, -24], [26, -27.5]],
  'SERVER>FLIGHTS': [...FROM_SERVER_NORTH, [48, -9], [48, -12.5]],
  'SERVER>ADDRESSES': [...FROM_SERVER_SOUTH, [48, 9], [48, 3.5]],
  'SERVER>CALLS': [...FROM_SERVER_SOUTH, [48, 9], [48, 12.5]],
  'NOTIFICATIONS>TRAVELER_APP': [[-12.5, -16], [-27, -16], [-27, -13]],
  'NOTIFICATIONS>SENDER_APP': [[-12.5, -16], [-36, -16], [-36, 10], [-30.5, 10]],
  'NOTIFICATIONS>APP': [[-12.5, -16], [-36, -16], [-36, 0], [-27, 0]],
}

/** Route que prennent les appels observés d'un service (aller puis retour). */
export function roadOf(service: ServiceId): string {
  if (service === 'SERVER') return 'ENTRANCE>SERVER'
  if (service === 'MESSAGE_FUNCTION') return 'MESSAGE_FUNCTION>ENTRANCE'
  // Le serveur ne voit pas les messages écrits par les apps : seule sa propre route est montrée.
  if (service === 'MESSAGING') return 'MESSAGING>MESSAGE_FUNCTION'
  return `SERVER>${service}`
}

/** Aspect d'un bâtiment, plus simple que l'état : quatre couleurs suffisent à repérer un souci. */
export type NodeTone = 'ok' | 'warn' | 'bad' | 'idle'

export function toneOf(state: ServiceState | undefined): NodeTone {
  if (state === 'DOWN') return 'bad'
  if (state === 'SLOW' || state === 'UNSTABLE') return 'warn'
  if (state === 'UP') return 'ok'
  return 'idle'
}
