import { describe, it, expect } from 'vitest'
import {
  DECLARATION_DISPUTE_TYPE_LABELS, declarationAuthorLabel, declarationPartyLabel, declarationStageLabel, declarationStatusLabel,
} from '@/features/incidents/lib/declarationLabels'

describe('libellés des déclarations de remise et de livraison', () => {
  it('les cinq types de litige de déclaration ont un libellé', () => {
    expect(DECLARATION_DISPUTE_TYPE_LABELS).toEqual({
      HANDOVER_DENIED: 'Remise niée par le voyageur',
      DELIVERY_DENIED_CONTESTED: 'Livraison niée, contestée par le voyageur',
      HANDOVER_UNCONFIRMED: 'Remise non confirmée',
      DELIVERY_UNCONFIRMED: 'Livraison non confirmée',
      SENDER_NO_SHOW_UNCONTESTED: 'Absence de l’expéditeur non contestée',
    })
  })

  it('étape et déclarant', () => {
    expect(declarationStageLabel('HANDOVER')).toBe('Remise du colis')
    expect(declarationStageLabel('DELIVERY')).toBe('Livraison du colis')
    expect(declarationPartyLabel('SENDER')).toBe('Expéditeur')
    expect(declarationPartyLabel('TRAVELER')).toBe('Voyageur')
  })

  it('auteur : relance automatique pour les litiges de non-confirmation, sinon la partie', () => {
    expect(declarationAuthorLabel('SENDER', 'HANDOVER_UNCONFIRMED')).toBe('Relance automatique')
    expect(declarationAuthorLabel('SENDER', 'DELIVERY_UNCONFIRMED')).toBe('Relance automatique')
    expect(declarationAuthorLabel('SENDER', 'HANDOVER_DENIED')).toBe('Expéditeur')
    expect(declarationAuthorLabel('TRAVELER', null)).toBe('Voyageur')
    expect(declarationAuthorLabel(null, undefined)).toBe('—')
  })

  it('auteur : le champ automatic prime sur le type de litige quand il est présent', () => {
    expect(declarationAuthorLabel('SENDER', 'HANDOVER_DENIED', true)).toBe('Relance automatique')
    expect(declarationAuthorLabel('SENDER', null, true)).toBe('Relance automatique')
    expect(declarationAuthorLabel('SENDER', 'HANDOVER_UNCONFIRMED', false)).toBe('Expéditeur')
    expect(declarationAuthorLabel('TRAVELER', 'DELIVERY_UNCONFIRMED', false)).toBe('Voyageur')
  })

  it('auteur : champ absent ou nul, repli sur la déduction par type', () => {
    expect(declarationAuthorLabel('SENDER', 'DELIVERY_UNCONFIRMED', undefined)).toBe('Relance automatique')
    expect(declarationAuthorLabel('SENDER', 'DELIVERY_UNCONFIRMED', null)).toBe('Relance automatique')
    expect(declarationAuthorLabel('SENDER', 'HANDOVER_DENIED', undefined)).toBe('Expéditeur')
  })

  it('chaque statut connu a son libellé', () => {
    expect(['ASKED', 'PENDING', 'CONFIRMED', 'AUTO_CONFIRMED', 'DENIED', 'CONTESTED', 'WITHDRAWN', 'SUPERSEDED'].map(declarationStatusLabel)).toEqual([
      'Question posée', 'En attente de l’autre partie', 'Confirmée', 'Confirmée automatiquement',
      'Démentie par l’autre partie', 'Litige ouvert', 'Retirée', 'Remplacée',
    ])
  })

  it('valeur inconnue rendue brute, valeur vide en tiret', () => {
    for (const label of [declarationStageLabel, declarationPartyLabel, declarationStatusLabel]) {
      expect(label('NOUVEAU')).toBe('NOUVEAU')
      expect(label(null)).toBe('—')
      expect(label(undefined)).toBe('—')
      expect(label('')).toBe('—')
    }
  })

  it('aucun tiret cadratin dans les libellés', () => {
    const texts = [
      ...Object.values(DECLARATION_DISPUTE_TYPE_LABELS),
      ...['HANDOVER', 'DELIVERY'].map(declarationStageLabel),
      ...['SENDER', 'TRAVELER'].map(declarationPartyLabel),
      ...['ASKED', 'PENDING', 'CONFIRMED', 'AUTO_CONFIRMED', 'DENIED', 'CONTESTED', 'WITHDRAWN', 'SUPERSEDED'].map(declarationStatusLabel),
    ]
    for (const t of texts) expect(t).not.toMatch(/[–—]/)
  })
})
