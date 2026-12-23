import { describe, it, expect } from 'vitest'
import {
  bpToPercentText, percentTextToBp, minutesToCooldown, cooldownToMinutes,
  wheelDraftFrom, wheelBody, validateWheel, lostRows, seriesWinPercent, goldSeriesCostEur, newPrize,
  objectivesDraftFrom, objectivesBody, validateChances,
  displayDraftFrom, displayBody, validateDisplay,
  countriesBody, normalizeServerField, prizeLabel, formatWinPercent, normalizeWheels, normalizeWheelStats,
} from '@/features/rewards/lib/wheelForm'
import { WHEELS } from './wheelFixtures'

describe('pourcentage <-> points de base', () => {
  it('conversion sans perte, jusqu’à deux décimales', () => {
    expect(bpToPercentText(200)).toBe('2')
    expect(bpToPercentText(1250)).toBe('12.5')
    expect(bpToPercentText(1)).toBe('0.01')
    expect(percentTextToBp('12,5')).toBe(1250)
    expect(percentTextToBp('0.01')).toBe(1)
    expect(percentTextToBp('100')).toBe(10000)
    for (const bp of [1, 7, 199, 1234, 9999, 10000]) expect(percentTextToBp(bpToPercentText(bp))).toBe(bp)
  })
  it('refuse une troisième décimale et le texte illisible', () => {
    expect(percentTextToBp('0.005')).toBeNull()
    expect(percentTextToBp('')).toBeNull()
    expect(percentTextToBp('abc')).toBeNull()
  })
})

describe('attente en heures ou en minutes', () => {
  it('heures quand c’est rond, minutes sinon', () => {
    expect(minutesToCooldown(300)).toEqual({ value: '5', unit: 'h' })
    expect(minutesToCooldown(90)).toEqual({ value: '90', unit: 'min' })
    expect(cooldownToMinutes('5', 'h')).toBe(300)
    expect(cooldownToMinutes('1,5', 'h')).toBe(90)
    expect(cooldownToMinutes('45', 'min')).toBe(45)
    expect(cooldownToMinutes('0.001', 'h')).toBeNull()
    expect(cooldownToMinutes('4.5', 'min')).toBeNull()
    expect(cooldownToMinutes('', 'h')).toBeNull()
  })
})

describe('roue : brouillon et corps', () => {
  it('aller-retour identique, roue normale', () => {
    const body = wheelBody('normal', wheelDraftFrom('normal', WHEELS.normal))
    expect(body).toEqual(WHEELS.normal)
  })
  it('aller-retour identique, roue en or (solde sans validité)', () => {
    const body = wheelBody('gold', wheelDraftFrom('gold', WHEELS.gold))
    expect(body).toEqual(WHEELS.gold)
    expect(body.prizes[0]).not.toHaveProperty('validityDays')
    expect(body).not.toHaveProperty('cooldownMinutes')
  })
  it('un pourcentage à virgule repasse en points de base exacts', () => {
    const d = wheelDraftFrom('normal', WHEELS.normal)
    d.prizes[0]!.probability = '2,5'
    d.cooldownValue = '90'
    d.cooldownUnit = 'min'
    const body = wheelBody('normal', d)
    expect(body.prizes[0]!.probabilityBp).toBe(250)
    expect((body as { cooldownMinutes: number }).cooldownMinutes).toBe(90)
  })
  it('un lot ajouté n’a pas d’identifiant', () => {
    const d = wheelDraftFrom('normal', WHEELS.normal)
    d.prizes.push({ ...newPrize('normal'), value: '10', probability: '1' })
    expect(wheelBody('normal', d).prizes[4]).toEqual({
      type: 'FEE_CODE', percent: 10, validityDays: 14, probabilityBp: 100, audience: 'ALL', active: true,
    })
  })
})

