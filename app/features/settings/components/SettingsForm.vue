<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import ConfirmActionDialog from '@/components/ui/ConfirmActionDialog.vue'
import CallingCodesEditor from '@/features/settings/components/CallingCodesEditor.vue'
import {
  callingCodeLabel,
  callingCodesError,
  diffCallingCodes,
  normalizeCallingCodes,
} from '@/features/settings/lib/callingCodes'
import { normalizeSupportPhone, supportPhoneError } from '@/features/settings/lib/supportPhone'
import {
  BOAT_PRICE_KEYS,
  BOAT_PRICE_ORDER_ADVICE,
  boatPriceError,
  boatPriceHint,
  hardBoundTighteningNotice,
  isBoatPriceKey,
} from '@/features/settings/lib/boatPriceBounds'
import type { PlatformSetting } from '@/features/settings/types/index'

/**
 * `commissionGridActive` : une grille de commission par paliers est en vigueur (onglet
 * Tarification). Le taux unique `commission_rate` ne s'applique plus : sa carte renvoie vers
 * l'onglet au lieu d'offrir un champ trompeur. Sans grille (`false`, ou prop absente), le champ
 * reste, avec le lien. `null` : statut encore inconnu, la carte attend sans montrer de champ
 * éditable qui disparaîtrait une fraction de seconde plus tard.
 */
/**
 * `serverError` : dernier refus du back sur un réglage. Pour les bornes de prix bateau, il
 * s'affiche sous la carte concernée (la page n'affiche alors pas son bandeau général).
 */
const props = defineProps<{
  settings: PlatformSetting[]
  busy?: boolean
  commissionGridActive?: boolean | null
  serverError?: { key: string; code: string | null; message: string } | null
}>()
const isManagedByGrid = (key: string) => key === 'commission_rate' && props.commissionGridActive === true
const isGridStatusPending = (key: string) => key === 'commission_rate' && props.commissionGridActive === null
/** La carte n'offre ni champ, ni indication, ni erreur : renvoi vers l'onglet, ou attente du statut. */
const hidesField = (key: string) => isManagedByGrid(key) || isGridStatusPending(key)
const emit = defineEmits<{ update: [key: string, value: string] }>()

/**
 * Libellé et unité lisibles par clé. `urgency_threshold_days` est en **jours** — piège
 * documenté du lot (T14) : ne jamais afficher "heures" ici. Une clé absente de cette table
 * (nouveau réglage backend non encore mappé) retombe sur sa clé brute, sans unité — pas de
 * crash, juste un libellé moins joli.
 */
const SETTING_META: Record<string, { label: string; unit: string }> = {
  commission_rate: { label: 'Taux de commission', unit: '%' },
  urgency_threshold_days: { label: 'Seuil d’urgence', unit: 'jours' },
  reimbursement_cap_eur: { label: 'Plafond de remboursement', unit: '€' },
  sms_enabled: { label: 'SMS activés (authentification par code)', unit: '' },
  sms_otp_registered_numbers_only: { label: 'Code SMS réservé aux numéros déjà inscrits', unit: '' },
  sms_otp_max_numbers_per_account: {
    label: 'Numéros différents avant suspension ou alerte (codes SMS, sur 24 h)',
    unit: 'numéros',
  },
  sms_otp_max_sends_per_hour_global: { label: 'Plafond de SMS de code par heure (toute l’app)', unit: 'SMS' },
  sms_otp_max_sends_per_day_global: { label: 'Plafond de SMS de code par 24 h (toute l’app)', unit: 'SMS' },
  sms_blocked_country_codes: { label: 'Pays sans SMS (indicatifs bloqués)', unit: '' },
  pro_enabled: { label: 'Offre PRO ouverte (visible dans l’application)', unit: '' },
  critical_sms_fallback_enabled: {
    label: 'SMS de repli (notifications critiques sans accusé de réception, facturé par envoi)',
    unit: '',
  },
  photo_retention_days_after_delivery: { label: 'Délai de suppression des photos après livraison', unit: 'jours' },
  photo_upload_daily_quota: { label: 'Photos envoyées par utilisateur et par jour', unit: 'photos' },
  tracking_photos_max_per_bid: { label: 'Photos de suivi par colis (sur 24 h)', unit: 'photos' },
  photo_purge_enabled: { label: 'Suppression des photos activée (sinon à blanc)', unit: '' },
  flights_enabled: { label: 'Billets d’avion (onglet Billets visible dans l’application)', unit: '' },
  chat_phone_sharing_enabled: { label: 'Partage de numéro de téléphone dans le chat', unit: '' },
  dac7_enabled: { label: 'Collecte DAC7 ouverte (numéro fiscal des voyageurs de l’Union européenne)', unit: '' },
  dac7_reminders_enabled: {
    label: 'Messages DAC7 (invite à l’acceptation d’une réservation, rappels à 14 et 30 jours)',
    unit: '',
  },
  assistant_daily_quota: { label: 'Questions à l’assistant d’aide par utilisateur et par jour', unit: 'questions' },
  assistant_form_draft_daily_quota: {
    label: 'Tours de remplissage par l’IA (trajet et colis) par utilisateur et par jour',
    unit: 'tours',
  },
  individual_trips_alert_threshold: { label: 'Trajets publiés par mois avant alerte (voyageur Particulier)', unit: 'trajets' },
  admin_help_assistant_enabled: { label: 'Assistant de la console (bulle « Assistant » du centre d’aide)', unit: '' },
  admin_help_daily_quota: { label: 'Questions à l’assistant de la console par administrateur et par jour', unit: 'questions' },
  support_whatsapp_number: { label: 'Numéro WhatsApp de l’équipe (écran Support de l’application)', unit: '' },
  remote_config_fetch_minutes: {
    label: 'Fréquence de mise à jour de la configuration de l’app (bandeau de mise à jour, centre d’aide)',
    unit: 'minutes',
  },
  boat_price_per_m3_hard_min_eur: { label: 'Bateau : prix minimal au m³ (refus en dessous)', unit: '€/m³' },
  boat_price_per_m3_advised_min_eur: { label: 'Bateau : début de la zone de prix conseillée', unit: '€/m³' },
  boat_price_per_m3_reference_eur: { label: 'Bateau : prix indicatif au m³', unit: '€/m³' },
  boat_price_per_m3_advised_max_eur: { label: 'Bateau : fin de la zone de prix conseillée', unit: '€/m³' },
  boat_price_per_m3_hard_max_eur: { label: 'Bateau : prix maximal au m³ (refus au-dessus)', unit: '€/m³' },
}
function metaFor(key: string) {
  return SETTING_META[key] ?? { label: key, unit: '' }
}

