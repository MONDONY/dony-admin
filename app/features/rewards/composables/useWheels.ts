import { computed, nextTick, ref, watch } from 'vue'
import { wheelsService } from '@/features/rewards/services/wheelsService'
import { REWARDS_UNAVAILABLE } from '@/features/rewards/types/index'
import type {
  CountrySetting, DraftSection, GoldWheel, NormalWheel, WheelKind, WheelSection, WheelStats, WheelsSettings,
} from '@/features/rewards/types/wheel'
import {
  countriesBody, displayBody, displayDraftFrom, normalizeServerField, normalizeWheelStats, normalizeWheels, objectivesBody, objectivesDraftFrom,
  validateChances, validateDisplay, validateWheel, wheelBody, wheelDraftFrom,
  type DisplayDraft, type GoldSourceDraft, type ObjectiveDraft, type WheelDraft, type WheelErrors,
} from '@/features/rewards/lib/wheelForm'
import { extractProblemMessage } from '@/lib/problemDetail'
import { isEndpointMissing } from '@/lib/endpointMissing'

export interface WheelDrafts {
  normal: WheelDraft
  gold: WheelDraft
  objectives: ObjectiveDraft[]
  goldSources: GoldSourceDraft[]
  countries: CountrySetting[]
  display: DisplayDraft
}

/** Section du brouillon → route `PUT /admin/rewards/wheels/{route}`. */
const ROUTES: Record<DraftSection, WheelSection> = {
  normal: 'normal', gold: 'gold', objectives: 'objectives', goldSources: 'gold-sources',
  countries: 'countries', display: 'display',
}
const SECTION_LABELS: Record<DraftSection, string> = {
  normal: 'Roue normale', gold: 'Roue en or', objectives: 'Objectifs', goldSources: 'Sources de la roue en or',
  countries: 'Pays', display: 'Affichage',
}

const BLANK_NORMAL: NormalWheel = { active: false, chances: 0, cooldownMinutes: 0, monthlyWinCap: 0, minAge: 0, chancesExpiryDays: 0, prizes: [] }
const BLANK_GOLD: GoldWheel = { active: false, chances: 0, monthlyWinCap: 0, monthlyWalletWinCap: 0, minAge: 0, chancesExpiryDays: 0, prizes: [] }

function draftsFrom(s: WheelsSettings): WheelDrafts {
  return {
    normal: wheelDraftFrom('normal', s.normal),
    gold: wheelDraftFrom('gold', s.gold),
    objectives: objectivesDraftFrom(s.objectives),
    goldSources: objectivesDraftFrom(s.goldSources),
    countries: s.countries.map(c => ({ ...c })),
    display: displayDraftFrom(s.display),
  }
}

/** Corps du PUT d'une section, depuis un brouillon sans erreur. */
function bodyOf(section: DraftSection, d: WheelDrafts) {
  switch (section) {
    case 'normal': return wheelBody('normal', d.normal)
    case 'gold': return wheelBody('gold', d.gold)
    case 'objectives': return objectivesBody(d.objectives)
    case 'goldSources': return objectivesBody(d.goldSources)
    case 'countries': return countriesBody(d.countries)
    case 'display': return displayBody(d.display)
  }
}

function localErrors(section: DraftSection, d: WheelDrafts): WheelErrors {
  switch (section) {
    case 'normal': return validateWheel('normal', d.normal)
    case 'gold': return validateWheel('gold', d.gold)
    case 'objectives': return validateChances(d.objectives)
    case 'goldSources': return validateChances(d.goldSources)
    case 'display': return validateDisplay(d.display)
    default: return {}
  }
}