describe('validation de la roue', () => {
  const normal = () => wheelDraftFrom('normal', WHEELS.normal)
  const gold = () => wheelDraftFrom('gold', WHEELS.gold)

  it('les valeurs par défaut sont valides', () => {
    expect(validateWheel('normal', normal())).toEqual({})
    expect(validateWheel('gold', gold())).toEqual({})
  })
  it('bornes des réglages', () => {
    const d = normal()
    Object.assign(d, { chances: '11', monthlyWinCap: '0', minAge: '17', chancesExpiryDays: '366', cooldownValue: '4', cooldownUnit: 'min' })
    expect(Object.keys(validateWheel('normal', d)).sort()).toEqual(['chances', 'chancesExpiryDays', 'cooldownMinutes', 'minAge', 'monthlyWinCap'])
    d.cooldownValue = '721'
    d.cooldownUnit = 'h'
    expect(validateWheel('normal', d).cooldownMinutes).toBeDefined()
    d.cooldownValue = '12'
    expect(validateWheel('normal', d).cooldownMinutes).toBeUndefined()
    d.cooldownValue = '5'
    d.cooldownUnit = 'min'
    expect(validateWheel('normal', d).cooldownMinutes).toBeUndefined()
  })
  it('plafond de gains en solde seulement sur la roue en or', () => {
    const d = gold()
    d.monthlyWalletWinCap = '101'
    expect(validateWheel('gold', d).monthlyWalletWinCap).toBeDefined()
    expect(validateWheel('normal', { ...normal(), monthlyWalletWinCap: '999' }).monthlyWalletWinCap).toBeUndefined()
  })
  it('bornes d’un lot : pourcentage, montant, validité, probabilité', () => {
    const d = gold()
    d.prizes[0]!.value = '0.4'
    d.prizes[1]!.value = '20.01'
    d.prizes[3]!.value = '101'
    d.prizes[3]!.validityDays = '0'
    d.prizes[4]!.probability = '0'
    const e = validateWheel('gold', d)
    expect(e['prizes[0].amount']).toBeDefined()
    expect(e['prizes[1].amount']).toBeDefined()
    expect(e['prizes[3].percent']).toBeDefined()
    expect(e['prizes[3].validityDays']).toBeDefined()
    expect(e['prizes[4].probabilityBp']).toBeDefined()
    d.prizes[0]!.value = '0,50'
    d.prizes[1]!.value = '20'
    expect(validateWheel('gold', d)['prizes[0].amount']).toBeUndefined()
    expect(validateWheel('gold', d)['prizes[1].amount']).toBeUndefined()
  })
  it('le solde n’existe que sur la roue en or et pour les voyageurs', () => {
    const d = gold()
    d.prizes[0]!.audience = 'ALL'
    expect(validateWheel('gold', d)['prizes[0].audience']).toBeDefined()
    const n = normal()
    n.prizes[0]!.type = 'WALLET'
    n.prizes[0]!.audience = 'TRAVELER'
    n.prizes[0]!.value = '1'
    expect(validateWheel('normal', n)['prizes[0].type']).toBeDefined()
  })
  it('neuf lots actifs au plus PAR public, « tous » comptant dans chacun', () => {
    const d = gold()
    d.prizes = []
    // 4 « tous » + 5 voyageurs = 9 voyageurs, 4 expéditeurs : accepté
    for (let i = 0; i < 4; i++) d.prizes.push({ ...newPrize('gold'), value: '10', probability: '1', audience: 'ALL' })
    for (let i = 0; i < 5; i++) d.prizes.push({ ...newPrize('gold'), value: '10', probability: '1', audience: 'TRAVELER' })
    expect(validateWheel('gold', d).prizes).toBeUndefined()
    d.prizes.push({ ...newPrize('gold'), value: '10', probability: '1', audience: 'TRAVELER' })
    expect(validateWheel('gold', d).prizes).toContain('voyageurs')
    expect(validateWheel('gold', d).prizes).not.toContain('expéditeurs')
    // 9 voyageurs + 9 expéditeurs : 18 lots actifs au total, mais chaque public reste à 9
    d.prizes = []
    for (let i = 0; i < 9; i++) d.prizes.push({ ...newPrize('gold'), value: '10', probability: '1', audience: 'TRAVELER' })
    for (let i = 0; i < 9; i++) d.prizes.push({ ...newPrize('gold'), value: '10', probability: '1', audience: 'SENDER' })
    expect(validateWheel('gold', d).prizes).toBeUndefined()
  })
  it('gains en solde par mois : au plus les gains par mois', () => {
    const d = gold()
    d.monthlyWalletWinCap = '5'
    expect(validateWheel('gold', d).monthlyWalletWinCap).toContain('au plus')
    d.monthlyWalletWinCap = '4'
    expect(validateWheel('gold', d).monthlyWalletWinCap).toBeUndefined()
    d.monthlyWinCap = ''
    d.monthlyWalletWinCap = '5'
    expect(validateWheel('gold', d).monthlyWalletWinCap).toBeUndefined()
  })
  it('neuf lots actifs au plus ; un lot éteint ne compte pas', () => {
    const d = normal()
    for (let i = 0; i < 6; i++) d.prizes.push({ ...newPrize('normal'), value: '10', probability: '0.01' })
    expect(d.prizes.filter(p => p.active)).toHaveLength(10)
    expect(validateWheel('normal', d).prizes).toContain('9')
    d.prizes[9]!.active = false
    expect(validateWheel('normal', d).prizes).toBeUndefined()
  })
  it('somme des lots actifs strictement sous 100 %, « tous » comptant dans chaque public', () => {
    const d = gold()
    // tous : 20 % ; voyageurs : 25 % -> 45 %
    d.prizes[3]!.probability = '99'
    expect(validateWheel('gold', d).prizes).toContain('voyageurs')
    d.prizes[3]!.probability = '50'
    d.prizes[4]!.probability = '5'
    expect(validateWheel('gold', d).prizes).toBeUndefined()
    // 100 % pile est refusé : « perdu » doit rester possible
    d.prizes[3]!.probability = '95'
    d.prizes[4]!.probability = '5'
    d.prizes[0]!.active = false
    d.prizes[1]!.active = false
    d.prizes[2]!.active = false
    expect(validateWheel('gold', d).prizes).toBeDefined()
    d.prizes[4]!.probability = '4.99'
    expect(validateWheel('gold', d).prizes).toBeUndefined()
  })
})