/**
 * Les cartes suivent l'ordre servi par le back (ordre de son enum). Deux exceptions :
 * `sms_blocked_country_codes` est ramené juste après le dernier réglage `sms_*`, pour rester avec
 * les autres réglages SMS quel que soit l'endroit où le back l'a déclaré ; les bornes de prix
 * bateau sont regroupées, à la place de la première, dans l'ordre croissant qu'elles doivent
 * respecter (prix minimal → prix maximal).
 */
const SMS_GROUPED_KEY = 'sms_blocked_country_codes'
function groupBoatPrices(list: PlatformSetting[]): PlatformSetting[] {
  const boat = BOAT_PRICE_KEYS
    .map((k) => list.find((s) => s.key === k))
    .filter((s): s is PlatformSetting => !!s)
  if (boat.length === 0) return list
  const out: PlatformSetting[] = []
  for (const s of list) {
    if (!isBoatPriceKey(s.key)) out.push(s)
    else if (s.key === list.find((x) => isBoatPriceKey(x.key))!.key) out.push(...boat)
  }
  return out
}
const orderedSettings = computed(() => {
  const list = groupBoatPrices(props.settings)
  const idx = list.findIndex((s) => s.key === SMS_GROUPED_KEY)
  if (idx === -1) return list
  const rest = list.filter((_, i) => i !== idx)
  let lastSms = -1
  rest.forEach((s, i) => { if (s.key.startsWith('sms_')) lastSms = i })
  if (lastSms === -1) return list
  return [...rest.slice(0, lastSms + 1), list[idx]!, ...rest.slice(lastSms + 1)]
})
/** Première carte du groupe bateau, précédée de son intitulé. */
const firstBoatKey = computed(() => orderedSettings.value.find((s) => isBoatPriceKey(s.key))?.key ?? null)

/** Type de chaque réglage, pour valider et confirmer un brouillon dont on ne connaît que la clé. */
function typeOf(key: string) {
  return props.settings.find((s) => s.key === key)?.type
}
/** Valeur en place côté back : sert à décrire ce que change un brouillon de liste. */
function currentValue(key: string) {
  return props.settings.find((s) => s.key === key)?.value ?? ''
}
/** Valeurs en place par clé, pour la contrainte croisée des bornes bateau (clé absente : non servie). */
const servedValues = computed<Record<string, string>>(() => Object.fromEntries(props.settings.map((s) => [s.key, s.value])))

/**
 * `commission_rate` est stocké et servi comme un **taux** (`0.05`), mais se lit et s'édite
 * comme un **pourcentage** (`5 %`). La conversion se fait aux deux bords de ce composant,
 * jamais au milieu : le contrat backend reste intact — c'est cette même valeur, en taux, que
 * `ConfigController` sert à l'application mobile déjà installée, qui ne peut pas être mise à
 * jour à la demande.
 *
 * Sans cette conversion, un administrateur saisissant « 12 » pour 12 % se verrait répondre
 * « le taux doit être compris entre 0 et 30 % » — alors que 12 est bien entre 0 et 30. Le
 * backend borne le TAUX à 0.30.
 */
const PERCENT_KEYS = new Set(['commission_rate'])

/** Taux → pourcentage. L'arrondi absorbe le bruit flottant : `0.05 * 100 === 5.000000000000001`. */
function toDisplay(setting: PlatformSetting): string {
  // Liste d'indicatifs : brouillon normalisé, pour qu'une valeur servie avec « + » ou des espaces
  // ne passe pas pour une modification.
  if (setting.type === 'CALLING_CODES') return normalizeCallingCodes(setting.value)
  if (!PERCENT_KEYS.has(setting.key)) return setting.value
  const n = Number(setting.value)
  return Number.isNaN(n) ? setting.value : String(Math.round(n * 10000) / 100)
}

/** Pourcentage → taux, arrondi à 6 décimales pour la même raison. */
function toWire(key: string, raw: string): string {
  if (!PERCENT_KEYS.has(key)) return raw
  const n = Number(raw)
  return Number.isNaN(n) ? raw : String(Number((n / 100).toFixed(6)))
}