/** Chemins que les formulaires affichent sous un champ ; le reste des refus du serveur va dans un bandeau. */
function renderedKeys(section: DraftSection, d: WheelDrafts): Set<string> {
  const keys = new Set<string>()
  const rows = (n: number, fields: string[], prefix = '') => {
    for (let i = 0; i < n; i++) for (const f of fields) keys.add(`${prefix}[${i}].${f}`)
  }
  switch (section) {
    case 'normal':
    case 'gold': {
      const own = section === 'normal' ? 'cooldownMinutes' : 'monthlyWalletWinCap'
      ;['chances', own, 'monthlyWinCap', 'minAge', 'chancesExpiryDays', 'prizes'].forEach(k => keys.add(k))
      // Seuls les champs réellement affichés pour la ligne : le public n'existe que sur la roue en or,
      // pourcentage et validité que pour un code, montant que pour le solde.
      d[section].prizes.forEach((p, i) => {
        const shown = ['probabilityBp', 'type', ...(p.type === 'WALLET' ? ['amount'] : ['percent', 'validityDays']),
          ...(section === 'gold' ? ['audience'] : [])]
        shown.forEach(f => keys.add(`prizes[${i}].${f}`))
      })
      break
    }
    case 'objectives': rows(d.objectives.length, ['chances']); break
    case 'goldSources': rows(d.goldSources.length, ['chances']); break
    case 'display':
      ['maxPerDay', 'laterBeforePause', 'pauseDays'].forEach(k => keys.add(k))
      rows(d.display.moments.length, ['delaySeconds', 'content'], 'moments')
      break
  }
  return keys
}

/**
 * État des onglets Roue normale, Roue en or, Objectifs et Affichage : réglages enregistrés, un
 * brouillon par section, enregistrement section par section. `unavailable` : back sans les routes
 * (règle des PR jumelles), mention discrète ; les onglets du parrainage ne dépendent pas de cet état.
 */