describe('résumé chiffré', () => {
  it('perdu = reste à 100 %', () => {
    const d = wheelDraftFrom('normal', WHEELS.normal)
    expect(lostRows(d.prizes)).toEqual([{ audience: 'ALL', bp: 6000 }])
  })
  it('perdu par public quand ils diffèrent', () => {
    const d = wheelDraftFrom('gold', WHEELS.gold)
    expect(lostRows(d.prizes)).toEqual([{ audience: 'SENDER', bp: 8000 }, { audience: 'TRAVELER', bp: 5500 }])
  })
  it('chance de gagner une série : 1 − perdu^chances', () => {
    expect(Math.round(seriesWinPercent(3, 6000)!)).toBe(78)
    expect(seriesWinPercent(1, 6000)).toBeCloseTo(40)
    expect(seriesWinPercent(Number.NaN, 6000)).toBeNull()
  })
  it('coût moyen d’une série or : solde seulement, voyageur', () => {
    const d = wheelDraftFrom('gold', WHEELS.gold)
    // 3 chances × (1 × 15 % + 2 × 8 % + 5 × 2 %) = 3 × 0,41
    expect(goldSeriesCostEur(3, d.prizes)).toBe(1.23)
    d.prizes[2]!.active = false
    expect(goldSeriesCostEur(3, d.prizes)).toBe(0.93)
    expect(goldSeriesCostEur(Number.NaN, d.prizes)).toBeNull()
  })
  it('libellé d’un lot', () => {
    const d = wheelDraftFrom('gold', WHEELS.gold)
    expect(prizeLabel(d.prizes[0]!)).toBe('1 € de solde')
    expect(prizeLabel(d.prizes[3]!)).toBe('-80 % sur les frais')
    expect(prizeLabel(d.prizes[4]!)).toBe('Frais offerts')
    expect(prizeLabel(newPrize('normal'))).toBe('Nouveau lot')
  })
})