// Phrase de double confirmation exigée pour désactiver sms_enabled — ce réglage conditionne
// aussi l'authentification par OTP, donc une friction généralisée à tous les réglages serait
// contre-productive (elle finit cliquée sans être lue) : seul ce geste précis la mérite.
const SMS_DISABLE_PHRASE = 'DESACTIVER SMS'
// Même mécanisme pour l'activation de la purge des photos : elle supprime définitivement des fichiers.
const PURGE_ENABLE_PHRASE = 'ACTIVER PURGE'
// Et pour la désactivation de `sms_otp_registered_numbers_only` : elle rouvre l'envoi de codes
// SMS facturés vers n'importe quel numéro, la porte du pompage de SMS du 08/11/2026.
const SMS_OPEN_PHRASE = 'OUVRIR SMS'
// Ouvrir la collecte DAC7 (numéro fiscal) puis ses messages : geste juridique, pas un simple affichage.
const DAC7_OPEN_PHRASE = 'OUVRIR DAC7'
const DAC7_MESSAGES_PHRASE = 'ENVOYER DAC7'

/**
 * Ce que fait le réglage, affiché sous sa ligne : « Activé / Désactivé » seul ne dit pas qui
 * peut encore recevoir un code, ni par où passent les nouveaux inscrits.
 */
const SETTING_HELP: Record<string, string> = {
  dac7_enabled:
    'Ouvre l’écran « Informations fiscales » de l’application, les pages DAC7 de cette console et l’export du '
    + 'fichier. Ne concerne que les voyageurs qui habitent dans l’Union européenne. Rien n’est envoyé aux '
    + 'voyageurs tant que les messages ci-dessous restent éteints. Fermer la collecte coupe aussi les messages.',
  dac7_reminders_enabled:
    'Active l’invite à la première acceptation d’une réservation, puis les rappels à 14 et 30 jours (jamais de '
    + 'troisième) pour les voyageurs de l’Union déjà payés et sans numéro fiscal. Exige que la collecte soit '
    + 'ouverte. Jamais bloquant pour le voyageur.',
  individual_trips_alert_threshold:
    'Un particulier qui publie plus de ce nombre de trajets dans le mois civil est signalé à l’équipe '
    + '(aucun blocage, aucune sanction).',
  sms_otp_registered_numbers_only:
    'Activé : un code SMS ne part que vers un numéro déjà inscrit, ou vers le numéro qu’un compte '
    + 'connecté ajoute à son profil ; les nouveaux s’inscrivent par email, Google ou Apple. '
    + 'Désactivé : n’importe quel numéro peut recevoir un code (risque de pompage de SMS).',
  sms_otp_max_numbers_per_account:
    'Un compte connecté qui demande des codes SMS pour ce nombre de numéros différents en 24 h est '
    + 'suspendu automatiquement, et une alerte apparaît dans Alertes ; la suspension se lève depuis la '
    + 'fiche de l’utilisateur. Un téléphone sans compte (écran de connexion) qui fait de même déclenche '
    + 'une alerte seulement, sans blocage.',
  sms_otp_max_sends_per_hour_global:
    'Au-delà, plus aucun code SMS ne part pendant l’heure glissante : les utilisateurs se connectent par '
    + 'email, Google ou Apple. C’est la facture SMS maximale, même en cas d’attaque. Baissez-le si vous '
    + 'voyez une attaque, relevez-le si de vrais utilisateurs sont bloqués.',
  sms_otp_max_sends_per_day_global:
    'Même plafond sur 24 h glissantes, contre une attaque lente qui resterait sous le plafond horaire.',
  sms_blocked_country_codes:
    'Aucun SMS (codes de connexion et notifications) ne part vers ces indicatifs : l’application '
    + 'invite les utilisateurs concernés à se connecter par email, Google ou Apple. Liste vide : aucun '
    + 'pays bloqué. Ces SMS sont facturés mais n’arrivaient pas (faux accusés « Delivered » de Twilio, 08/11/2026).',
  admin_help_assistant_enabled:
    'Activé : chaque page de cette console a une bulle « Assistant » qui répond aux questions à partir du centre '
    + 'd’aide, avec les fournisseurs de la page Assistant IA. Désactivé : la bulle répond que l’assistant est '
    + 'coupé ; le centre d’aide et sa recherche restent disponibles.',
  admin_help_daily_quota:
    'Nombre de questions qu’un administrateur peut poser à l’assistant de la console par jour. La recherche '
    + 'dans le centre d’aide n’est jamais limitée.',
  support_whatsapp_number:
    'Numéro affiché dans la carte « Écrire sur WhatsApp » en tête de l’écran Support et du Centre d’aide. '
    + 'Sans WhatsApp sur le téléphone, l’application propose d’appeler, d’envoyer un SMS ou de copier ce numéro. '
    + 'Format international avec l’indicatif (+33…). Vide : la carte n’apparaît pas. Effet à la prochaine '
    + 'ouverture de l’écran.',
  remote_config_fetch_minutes:
    'Intervalle minimal entre deux lectures de Firebase par l’app. 60 = une heure. Plus c’est court, plus la '
    + 'mise à jour d’un réglage est rapide, mais plus il y a de lectures (offre gratuite : 100 000 par jour). '
    + 'S’applique aux utilisateurs au prochain démarrage de l’app.',
  boat_price_per_m3_hard_min_eur:
    'Un trajet bateau vendu au m³ sous ce prix est refusé à la publication comme à la modification. '
    + 'Les trajets déjà publiés ne sont pas touchés tant que leur prix ne change pas.',
  boat_price_per_m3_advised_min_eur:
    'En dessous, l’application affiche un avertissement au voyageur, sans bloquer la publication. '
    + 'Trajets bateau au m³ seulement.',
  boat_price_per_m3_reference_eur:
    'Prix proposé à titre indicatif quand le voyageur crée un trajet bateau au m³. Il doit rester dans la '
    + 'zone conseillée.',
  boat_price_per_m3_advised_max_eur:
    'Au-dessus, l’application affiche un avertissement au voyageur, sans bloquer la publication. '
    + 'Trajets bateau au m³ seulement.',
  boat_price_per_m3_hard_max_eur:
    'Un trajet bateau vendu au m³ au-dessus de ce prix est refusé à la publication comme à la modification. '
    + 'Les trajets déjà publiés ne sont pas touchés tant que leur prix ne change pas.',
}

