import { describe, it, expect } from 'vitest'
import { seedAuth } from '~/tests/helpers/auth'
import {
  availableParcelDecisions, canDecide, decisionPermissions, isStaleDisputeError, missingPermissionHint,
  PARCEL_DECISIONS, PARCEL_NOTE_MAX, parcelDecisionErrorMessage,
} from '@/features/incidents/lib/parcelDecision'
import type { AdminPermission } from '@/stores/auth'
import type { ParcelDecision } from '@/features/incidents/types/index'

const ALL: ParcelDecision[] = ['HANDED_OVER', 'DELIVERED', 'NOT_HANDED_OVER']
const problem = (status: number, data: Record<string, unknown> = {}, message = `[POST] "x": ${status}`) =>
  Object.assign(new Error(message), { statusCode: status, data })

describe('availableParcelDecisions : le back seul décide des boutons', () => {
  it('rend la liste du back, dans son ordre, quand la décision est autorisée', () => {
    expect(availableParcelDecisions({ parcelDecisionAllowed: true, allowedParcelDecisions: ['HANDED_OVER', 'NOT_HANDED_OVER'] }))
      .toEqual(['HANDED_OVER', 'NOT_HANDED_OVER'])
    expect(availableParcelDecisions({ parcelDecisionAllowed: true, allowedParcelDecisions: ['NOT_HANDED_OVER', 'DELIVERED'] }))
      .toEqual(['NOT_HANDED_OVER', 'DELIVERED'])
  })

  it('rien quand le back refuse, ou sur un ancien back sans les champs', () => {
    expect(availableParcelDecisions({ parcelDecisionAllowed: false, allowedParcelDecisions: ALL })).toEqual([])
    expect(availableParcelDecisions({ allowedParcelDecisions: ALL })).toEqual([])
    expect(availableParcelDecisions({ parcelDecisionAllowed: undefined, allowedParcelDecisions: ALL })).toEqual([])
    expect(availableParcelDecisions({ parcelDecisionAllowed: true })).toEqual([])
    expect(availableParcelDecisions({ parcelDecisionAllowed: true, allowedParcelDecisions: null })).toEqual([])
    expect(availableParcelDecisions({ parcelDecisionAllowed: true, allowedParcelDecisions: [] })).toEqual([])
    expect(availableParcelDecisions(null)).toEqual([])
    expect(availableParcelDecisions(undefined)).toEqual([])
  })

  it('ignore une valeur inconnue et les doublons sans planter', () => {
    const raw = ['FOO', 'DELIVERED', 'DELIVERED'] as unknown as ParcelDecision[]
    expect(availableParcelDecisions({ parcelDecisionAllowed: true, allowedParcelDecisions: raw })).toEqual(['DELIVERED'])
  })
})

