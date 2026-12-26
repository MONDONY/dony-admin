import { CITY_ROADS, type NodeId } from './cityNodes'
import type { Exchange, ExchangeStep, ServiceId } from '@/features/supervision/types/index'

/** Un tronçon du trajet, sur une route de la ville. */
export interface Leg {
  road: string
  /** Route prise en sens inverse. */
  back: boolean
  /** Étape que le serveur ne voit pas : pointillés, sans durée. */
  deduced: boolean
  /** L'échange a échoué au bout de ce tronçon. */
  fails: boolean
  /** Travail du serveur, une fois la demande arrivée : l'app ne va jamais elle-même à la base. */
  relay: boolean
}

/** Une ligne de la fiche : un passage, dans l'ordre. */
export interface Stage {
  node: NodeId
  deduced: boolean
  failed: boolean
  step?: ExchangeStep
}

const go = (road: string, over: Partial<Leg> = {}): Leg => ({ road, back: false, deduced: false, fails: false, relay: false, ...over })

type Phone = 'APP' | 'SENDER_APP' | 'TRAVELER_APP'
/** Rôle inconnu du serveur : l'app « neutre », jamais un expéditeur supposé. */
const appOf = (e: Exchange): Phone => (e.origin === 'TRAVELER_APP' || e.origin === 'SENDER_APP' ? e.origin : 'APP')
const isMessage = (e: Exchange) => e.kind === 'MESSAGE_SENT'
const PROVIDERS: readonly string[] = ['STRIPE', 'MOBILE_MONEY', 'IDENTITY']

/** Services à qui l'échange a parlé, comme le calcule le serveur pour l'historique. */
export function servicesOf(e: Exchange): ServiceId[] {
  const passed: ServiceId[] = e.steps.map(s => s.service)
  if (e.sqlCount > 0) passed.push('DATABASE')
  if (isMessage(e)) passed.push('MESSAGING', 'MESSAGE_FUNCTION')
  if (PROVIDERS.includes(e.origin)) passed.push(e.origin as ServiceId)
  return ['SERVER', ...new Set(passed)]
}

/** Étapes par service ; la base n'est connue que par son nombre de requêtes, sauf quand elle échoue. */
function services(e: Exchange): { service: ServiceId; step?: ExchangeStep }[] {
  // Un service ajouté plus tard côté serveur n'a pas encore de route ici : la ville l'ignore.
  const steps = e.steps.filter(s => `SERVER>${s.service}` in CITY_ROADS).map(step => ({ service: step.service, step }))
  const database = e.steps.some(s => s.service === 'DATABASE')
  return e.sqlCount > 0 && !database ? [{ service: 'DATABASE', step: undefined }, ...steps] : steps
}

/** Le message a été remis à Firebase : le téléphone du destinataire est la suite probable. */
function reachesPhone(e: Exchange): boolean {
  return isMessage(e) && e.origin !== 'SERVER'
    && e.steps.some(s => s.service === 'NOTIFICATIONS' && s.failures === 0)
}
const RECIPIENTS: Readonly<Record<Phone, Phone>> = { APP: 'APP', SENDER_APP: 'TRAVELER_APP', TRAVELER_APP: 'SENDER_APP' }
const recipientOf = (e: Exchange) => RECIPIENTS[appOf(e)]

/** Trajet de l'échange dans la ville. S'arrête au service qui a fait échouer l'échange. */
export function legsOf(e: Exchange): Leg[] {
  const legs: Leg[] = []
  if (isMessage(e)) {
    if (e.origin !== 'SERVER') legs.push(go(`${appOf(e)}>MESSAGING`, { deduced: true }))
    legs.push(go('MESSAGING>MESSAGE_FUNCTION', { deduced: true }), go('MESSAGE_FUNCTION>ENTRANCE'))
  } else if (PROVIDERS.includes(e.origin)) {
    legs.push(go(`SERVER>${e.origin}`, { back: true }))
  } else if (e.origin === 'WEB') {
    legs.push(go('WEB>ENTRANCE'))
  } else if (e.origin !== 'OTHER' && e.origin !== 'SERVER') {
    legs.push(go(`${appOf(e)}>ENTRANCE`))
  }
  if (!PROVIDERS.includes(e.origin)) legs.push(go('ENTRANCE>SERVER'))

  const passed = services(e)
  for (const [i, { service, step }] of passed.entries()) {
    const road = `SERVER>${service}`
    const failed = !!step?.failures
    legs.push(go(road, { fails: failed, relay: true }))
    // Échec du dernier service, ou de l'échange entier : rien ne se passe après.
    if (failed && (e.result === 'FAILED' || i === passed.length - 1)) return legs
    if (service === 'NOTIFICATIONS' && reachesPhone(e)) {
      legs.push(go(`NOTIFICATIONS>${recipientOf(e)}`, { deduced: true, relay: true }))
      return legs
    }
    legs.push(go(road, { back: true, relay: true }))
  }
  if (e.result === 'FAILED') {
    // Aucun service en cause : c'est le serveur lui-même qui a échoué.
    const arrival = legs.findIndex(l => l.road === 'ENTRANCE>SERVER' || (l.back && PROVIDERS.includes(e.origin)))
    return legs.slice(0, arrival + 1).map((l, i) => (i === arrival ? { ...l, fails: true } : l))
  }
  return legs
}

/** Lignes de la fiche, du départ à l'arrivée. */
export function stagesOf(e: Exchange): Stage[] {
  const stages: Stage[] = []
  const add = (node: NodeId, over: Partial<Stage> = {}) => stages.push({ node, deduced: false, failed: false, ...over })
  if (isMessage(e)) {
    if (e.origin !== 'SERVER') add(appOf(e), { deduced: true })
    add('MESSAGING', { deduced: true })
    add('MESSAGE_FUNCTION')
  } else if (PROVIDERS.includes(e.origin)) {
    add(e.origin as NodeId)
  } else if (e.origin === 'WEB') {
    add('WEB')
  } else if (e.origin !== 'OTHER' && e.origin !== 'SERVER') {
    add(appOf(e))
  }
  const passed = services(e)
  add('SERVER', { failed: e.result === 'FAILED' && !e.steps.some(s => s.failures > 0) })
  for (const { service, step } of passed) add(service, { step, failed: !!step?.failures })
  if (reachesPhone(e)) add(recipientOf(e), { deduced: true })
  return stages
}