/** Bornes entières [min, max] des réglages photos et des quotas de l'assistant, alignées sur le backend (qui reste l'autorité). */
const INT_BOUNDS: Record<string, [number, number]> = {
  photo_retention_days_after_delivery: [1, 365],
  photo_upload_daily_quota: [5, 1000],
  tracking_photos_max_per_bid: [1, 20],
  assistant_daily_quota: [1, 1000],
  assistant_form_draft_daily_quota: [1, 1000],
  sms_otp_max_numbers_per_account: [2, 20],
  sms_otp_max_sends_per_hour_global: [1, 1000],
  sms_otp_max_sends_per_day_global: [1, 10000],
  remote_config_fetch_minutes: [5, 1440],
  individual_trips_alert_threshold: [1, 100],
  admin_help_daily_quota: [1, 1000],
}
function hintFor(key: string): string | null {
  if (isBoatPriceKey(key)) return boatPriceHint()
  const b = INT_BOUNDS[key]
  return b ? `Entre ${b[0]} et ${b[1]}` : null
}

// Brouillon local par clé, initialisé depuis la valeur courante du réglage la première fois
// qu'elle est vue. On ne réécrase jamais une saisie en cours si le parent republie la même
// liste (ex. après une mise à jour d'un autre réglage).
// Brouillons toujours en texte brut : le champ numérique est lu via `@input` et non `v-model`,
// que Vue caste en Number (« 1e1 » deviendrait 10 et passerait la validation des entiers).
const drafts = reactive<Record<string, string>>({})
function onNumberInput(key: string, e: Event) {
  drafts[key] = (e.target as HTMLInputElement).value
}
watch(
  () => props.settings,
  (list) => {
    for (const s of list) {
      if (!(s.key in drafts)) drafts[s.key] = toDisplay(s)
    }
  },
  { immediate: true },
)

function fmt(d: string) {
  return new Date(d).toLocaleString('fr-FR')
}

/** Bornes documentées du lot : commission entre 0 et 30 %, plafond ≤ 500 €. Le backend reste
 * l'autorité — ce contrôle évite juste l'aller-retour réseau pour une valeur déjà invalide. */
function errorFor(key: string, raw: string | undefined): string | null {
  if (raw === undefined) return null
  if (typeOf(key) === 'CALLING_CODES') return callingCodesError(raw)
  if (typeOf(key) === 'PHONE_E164') return supportPhoneError(raw)
  if (isBoatPriceKey(key)) return boatPriceError(key, String(raw), servedValues.value)
  const str = String(raw)
  const n = Number(raw)
  if (key === 'commission_rate') {
    if (str.trim() === '' || Number.isNaN(n)) return 'Le taux de commission doit être un nombre.'
    if (n < 0 || n > 30) return 'Le taux de commission doit être compris entre 0 et 30 %.'
  }
  if (key === 'reimbursement_cap_eur') {
    if (str.trim() === '' || Number.isNaN(n)) return 'Le plafond de remboursement doit être un nombre.'
    if (n > 500) return 'Le plafond de remboursement ne peut pas dépasser 500 €.'
  }
  const b = INT_BOUNDS[key]
  if (b) {
    // Chiffres seulement : `Number('1e1')` vaut 10, un entier, mais n'est pas une saisie d'entier.
    if (!/^\d+$/.test(str.trim()) || n < b[0] || n > b[1]) return `Entre ${b[0]} et ${b[1]}`
  }
  return null
}

interface PendingChange {
  key: string
  value: string
  title: string
  message: string
  confirmLabel: string
  doubleConfirm: boolean
  /** Phrase à saisir quand `doubleConfirm` est vrai (par défaut celle des SMS). */
  phrase?: string
  /** Avertissement affiché en rouge sous le message (conséquence irréversible). */
  alert?: string
}
const pending = ref<PendingChange | null>(null)

/** Liste d'indicatifs ou numéro : rien à enregistrer tant que le brouillon normalisé égale la valeur en place. */
function isUnchanged(s: PlatformSetting): boolean {
  if (s.type === 'PHONE_E164') return normalizeSupportPhone(drafts[s.key]) === normalizeSupportPhone(s.value)
  return s.type === 'CALLING_CODES' && normalizeCallingCodes(drafts[s.key]) === normalizeCallingCodes(s.value)
}

