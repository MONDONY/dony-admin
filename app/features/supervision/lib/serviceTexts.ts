import type { NodeId } from './cityNodes'
import type { ServiceError, ServiceId, ServiceState } from '@/features/supervision/types/index'

export const STATE_LABELS: Readonly<Record<ServiceState, string>> = {
  UP: 'En marche',
  SLOW: 'Lent',
  UNSTABLE: 'Instable',
  DOWN: 'En panne',
  UNKNOWN: 'Pas de mesure',
  DISABLED: 'Désactivé',
}

export interface NodeText {
  name: string
  role: string
  /** Ce que vit l'utilisateur quand le service ne marche pas. */
  impact?: string
  /** Première chose à regarder. */
  check?: string
}

export const NODE_TEXTS: Readonly<Record<NodeId, NodeText>> = {
  ENTRANCE: {
    name: 'Entrée (Nginx)', role: 'La porte du serveur : toutes les apps passent par elle.',
    impact: 'Aucune app ne peut joindre Yadony.', check: 'Le conteneur nginx et le certificat HTTPS.',
  },
  SERVER: {
    name: 'Serveur Yadony', role: 'Il traite les trajets, les demandes, les paiements et le suivi.',
    impact: 'L’action demandée par l’utilisateur n’est pas faite.', check: 'Le numéro de requête dans Sentry, puis les journaux du serveur.',
  },
  DATABASE: {
    name: 'Base de données', role: 'PostgreSQL garde les comptes, les trajets, les colis et les paiements.',
    impact: 'Rien ne peut être lu ni enregistré.', check: 'L’espace disque et le nombre de connexions ouvertes.',
  },
  STRIPE: {
    name: 'Stripe (cartes)', role: 'Il bloque le montant sur la carte, puis paie le voyageur.',
    impact: 'Les paiements par carte n’aboutissent pas.', check: 'La page d’état de Stripe et la clé secrète.',
  },
  MOBILE_MONEY: {
    name: 'pawaPay (Mobile Money)', role: 'Il encaisse et reverse en Mobile Money.',
    impact: 'Les paiements Mobile Money n’aboutissent pas.', check: 'L’état de pawaPay et le jeton d’accès.',
  },
  IDENTITY: {
    name: 'Didit (identité)', role: 'Il contrôle la pièce d’identité et le visage.',
    impact: 'Un nouveau voyageur ne peut pas se faire vérifier.', check: 'Le solde du compte Didit, puis la clé d’accès.',
  },
  STORAGE: {
    name: 'Photos (Cloudflare R2)', role: 'Il garde les photos de colis et les documents.',
    impact: 'Les photos ne s’affichent plus et ne s’envoient plus.', check: 'Les droits de la clé d’accès au stockage.',
  },
  NOTIFICATIONS: {
    name: 'Notifications (Firebase)', role: 'Il fait sonner les téléphones.',
    impact: 'L’action est faite, mais le téléphone ne sonne pas.', check: 'La clé du compte de service Firebase.',
  },
  MESSAGING: {
    name: 'Messages (Firestore)', role: 'Il garde les discussions. Les apps y écrivent directement.',
    impact: 'Les messages restent en attente sur le téléphone.', check: 'L’état de Firebase et le compte de service.',
  },
  MESSAGE_FUNCTION: {
    name: 'Fonction Firebase', role: 'Elle prévient le serveur à chaque nouveau message.',
    impact: 'Le message est écrit, mais le destinataire n’est pas prévenu.', check: 'Les journaux de onNewMessage et le secret partagé.',
  },
  EMAIL: {
    name: 'Resend (e-mails)', role: 'Il envoie les codes de connexion et les e-mails.',
    impact: 'Les codes par e-mail n’arrivent pas.', check: 'Le tableau de bord Resend : quota et domaine.',
  },
  SMS: {
    name: 'Codes par téléphone (Twilio, WhatsApp)', role: 'Twilio envoie les codes de connexion par SMS, Meta les envoie par WhatsApp.',
    impact: 'Les codes n’arrivent pas : on ne peut pas se connecter avec son numéro.', check: 'Le solde et le jeton Twilio, puis le compte WhatsApp chez Meta.',
  },
  CALLS: {
    name: 'Stream (appels)', role: 'Il fait passer les appels audio et vidéo.',
    impact: 'Les appels dans l’app ne se lancent pas.', check: 'La page d’état de Stream et la clé d’accès.',
  },
  ADDRESSES: {
    name: 'Google (adresses)', role: 'Il propose les adresses pendant la saisie.',
    impact: 'La recherche d’adresse ne propose plus rien.', check: 'La clé Google Places et son quota.',
  },
  FLIGHTS: {
    name: 'Travelpayouts (vols)', role: 'Il donne les prix des vols.',
    impact: 'Les prix des vols ne s’affichent plus.', check: 'Le jeton Travelpayouts.',
  },
  ASSISTANT: {
    name: 'Assistant IA', role: 'Il répond aux questions et aide à remplir les formulaires.',
    impact: 'L’assistant ne répond plus.', check: 'Les fournisseurs dans la page Assistant IA : clé, crédit et test.',
  },
  OTHER: {
    name: 'Autres services', role: 'Telegram pour les alertes, la BCE pour les taux de change, PostHog pour les fonctions en essai.',
    impact: 'Rien de visible tout de suite : une alerte ou un taux de change peut manquer.', check: 'Le code de l’erreur, puis Telegram, la BCE ou PostHog.',
  },
  APP: { name: 'App Yadony', role: 'L’app, quand le serveur ne sait pas si la personne envoie ou transporte un colis : ouvrir un écran, se connecter. Son état n’est pas mesuré ici.' },
  SENDER_APP: { name: 'App de l’expéditeur', role: 'L’app Yadony de la personne qui envoie un colis. Son état n’est pas mesuré ici.' },
  TRAVELER_APP: { name: 'App du voyageur', role: 'L’app Yadony de la personne qui transporte le colis. Son état n’est pas mesuré ici.' },
  WEB: { name: 'Site et admin', role: 'Les pages web, dont cette console. Leur état n’est pas mesuré ici.' },
  TOWER: { name: 'Tour des erreurs', role: 'Elle s’allume quand une erreur vient d’arriver. La liste est dans l’onglet Erreurs.' },
}