describe('droits exigés : miroir de requireParcelDecisionAuthorities', () => {
  it('remis et livré : DISPUTE_RESOLVE et PAYMENT_RELEASE ; pas remis : ADMIN_MANAGE et PAYMENT_REFUND en plus', () => {
    expect(decisionPermissions('HANDED_OVER')).toEqual(['DISPUTE_RESOLVE', 'PAYMENT_RELEASE'])
    expect(decisionPermissions('DELIVERED')).toEqual(['DISPUTE_RESOLVE', 'PAYMENT_RELEASE'])
    expect(decisionPermissions('NOT_HANDED_OVER')).toEqual(['DISPUTE_RESOLVE', 'ADMIN_MANAGE', 'PAYMENT_REFUND'])
  })

  it('canDecide exige toutes les permissions requises', () => {
    const only = (...granted: AdminPermission[]) => (p: AdminPermission) => granted.includes(p)
    expect(canDecide(only('DISPUTE_RESOLVE', 'PAYMENT_RELEASE'), 'DELIVERED')).toBe(true)
    expect(canDecide(only('PAYMENT_RELEASE'), 'DELIVERED')).toBe(false)
    expect(canDecide(only('DISPUTE_RESOLVE', 'ADMIN_MANAGE'), 'NOT_HANDED_OVER')).toBe(false)
    expect(canDecide(only('DISPUTE_RESOLVE', 'ADMIN_MANAGE', 'PAYMENT_REFUND'), 'NOT_HANDED_OVER')).toBe(true)
  })

  it('rôles réels : ADMIN remis et livré mais pas « pas remis », SUPER_ADMIN tout, SUPPORT rien', () => {
    const admin = seedAuth('ADMIN')
    expect(canDecide(admin.can, 'HANDED_OVER')).toBe(true)
    expect(canDecide(admin.can, 'DELIVERED')).toBe(true)
    expect(canDecide(admin.can, 'NOT_HANDED_OVER')).toBe(false)
    const superAdmin = seedAuth('SUPER_ADMIN')
    expect(ALL.every((d) => canDecide(superAdmin.can, d))).toBe(true)
    const support = seedAuth('SUPPORT')
    expect(ALL.some((d) => canDecide(support.can, d))).toBe(false)
    const granted = seedAuth('ADMIN', { ADMIN_MANAGE: true })
    expect(canDecide(granted.can, 'NOT_HANDED_OVER')).toBe(true)
    const revoked = seedAuth('ADMIN', { PAYMENT_RELEASE: false })
    expect(canDecide(revoked.can, 'HANDED_OVER')).toBe(false)
  })

  it('l’indice de droits nomme les permissions qui manquent, sans DISPUTE_RESOLVE', () => {
    expect(missingPermissionHint('HANDED_OVER')).toBe('Droits insuffisants : il faut PAYMENT_RELEASE pour cette décision.')
    expect(missingPermissionHint('DELIVERED')).toBe('Droits insuffisants : il faut PAYMENT_RELEASE pour cette décision.')
    expect(missingPermissionHint('NOT_HANDED_OVER')).toBe('Droits insuffisants : il faut ADMIN_MANAGE et PAYMENT_REFUND pour cette décision.')
  })
})

describe('textes des décisions', () => {
  it('libellés, effets et ton : « pas remis » est destructif et le dit', () => {
    expect(ALL.map((d) => PARCEL_DECISIONS[d].label)).toEqual(['Colis remis', 'Colis livré', 'Colis pas remis'])
    expect(PARCEL_DECISIONS.HANDED_OVER.help).toContain('code de retrait est créé et envoyé')
    expect(PARCEL_DECISIONS.DELIVERED.help).toContain('Le voyageur est payé')
    expect(PARCEL_DECISIONS.NOT_HANDED_OVER.help).toContain('remboursé intégralement')
    expect(PARCEL_DECISIONS.NOT_HANDED_OVER.help).toContain('définitive')
    expect(ALL.map((d) => PARCEL_DECISIONS[d].tone)).toEqual(['primary', 'primary', 'danger'])
    expect(PARCEL_NOTE_MAX).toBe(1000)
  })

  it('aucun tiret cadratin ni demi-cadratin dans les textes', () => {
    const texts = [
      ...ALL.flatMap((d) => [...Object.values(PARCEL_DECISIONS[d]).flat(), missingPermissionHint(d)]),
      ...['dispute-not-open', 'trip-not-departed', 'feature-disabled', 'parcel-decision-permission-required', 'parcel-decision-incompatible', 'parcel-decision-not-allowed']
        .map((code) => parcelDecisionErrorMessage(problem(422, { code }))),
      parcelDecisionErrorMessage(new Error('[POST] boom')),
      parcelDecisionErrorMessage(problem(404)),
      parcelDecisionErrorMessage(problem(403)),
    ]
    for (const t of texts) expect(t).not.toMatch(/[–—]/)
  })
})