function listLabels(codes: readonly string[]): string {
  return codes.map(callingCodeLabel).join(', ')
}

/**
 * Confirmation d'une liste d'indicatifs bloqués. Ajouter un pays ne coûte rien (confirmation
 * simple) ; en RETIRER un rouvre les SMS facturés vers lui : l'avertissement rappelle pourquoi il
 * était bloqué. Pas de phrase à taper : le geste est réversible et l'avertissement suffit.
 */
function callingCodesPending(key: string, wire: string): PendingChange {
  const { removed, added } = diffCallingCodes(currentValue(key), wire)
  const parts: string[] = []
  if (removed.length) parts.push(`Les SMS repartiront vers : ${listLabels(removed)}.`)
  if (added.length) {
    parts.push(`Plus aucun SMS (codes de connexion et notifications) ne partira vers : ${listLabels(added)}. `
      + 'Les utilisateurs concernés se connecteront par email, Google ou Apple.')
  }
  if (removed.length) {
    return {
      key,
      value: wire,
      doubleConfirm: false,
      title: removed.length > 1 ? `Rouvrir les SMS vers ${removed.length} pays` : 'Rouvrir les SMS vers ce pays',
      message: parts.join(' '),
      alert: 'Ces SMS sont facturés et n’arrivaient pas : Twilio les marquait « Delivered » sans qu’ils '
        + 'soient remis (08/11/2026). Ne retirez un pays que si un fournisseur SMS le dessert réellement.',
      confirmLabel: 'Rouvrir les SMS',
    }
  }
  return {
    key,
    value: wire,
    doubleConfirm: false,
    title: added.length > 1 ? `Bloquer les SMS vers ${added.length} pays` : 'Bloquer les SMS vers ce pays',
    message: parts.join(' '),
    confirmLabel: 'Bloquer',
  }
}