export function useWheels() {
  const saved = ref<WheelsSettings | null>(null)
  const drafts = ref<WheelDrafts>(draftsFrom({
    normal: BLANK_NORMAL, gold: BLANK_GOLD, objectives: [], goldSources: [], countries: [],
    display: { maxPerDay: 0, laterBeforePause: 0, pauseDays: 0, moments: [] },
  }))
  const stats = ref<WheelStats | null>(null)

  const loaded = ref(false)
  const isLoading = ref(false)
  const saving = ref(false)
  const unavailable = ref(false)
  const error = ref<string | null>(null)
  const message = ref<string | null>(null)
  const statsError = ref<string | null>(null)
  const statsUnavailable = ref(false)
  const serverErrors = ref<Partial<Record<DraftSection, WheelErrors>>>({})

  watch(drafts, () => {
    serverErrors.value = {}
    message.value = null
  }, { deep: true })

  /** Erreurs d'une section : saisies locales, puis refus du serveur sur un champ. */
  function errorsOf(section: DraftSection): WheelErrors {
    return { ...localErrors(section, drafts.value), ...serverErrors.value[section] }
  }

  /** Refus du serveur sur un champ qu'aucun formulaire n'affiche : dit en bandeau, avec son chemin. */
  function orphanErrorsOf(section: DraftSection): string[] {
    const known = renderedKeys(section, drafts.value)
    return Object.entries(serverErrors.value[section] ?? {})
      .filter(([k]) => !known.has(k))
      .map(([k, m]) => `${SECTION_LABELS[section]} : ${m} (${k})`)
  }

  function dirtyOf(section: DraftSection): boolean {
    if (!saved.value) return false
    const before = draftsFrom(saved.value)
    if (Object.keys(localErrors(section, drafts.value)).length > 0) {
      return JSON.stringify(drafts.value[section]) !== JSON.stringify(before[section])
    }
    return JSON.stringify(bodyOf(section, drafts.value)) !== JSON.stringify(bodyOf(section, before))
  }

  function canSave(sections: readonly DraftSection[]): boolean {
    if (!loaded.value || saving.value) return false
    const dirty = sections.filter(dirtyOf)
    return dirty.length > 0 && dirty.every(s => Object.keys(localErrors(s, drafts.value)).length === 0)
  }

  async function loadStats() {
    statsError.value = null
    statsUnavailable.value = false
    try {
      stats.value = normalizeWheelStats(await wheelsService.stats())
    } catch (e) {
      stats.value = null
      if (isEndpointMissing(e)) statsUnavailable.value = true
      else statsError.value = extractProblemMessage(e, 'Impossible de charger le suivi de la roue')
    }
  }

  async function load() {
    isLoading.value = true
    error.value = null
    try {
      const [settings] = await Promise.all([wheelsService.get(), loadStats()])
      saved.value = normalizeWheels(settings)
      drafts.value = draftsFrom(saved.value)
      unavailable.value = false
      loaded.value = true
    } catch (e) {
      if (isEndpointMissing(e)) unavailable.value = true
      else error.value = extractProblemMessage(e, 'Impossible de charger les réglages de la roue')
    } finally {
      isLoading.value = false
    }
  }

  /** Enregistre une section déjà validée ; remplace son brouillon par ce que le back a gardé. */
  async function putSection(section: DraftSection, body: ReturnType<typeof bodyOf>): Promise<boolean> {
    try {
      const res = await wheelsService.update(ROUTES[section], body)
      saved.value = normalizeWheels({ ...saved.value!, [section]: res } as WheelsSettings)
      const fresh = draftsFrom(saved.value)
      drafts.value = { ...drafts.value, [section]: fresh[section] }
      return true
    } catch (e) {
      const data = (e as { data?: { field?: unknown } } | undefined)?.data
      if (isEndpointMissing(e)) {
        error.value = REWARDS_UNAVAILABLE
      } else if (typeof data?.field === 'string') {
        serverErrors.value = {
          ...serverErrors.value,
          [section]: { [normalizeServerField(data.field)]: extractProblemMessage(e, 'Valeur refusée') },
        }
      } else {
        error.value = extractProblemMessage(e, 'Enregistrement impossible')
      }
      return false
    }
  }

  /** Enregistre les sections modifiées d'un onglet, l'une après l'autre ; s'arrête à la première refusée. */
  async function save(sections: readonly DraftSection[]): Promise<boolean> {
    if (!canSave(sections)) return false
    saving.value = true
    error.value = null
    message.value = null
    let ok = true
    try {
      for (const section of sections.filter(dirtyOf)) {
        ok = await putSection(section, bodyOf(section, drafts.value))
        if (!ok) break
      }
      if (ok) {
        // Le remplacement des brouillons déclenche l'observateur au prochain tick : le message
        // ne doit être posé qu'après, sinon il serait effacé aussitôt.
        await nextTick()
        message.value = 'Réglages enregistrés.'
        await loadStats()
      }
      return ok
    } finally {
      saving.value = false
    }
  }

  /**
   * Arrêt immédiat d'une roue : envoie les réglages ENREGISTRÉS avec `active: false`, sans attendre
   * « Enregistrer » et sans emporter les modifications en cours de saisie.
   */
  async function stop(kind: WheelKind): Promise<boolean> {
    if (!saved.value || saving.value) return false
    saving.value = true
    error.value = null
    message.value = null
    try {
      const current = draftsFrom(saved.value)[kind]
      const body = wheelBody(kind, { ...current, active: false })
      const res = await wheelsService.update(kind, body)
      saved.value = normalizeWheels({ ...saved.value, [kind]: res } as WheelsSettings)
      drafts.value[kind].active = false
      await nextTick()
      message.value = kind === 'gold' ? 'Roue en or arrêtée.' : 'Roue normale arrêtée.'
      return true
    } catch (e) {
      error.value = isEndpointMissing(e) ? REWARDS_UNAVAILABLE : extractProblemMessage(e, 'Arrêt impossible')
      return false
    } finally {
      saving.value = false
    }
  }

  const savedActive = computed(() => ({
    normal: saved.value?.normal.active ?? false,
    gold: saved.value?.gold.active ?? false,
  }))

  return {
    saved, drafts, stats, loaded, isLoading, saving, unavailable, error, message, statsError, statsUnavailable,
    savedActive, serverErrors, load, save, stop, errorsOf, orphanErrorsOf, dirtyOf, canSave,
    unavailableMessage: REWARDS_UNAVAILABLE,
  }
}