describe('erreurs du back', () => {
  it('litige déjà tranché (409, deux codes) : message de resynchronisation', () => {
    const msg = 'Ce litige a déjà été tranché. Les informations viennent d’être rechargées.'
    expect(parcelDecisionErrorMessage(problem(409, { code: 'dispute-not-open', detail: 'Ce litige n’est plus ouvert' }))).toBe(msg)
    expect(parcelDecisionErrorMessage(problem(409, { code: 'dispute-already-resolved' }))).toBe(msg)
  })

  it('trajet pas parti : message clair, toujours en français', () => {
    const msg = 'Le trajet n’est pas encore parti : la livraison ne peut être décidée qu’après le départ.'
    expect(parcelDecisionErrorMessage(problem(422, { code: 'trip-not-departed' }))).toBe(msg)
    expect(parcelDecisionErrorMessage(problem(422, { code: 'trip-not-departed', detail: 'The trip has not left yet.' }))).toBe(msg)
  })

  it('droits refusés : texte de la décision tentée, ou rappel général', () => {
    const e = problem(403, { code: 'parcel-decision-permission-required' })
    expect(parcelDecisionErrorMessage(e, 'NOT_HANDED_OVER')).toBe(missingPermissionHint('NOT_HANDED_OVER'))
    expect(parcelDecisionErrorMessage(e)).toContain('PAYMENT_RELEASE')
    expect(parcelDecisionErrorMessage(e)).toContain('ADMIN_MANAGE et PAYMENT_REFUND')
    expect(parcelDecisionErrorMessage(problem(403))).toBe('Vous n’avez pas les droits pour décider du statut du colis.')
  })

  it('décision incompatible ou non autorisée : le détail du back, sinon un repli', () => {
    expect(parcelDecisionErrorMessage(problem(422, { code: 'parcel-decision-incompatible', detail: 'Cette décision ne correspond pas au statut actuel du colis.' })))
      .toBe('Cette décision ne correspond pas au statut actuel du colis.')
    expect(parcelDecisionErrorMessage(problem(422, { code: 'parcel-decision-incompatible' })))
      .toBe('Cette décision ne correspond plus au statut actuel du colis.')
    expect(parcelDecisionErrorMessage(problem(422, { code: 'parcel-decision-not-allowed', detail: 'Type non éligible.' }))).toBe('Type non éligible.')
    expect(parcelDecisionErrorMessage(problem(422, { code: 'parcel-decision-not-allowed', detail: '  ' })))
      .toBe('Ce litige ne permet pas de décider du statut du colis.')
  })

  it('drapeau éteint et serveur pas à jour', () => {
    expect(parcelDecisionErrorMessage(problem(404, { code: 'feature-disabled', detail: 'Not found' })))
      .toBe('La confirmation de remise et de livraison est désactivée sur cet environnement.')
    expect(parcelDecisionErrorMessage(problem(404))).toBe('Action indisponible : le serveur n’est pas encore à jour.')
    expect(parcelDecisionErrorMessage(problem(405))).toBe('Action indisponible : le serveur n’est pas encore à jour.')
  })

  it('autre erreur : détail, sinon message lisible, sinon repli', () => {
    expect(parcelDecisionErrorMessage(problem(500, { detail: 'Détail du back' }))).toBe('Détail du back')
    expect(parcelDecisionErrorMessage(new Error('Réseau coupé'))).toBe('Réseau coupé')
    expect(parcelDecisionErrorMessage(problem(401))).toBe('Décision impossible pour le moment. Réessayez.')
    expect(parcelDecisionErrorMessage(undefined)).toBe('Décision impossible pour le moment. Réessayez.')
  })

  it('isStaleDisputeError : 409 ou code de litige fermé', () => {
    expect(isStaleDisputeError(problem(409))).toBe(true)
    expect(isStaleDisputeError({ response: { status: 409 } })).toBe(true)
    expect(isStaleDisputeError(problem(422, { code: 'dispute-not-open' }))).toBe(true)
    expect(isStaleDisputeError(problem(422, { code: 'dispute-already-resolved' }))).toBe(true)
    expect(isStaleDisputeError(problem(422, { code: 'parcel-decision-incompatible' }))).toBe(false)
    expect(isStaleDisputeError(null)).toBe(false)
  })
})