function requestSave(key: string) {
  const raw = String(drafts[key])
  if (errorFor(key, raw)) return
  // `raw` reste la valeur AFFICHÉE — c'est elle que valide `errorFor` (bornes en %) et elle
  // qu'on relit pour décider de la double confirmation. Seul ce qui part sur le fil est converti.
  const wire = toWire(key, raw)

  if (typeOf(key) === 'CALLING_CODES') {
    const normalized = normalizeCallingCodes(wire)
    if (normalized === normalizeCallingCodes(currentValue(key))) return
    pending.value = callingCodesPending(key, normalized)
    return
  }

  if (typeOf(key) === 'PHONE_E164') {
    const phone = normalizeSupportPhone(wire)
    if (phone === normalizeSupportPhone(currentValue(key))) return
    pending.value = {
      key,
      value: phone,
      doubleConfirm: false,
      title: phone === '' ? 'Retirer le numéro WhatsApp' : 'Modifier le numéro WhatsApp',
      message: phone === ''
        ? 'La carte « Écrire sur WhatsApp » ne sera plus affichée dans l’application.'
        : `Les utilisateurs écriront à ${phone} depuis l’écran Support et le Centre d’aide de l’application.`,
      confirmLabel: phone === '' ? 'Retirer' : 'Enregistrer',
    }
    return
  }

  if (key === 'sms_enabled') {
    // Seule la désactivation empêche la connexion (OTP) — réactiver n'est pas un geste
    // dangereux, il n'a donc pas à porter la même friction.
    const turningOff = raw === 'false'
    pending.value = {
      key,
      value: wire,
      doubleConfirm: turningOff,
      title: turningOff ? 'Désactiver les SMS' : 'Activer les SMS',
      message: turningOff
        ? 'Désactiver les SMS coupe l’envoi des codes de connexion (OTP) : plus personne, y compris '
          + 'les administrateurs, ne pourra se connecter tant que ce réglage restera désactivé.'
        : 'Les SMS seront réactivés — les codes de connexion (OTP) pourront de nouveau être envoyés.',
      confirmLabel: turningOff ? 'Désactiver' : 'Activer',
    }
    return
  }

  if (key === 'sms_otp_registered_numbers_only') {
    // À l'inverse de sms_enabled, c'est la DÉSACTIVATION qui coûte : chaque code envoyé à un
    // numéro inconnu est facturé, et un robot peut en demander pour des milliers de numéros.
    const opening = raw === 'false'
    pending.value = {
      key,
      value: wire,
      doubleConfirm: opening,
      phrase: SMS_OPEN_PHRASE,
      title: opening ? 'Ouvrir l’inscription par SMS' : 'Réserver le code SMS aux inscrits',
      message: opening
        ? 'N’importe quel numéro pourra recevoir un code SMS de connexion, y compris pour créer un compte. '
          + 'Les budgets SMS (par numéro, par compte, par heure et par jour) restent appliqués.'
        : 'Seuls les numéros déjà inscrits, et le numéro qu’un compte connecté ajoute à son profil, '
          + 'recevront un code SMS. Les nouveaux utilisateurs s’inscriront par email, Google ou Apple.',
      alert: opening
        ? 'Chaque SMS est facturé : c’est par des codes demandés pour des numéros inconnus que le compte '
          + 'Twilio a été suspendu le 08/11/2026 (pompage de SMS).'
        : undefined,
      confirmLabel: opening ? 'Ouvrir' : 'Réserver aux inscrits',
    }
    return
  }

  if (key === 'pro_enabled') {
    // Pas de saisie de contrôle : fermer l'offre ne bloque personne (les quotas des comptes
    // standard sont levés en même temps). Mais la conséquence n'est pas évidente depuis un
    // simple « Activé / Désactivé » : elle est dite ici, dans les deux sens.
    const opening = raw === 'true'
    pending.value = {
      key,
      value: wire,
      doubleConfirm: false,
      title: opening ? 'Ouvrir l’offre PRO' : 'Fermer l’offre PRO',
      message: opening
        ? 'L’application affichera les entrées PRO (compte PRO, abonnement) et les quotas des comptes '
          + 'standard (annonces mensuelles, brouillons) seront de nouveau appliqués. '
          + 'Effet au prochain démarrage de l’application chez chaque utilisateur.'
        : 'L’application masquera toute entrée PRO et les quotas des comptes standard ne seront plus '
          + 'appliqués : tout le monde bénéficie des plafonds PRO tant que l’offre reste fermée. '
          + 'Effet au prochain démarrage de l’application chez chaque utilisateur.',
      confirmLabel: opening ? 'Ouvrir' : 'Fermer',
    }
    return
  }

  if (key === 'dac7_enabled') {
    const opening = raw === 'true'
    pending.value = {
      key,
      value: wire,
      doubleConfirm: opening,
      phrase: DAC7_OPEN_PHRASE,
      title: opening ? 'Ouvrir la collecte DAC7' : 'Fermer la collecte DAC7',
      message: opening
        ? 'L’écran « Informations fiscales » devient accessible aux voyageurs de l’Union européenne, et les '
          + 'pages DAC7 et l’export de cette console s’ouvrent. Aucun message n’est envoyé tant que les '
          + 'messages DAC7 restent éteints.'
        : 'L’écran « Informations fiscales » répondra « indisponible », les pages DAC7 se fermeront et les '
          + 'messages DAC7 s’arrêteront aussi. Rien n’est supprimé : les numéros déjà saisis sont conservés.',
      alert: opening
        ? 'À n’ouvrir en production qu’après la mise à jour de la politique de confidentialité et des CGU '
          + '(préavis de 30 jours) et la validation des textes par l’avocat.'
        : undefined,
      confirmLabel: opening ? 'Ouvrir' : 'Fermer',
    }
    return
  }

  if (key === 'dac7_reminders_enabled') {
    const opening = raw === 'true'
    pending.value = {
      key,
      value: wire,
      doubleConfirm: opening,
      phrase: DAC7_MESSAGES_PHRASE,
      title: opening ? 'Envoyer les messages DAC7' : 'Couper les messages DAC7',
      message: opening
        ? 'Chaque voyageur de l’Union européenne concerné recevra une invite à compléter ses informations '
          + 'fiscales à sa prochaine acceptation de réservation, puis des rappels à 14 et 30 jours s’il est déjà '
          + 'payé et sans numéro fiscal. Jamais de troisième message, un seul message par jour au plus.'
        : 'Plus aucune invite ni aucun rappel DAC7 ne partira. Rien n’est supprimé : les demandes déjà faites '
          + 'restent au registre et reprendront à leur échéance si vous rallumez.',
      alert: opening
        ? 'Les messages partent à de vrais utilisateurs : vérifiez que les textes ont été validés par l’avocat. '
          + 'La collecte doit être ouverte, sinon l’enregistrement est refusé.'
        : undefined,
      confirmLabel: opening ? 'Envoyer' : 'Couper',
    }
    return
  }

  if (key === 'admin_help_assistant_enabled') {
    const opening = raw === 'true'
    pending.value = {
      key,
      value: wire,
      doubleConfirm: false,
      title: opening ? 'Activer l’assistant de la console' : 'Désactiver l’assistant de la console',
      message: opening
        ? 'Les administrateurs pourront poser leurs questions à la bulle « Assistant ». Chaque question utilise '
          + 'les fournisseurs de la page Assistant IA.'
        : 'La bulle « Assistant » répondra qu’elle est coupée. Le centre d’aide et sa recherche restent disponibles.',
      confirmLabel: opening ? 'Activer' : 'Désactiver',
    }
    return
  }

  if (key === 'flights_enabled') {
    // Ni l'un ni l'autre sens ne bloque personne ni ne supprime rien : confirmation simple,
    // qui dit ce que l'utilisateur verra (ou ne verra plus) au prochain démarrage.
    const opening = raw === 'true'
    pending.value = {
      key,
      value: wire,
      doubleConfirm: false,
      title: opening ? 'Activer les billets d’avion' : 'Désactiver les billets d’avion',
      message: opening
        ? 'L’application affichera l’onglet Billets (recherche, bons plans, alertes prix) et la barre '
          + 'du bas passera à six onglets en icônes seules. Les réservations se font chez le partenaire '
          + '(Travelpayouts) : vérifiez que son compte est configuré. '
          + 'Effet au prochain démarrage de l’application chez chaque utilisateur.'
        : 'L’application masquera l’onglet Billets et retrouvera sa barre du bas d’avant (cinq onglets). '
          + 'Les routes des billets répondront « indisponible » et les alertes prix ne seront plus '
          + 'vérifiées ; rien n’est supprimé, elles reprendront si vous réactivez. '
          + 'Effet au prochain démarrage de l’application chez chaque utilisateur.',
      confirmLabel: opening ? 'Activer' : 'Désactiver',
    }
    return
  }

  if (key === 'chat_phone_sharing_enabled') {
    // Effet immédiat dans les deux sens (le back recopie le réglage dans Firestore) :
    // confirmation simple qui dit ce qui s'ouvre et ce qui reste bloqué.
    const opening = raw === 'true'
    pending.value = {
      key,
      value: wire,
      doubleConfirm: false,
      title: opening ? 'Autoriser les numéros dans le chat' : 'Bloquer les numéros dans le chat',
      message: opening
        ? 'Les utilisateurs pourront s’échanger leur numéro de téléphone dans les messages. '
          + 'Les e-mails, liens et messageries externes restent bloqués, ainsi que les cartes et '
          + 'coordonnées bancaires. Effet immédiat pour les versions récentes de l’application (les '
          + 'anciennes continuent de refuser les numéros). Un échange de numéros hors Yadony '
          + 'n’est plus empêché.'
        : 'Les messages contenant un numéro de téléphone seront de nouveau refusés. '
          + 'Les messages déjà envoyés ne sont pas modifiés. Effet immédiat.',
      confirmLabel: opening ? 'Autoriser' : 'Bloquer',
    }
    return
  }

  if (key === 'photo_purge_enabled') {
    const turningOn = raw === 'true'
    pending.value = {
      key,
      value: wire,
      doubleConfirm: turningOn,
      phrase: PURGE_ENABLE_PHRASE,
      title: turningOn ? 'Activer la suppression des photos' : 'Repasser la purge à blanc',
      message: turningOn
        ? 'Consultez d’abord le décompte à blanc de la carte Stockage photos.'
        : 'La purge repasse à blanc : plus rien n’est supprimé (sauf le chat, qui garde sa purge).',
      alert: turningOn
        ? 'Les photos éligibles (colis livrés depuis le délai, orphelins, historique) seront supprimées '
          + 'définitivement de Cloudflare R2.'
        : undefined,
      confirmLabel: turningOn ? 'Activer' : 'Repasser à blanc',
    }
    return
  }

  if (key === 'photo_retention_days_after_delivery') {
    pending.value = {
      key,
      value: wire,
      doubleConfirm: false,
      title: 'Modifier le délai de suppression',
      message: 'Ce délai s’applique aussi aux photos du chat, qui sont supprimées réellement même quand '
        + 'la purge est à blanc.',
      confirmLabel: 'Confirmer',
    }
    return
  }

  // Borne dure resserrée : la confirmation rappelle que les nouveaux trajets hors bornes seront refusés.
  const notice = hardBoundTighteningNotice(key, wire, servedValues.value[key])
  pending.value = {
    key,
    value: wire,
    doubleConfirm: false,
    title: 'Confirmer la modification',
    message: `Confirmez la modification de « ${metaFor(key).label} ».${notice ? ` ${notice}` : ''}`,
    confirmLabel: 'Confirmer',
  }
}