const CODE_CAUSES: Readonly<Record<string, string>> = {
  TIMEOUT: 'Pas de réponse à temps.',
  UNREACHABLE: 'Service injoignable.',
  POOL_SATURATED: 'Toutes les connexions à la base sont prises.',
  401: 'Accès refusé : la clé est peut-être expirée.',
  402: 'Crédit épuisé.',
  403: 'Accès refusé : droits insuffisants ou compte bloqué.',
  429: 'Trop d’appels : le quota est atteint.',
  UNAUTHENTICATED: 'Firebase refuse la clé du serveur.',
  THIRD_PARTY_AUTH_ERROR: 'La clé Apple ou web des notifications est refusée.',
  QUOTA_EXCEEDED: 'Trop d’appels : le quota est atteint.',
}

/** Cause en clair à partir du code technique, qui reste affiché à côté. */
export function causeOf(error: Pick<ServiceError, 'service' | 'code'>): string {
  const known = CODE_CAUSES[error.code]
  if (known) return known
  if (/^5\d\d$/.test(error.code)) return 'Le service a répondu par une erreur.'
  return error.service === 'SERVER' ? 'Erreur interne du serveur.' : 'Appel refusé par le service.'
}

/** Ordre d'affichage de la liste des services. */
export const SERVICE_ORDER: readonly ServiceId[] = [
  'SERVER', 'DATABASE', 'STRIPE', 'MOBILE_MONEY', 'IDENTITY',
  'SMS', 'EMAIL', 'NOTIFICATIONS', 'STORAGE', 'CALLS', 'MESSAGING', 'MESSAGE_FUNCTION',
  'ADDRESSES', 'FLIGHTS', 'ASSISTANT', 'OTHER',
]

/** Texte d'un service ajouté côté serveur et encore inconnu ici : la page l'affiche au lieu de casser. */
export function textOf(id: NodeId): NodeText {
  return NODE_TEXTS[id] ?? { name: id, role: 'Service ajouté récemment.' }
}

export const formatCount = (n: number) => n.toLocaleString('fr-FR')

export function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return 'aucune'
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1).replace('.', ',')} s`
}

/** Date et heure courtes : « 24/12 18:42 ». */
export function formatMoment(at: Date | number): string {
  return new Date(at).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '')
}

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return 'aucun'
  const date = new Date(iso)
  const time = date.toLocaleTimeString('fr-FR')
  return date.toDateString() === new Date().toDateString()
    ? time
    : `${date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} ${time}`
}