describe('objectifs et sources or', () => {
  it('aller-retour et bornes 1 à 10', () => {
    const d = objectivesDraftFrom(WHEELS.objectives)
    expect(objectivesBody(d)).toEqual(WHEELS.objectives)
    expect(validateChances(d)).toEqual({})
    d[0]!.chances = '0'
    d[1]!.chances = '11'
    d[2]!.chances = '1,5'
    expect(Object.keys(validateChances(d))).toEqual(['[0].chances', '[1].chances', '[2].chances'])
  })
})

describe('affichage', () => {
  it('aller-retour et bornes', () => {
    const d = displayDraftFrom(WHEELS.display)
    expect(displayBody(d)).toEqual(WHEELS.display)
    expect(validateDisplay(d)).toEqual({})
    d.maxPerDay = '0'
    d.laterBeforePause = ''
    d.pauseDays = '1,5'
    d.moments[0]!.delaySeconds = '61'
    d.moments[1]!.delaySeconds = '-1'
    expect(Object.keys(validateDisplay(d)).sort()).toEqual(
      ['laterBeforePause', 'maxPerDay', 'moments[0].delaySeconds', 'moments[1].delaySeconds', 'pauseDays'])
    d.maxPerDay = '21'
    d.laterBeforePause = '21'
    d.pauseDays = '91'
    expect(Object.keys(validateDisplay(d))).toEqual(expect.arrayContaining(['maxPerDay', 'laterBeforePause', 'pauseDays']))
    d.maxPerDay = '20'
    d.laterBeforePause = '20'
    d.pauseDays = '90'
    expect(validateDisplay(d).maxPerDay).toBeUndefined()
    expect(validateDisplay(d).pauseDays).toBeUndefined()
    d.moments[0]!.delaySeconds = '0'
    d.moments[1]!.delaySeconds = '60'
    expect(validateDisplay(d)['moments[0].delaySeconds']).toBeUndefined()
    expect(validateDisplay(d)['moments[1].delaySeconds']).toBeUndefined()
  })
  it('le contenu or n’est permis que pour « Colis livré »', () => {
    const d = displayDraftFrom(WHEELS.display)
    d.moments[0]!.content = 'GOLD'
    expect(validateDisplay(d)['moments[0].content']).toBeDefined()
    expect(validateDisplay(d)['moments[1].content']).toBeUndefined()
  })
})

describe('pays et chemins du serveur', () => {
  it('le corps ne porte pas le statut juridique, en lecture seule', () => {
    expect(countriesBody(WHEELS.countries)[1]).toEqual({ callingCode: '221', country: 'SN', open: false })
  })
  it('chemin renvoyé par le serveur, avec ou sans le nom de la section', () => {
    expect(normalizeServerField('objectives[2].chances')).toBe('[2].chances')
    expect(normalizeServerField('[2].chances')).toBe('[2].chances')
    expect(normalizeServerField('goldSources[0].chances')).toBe('[0].chances')
    expect(normalizeServerField('prizes[2].probabilityBp')).toBe('prizes[2].probabilityBp')
  })
})

describe('affichage du pourcentage et lecture défensive', () => {
  it('une décimale, 100 seulement si c’est exact', () => {
    expect(formatWinPercent(78.4)).toBe('78,4')
    expect(formatWinPercent(48)).toBe('48,0')
    expect(formatWinPercent(99.96)).toBe('99,9')
    expect(formatWinPercent(99.999)).toBe('99,9')
    expect(formatWinPercent(100)).toBe('100')
  })
  it('le message d’attente dit « 5 min »', () => {
    const d = wheelDraftFrom('normal', WHEELS.normal)
    d.cooldownValue = '4'
    d.cooldownUnit = 'min'
    expect(validateWheel('normal', d).cooldownMinutes).toContain('5 min')
    expect(validateWheel('normal', d).cooldownMinutes).not.toContain('0,08')
  })
  it('listes absentes = listes vides', () => {
    const w = normalizeWheels({})
    expect(w.normal.prizes).toEqual([])
    expect(w.gold.prizes).toEqual([])
    expect([w.objectives, w.goldSources, w.countries, w.display.moments]).toEqual([[], [], [], []])
    expect(normalizeWheels(undefined).display.maxPerDay).toBe(0)
    expect(normalizeWheelStats({ month: '2027-01' } as never)).toMatchObject({ moments: [], suspicious: [] })
  })
})