/** Refus du back affiché sous la carte bateau concernée, avec l'ordre de modification si l'ordre est en cause. */
function serverErrorFor(key: string): string | null {
  const e = props.serverError
  if (!e || e.key !== key || !isBoatPriceKey(key)) return null
  return e.code === 'platform-setting-invalid' ? `${e.message} ${BOAT_PRICE_ORDER_ADVICE}` : e.message
}

function confirmPending() {
  if (!pending.value) return
  emit('update', pending.value.key, pending.value.value)
  pending.value = null
}
function cancelPending() {
  pending.value = null
}
</script>

<template>
  <div class="space-y-4">
    <template v-for="s in orderedSettings" :key="s.key">
    <div v-if="s.key === firstBoatKey" class="pt-2" data-test="setting-group-boat-prices">
      <h3 class="text-sm font-semibold">Prix au m³ des trajets bateau</h3>
      <p class="text-xs text-text-muted text-pretty">
        Ordre à respecter : prix minimal ≤ début de la zone conseillée ≤ prix indicatif ≤ fin de la zone conseillée ≤ prix maximal.
      </p>
    </div>
    <div
      class="rounded-card border border-border bg-surface p-4 space-y-3" :data-test="`setting-row-${s.key}`"
    >
      <div class="flex items-center justify-between gap-3">
        <p class="text-sm font-semibold">{{ metaFor(s.key).label }}</p>
        <p class="text-xs text-text-muted" :data-test="`setting-meta-${s.key}`">
          <template v-if="s.updatedAt">Modifié le {{ fmt(s.updatedAt) }} par {{ s.updatedByEmail ?? '—' }}</template>
          <template v-else>Jamais modifié</template>
        </p>
      </div>

      <p v-if="isGridStatusPending(s.key)" class="text-sm text-text-muted" data-test="setting-commission-pending">Chargement…</p>
      <p v-else-if="isManagedByGrid(s.key)" class="text-sm text-text-muted text-pretty" data-test="setting-commission-managed">
        Commission gérée dans l’onglet
        <NuxtLink to="/tarification" class="font-medium text-primary hover:underline">Tarification</NuxtLink>
        (grille par paliers en vigueur).
      </p>
      <div v-else-if="s.type === 'CALLING_CODES'" class="flex flex-wrap items-start gap-3">
        <CallingCodesEditor
          :model-value="drafts[s.key] ?? ''" :setting-key="s.key" :disabled="busy" class="min-w-0 flex-1"
          @update:model-value="drafts[s.key] = $event"
        />
        <button
          type="button" :data-test="`setting-save-${s.key}`"
          :disabled="busy || !!errorFor(s.key, drafts[s.key]) || isUnchanged(s)"
          class="ml-auto rounded-btn px-4 py-2 text-sm bg-primary text-white disabled:opacity-40 hover:bg-primary/90"
          @click="requestSave(s.key)"
        >Enregistrer</button>
      </div>
      <div v-else-if="s.type === 'PHONE_E164'" class="flex flex-wrap items-center gap-2">
        <input
          :value="drafts[s.key]" :data-test="`setting-value-${s.key}`" type="tel" inputmode="tel"
          autocomplete="off" placeholder="+33 6 12 34 56 78" :disabled="busy" :aria-label="metaFor(s.key).label"
          class="min-w-0 w-64 max-w-full rounded-btn border border-border bg-bg p-2 text-sm tabular-nums disabled:opacity-40"
          @input="onNumberInput(s.key, $event)"
        >
        <button
          type="button" :data-test="`setting-save-${s.key}`"
          :disabled="busy || !!errorFor(s.key, drafts[s.key]) || isUnchanged(s)"
          class="ml-auto rounded-btn px-4 py-2 text-sm bg-primary text-white disabled:opacity-40 hover:bg-primary/90"
          @click="requestSave(s.key)"
        >Enregistrer</button>
      </div>
      <div v-else class="flex items-center gap-2">
        <select
          v-if="s.type === 'BOOLEAN'"
          v-model="drafts[s.key]" :data-test="`setting-value-${s.key}`" :disabled="busy"
          class="rounded-btn border border-border bg-bg p-2 text-sm disabled:opacity-40"
        >
          <option value="true">Activé</option>
          <option value="false">Désactivé</option>
        </select>
        <template v-else>
          <input
            :value="drafts[s.key]" :data-test="`setting-value-${s.key}`" type="number"
            :step="isBoatPriceKey(s.key) ? '0.01' : s.type === 'DECIMAL' ? '0.1' : '1'" :disabled="busy"
            :aria-label="metaFor(s.key).label"
            class="w-32 rounded-btn border border-border bg-bg p-2 text-sm tabular-nums disabled:opacity-40"
            @input="onNumberInput(s.key, $event)"
          >
          <span class="text-sm text-text-muted" :data-test="`setting-unit-${s.key}`">{{ metaFor(s.key).unit }}</span>
        </template>

        <button
          type="button" :data-test="`setting-save-${s.key}`"
          :disabled="busy || !!errorFor(s.key, drafts[s.key])"
          class="ml-auto rounded-btn px-4 py-2 text-sm bg-primary text-white disabled:opacity-40 hover:bg-primary/90"
          @click="requestSave(s.key)"
        >Enregistrer</button>
      </div>

      <p v-if="s.key === 'commission_rate' && !hidesField(s.key)" class="text-xs text-text-muted" data-test="setting-commission-link">
        Taux unique appliqué tant qu’aucune grille n’est en vigueur. Commission par paliers :
        <NuxtLink to="/tarification" class="font-medium text-primary hover:underline">onglet Tarification</NuxtLink>.
      </p>
      <p v-if="SETTING_HELP[s.key]" class="text-xs text-text-muted text-pretty" :data-test="`setting-help-${s.key}`">
        {{ SETTING_HELP[s.key] }}
      </p>
      <p v-if="!hidesField(s.key) && hintFor(s.key) && !errorFor(s.key, drafts[s.key])" class="text-xs text-text-muted" :data-test="`setting-hint-${s.key}`">
        {{ hintFor(s.key) }}
      </p>
      <p v-if="!hidesField(s.key) && errorFor(s.key, drafts[s.key])" class="text-xs text-danger" :data-test="`setting-error-${s.key}`">
        {{ errorFor(s.key, drafts[s.key]) }}
      </p>
      <p v-if="serverErrorFor(s.key)" role="alert" class="text-xs text-danger text-pretty" :data-test="`setting-server-error-${s.key}`">
        {{ serverErrorFor(s.key) }}
      </p>
    </div>
    </template>

    <ConfirmActionDialog
      :open="pending !== null"
      :title="pending?.title ?? ''"
      :message="pending?.message ?? ''"
      :confirm-label="pending?.confirmLabel ?? 'Confirmer'"
      :confirmation-phrase="pending?.doubleConfirm ? (pending.phrase ?? SMS_DISABLE_PHRASE) : undefined"
      :confirmation-label="pending?.doubleConfirm ? `Saisissez « ${pending.phrase ?? SMS_DISABLE_PHRASE} » pour confirmer` : undefined"
      @confirm="confirmPending"
      @cancel="cancelPending"
    >
      <p v-if="pending?.alert" data-test="confirm-alert" role="alert" class="mb-4 text-sm font-medium text-danger text-pretty">
        {{ pending.alert }}
      </p>
    </ConfirmActionDialog>
  </div>
</template>
