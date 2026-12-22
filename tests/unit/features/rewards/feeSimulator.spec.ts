/** Exemple chiffré sous le pourcentage : frais avant et après la remise, minimum compris. */
import { describe, it, expect } from 'vitest'
import {
  gridFee, feeBeforeDiscount, feeAfterDiscount, simulateExamples, flatGrid, toFeeGrid, EXAMPLE_NETS,
} from '@/features/rewards/lib/feeSimulator'

/** Grille 7 / 6 / 5 % à 0, 100 et 300 €, minimum 1 € : celle que le back propose par défaut. */
const GRID = { tiers: [{ fromEur: 0, rate: 0.07 }, { fromEur: 100, rate: 0.06 }, { fromEur: 300, rate: 0.05 }], minimumEur: 1 }

describe('gridFee : commission marginale par tranche', () => {
  it('une seule tranche : net × taux', () => {
    expect(gridFee(20, GRID.tiers)).toBeCloseTo(1.4, 6)
  })
  it('plusieurs tranches : chaque tranche ne taxe que sa part', () => {
    expect(gridFee(200, GRID.tiers)).toBeCloseTo(7 + 6, 6)
    expect(gridFee(400, GRID.tiers)).toBeCloseTo(7 + 12 + 5, 6)
  })
  it('tranches données dans le désordre : triées', () => {
    expect(gridFee(200, [...GRID.tiers].reverse())).toBeCloseTo(13, 6)
  })
  it('sans tranche : 0', () => {
    expect(gridFee(50, [])).toBe(0)
  })
})

describe('feeBeforeDiscount : le minimum vaut aussi avant la remise', () => {
  it('relève une commission sous le minimum', () => {
    expect(feeBeforeDiscount(10, GRID)).toBe(1)
  })
  it('laisse passer une commission au-dessus du minimum, arrondie au centime', () => {
    expect(feeBeforeDiscount(50, GRID)).toBe(3.5)
    expect(feeBeforeDiscount(33.33, GRID)).toBe(2.33)
  })
  it('taux unique sans minimum (aucune grille en vigueur)', () => {
    expect(feeBeforeDiscount(20, flatGrid(0.05))).toBe(1)
    expect(feeBeforeDiscount(2, flatGrid(0.05))).toBe(0.1)
  })
})

describe('feeAfterDiscount : sur les frais', () => {
  it('frais × (1 − p), puis le minimum', () => {
    expect(feeAfterDiscount(200, GRID, 80, 'fee')).toBe(2.6)
  })
  it('le minimum relève une commission devenue trop petite', () => {
    expect(feeAfterDiscount(20, GRID, 80, 'fee')).toBe(1)
    expect(feeAfterDiscount(50, GRID, 80, 'fee')).toBe(1)
  })
  it('100 % : zéro, le minimum ne s’applique pas à un zéro', () => {
    expect(feeAfterDiscount(20, GRID, 100, 'fee')).toBe(0)
    expect(feeAfterDiscount(200, GRID, 100, 'fee')).toBe(0)
  })
  it('sans minimum, la remise passe telle quelle', () => {
    expect(feeAfterDiscount(20, flatGrid(0.05), 80, 'fee')).toBe(0.2)
  })
})

describe('feeAfterDiscount : sur le prix de l’envoi (ancien)', () => {
  it('frais − p × (net + frais), plancher 0', () => {
    // 200 € : taux effectif 0,065 ; remise = arrondi à 3 décimales de 0,05 × 1,065 = 0,053 ;
    // frais = 200 × (0,065 − 0,053) = 2,40 (comme le back, et non 2,35 sans les arrondis)
    expect(feeAfterDiscount(200, GRID, 5, 'price')).toBe(2.4)
  })
  it('la remise du prix absorbe les frais d’un petit colis : 0, jamais négatif', () => {
    expect(feeAfterDiscount(20, GRID, 20, 'price')).toBe(0)
    expect(feeAfterDiscount(20, GRID, 80, 'price')).toBe(0)
  })
  it('le minimum s’applique à un reste positif', () => {
    // 20 € : frais 1 (minimum), prix 21, 4 % = 0,84 : reste 0,16, relevé à 1
    expect(feeAfterDiscount(20, GRID, 4, 'price')).toBe(1)
  })
})

describe('arrondis du back (taux effectif à 6 décimales, remise sur le prix à 3)', () => {
  it('remise sur les frais : remise = taux effectif × p arrondi à 6 décimales', () => {
    // 50 € : frais 3,50, taux effectif 0,07, remise 0,056, 50 × 0,014 = 0,70 puis minimum 1,00
    expect(feeAfterDiscount(50, GRID, 80, 'fee')).toBe(1)
    // 200 € à 33 % : taux 0,065, remise 0,02145, 200 × 0,04355 = 8,71
    expect(feeAfterDiscount(200, GRID, 33, 'fee')).toBe(8.71)
  })
  it('remise sur le prix : arrondie à 3 décimales, donc au dixième de point', () => {
    // 20 € à 4 % : taux 0,07, remise 0,04 × 1,07 = 0,0428 → 0,043, 20 × 0,027 = 0,54 puis minimum 1,00
    expect(feeAfterDiscount(20, GRID, 4, 'price')).toBe(1)
    // 200 € à 10 % : 0,1 × 1,065 = 0,1065 → 0,107 (demi vers le haut) > 0,065 : zéro
    expect(feeAfterDiscount(200, GRID, 10, 'price')).toBe(0)
    // 200 € à 3 % : 0,03 × 1,065 = 0,03195 → 0,032, 200 × 0,033 = 6,60
    expect(feeAfterDiscount(200, GRID, 3, 'price')).toBe(6.6)
  })
})

describe('arrondi au centime', () => {
  it('un demi-centime exact monte, comme le back', () => {
    const grid = { tiers: [{ fromEur: 0, rate: 0.05 }, { fromEur: 150, rate: 0.04 }], minimumEur: 1 }
    expect(feeBeforeDiscount(200, grid)).toBe(9.5)
    expect(feeAfterDiscount(200, grid, 1, 'fee')).toBe(9.41)
  })
})

describe('simulateExamples', () => {
  it('trois colis à 20, 50 et 200 €', () => {
    expect([...EXAMPLE_NETS]).toEqual([20, 50, 200])
    expect(simulateExamples(GRID, 80, 'fee')).toEqual([
      { net: 20, before: 1.4, after: 1 },
      { net: 50, before: 3.5, after: 1 },
      { net: 200, before: 13, after: 2.6 },
    ])
  })
  it('pourcentage illisible : aucune ligne', () => {
    expect(simulateExamples(GRID, Number.NaN, 'fee')).toEqual([])
  })
})

describe('toFeeGrid : la grille en vigueur, sinon le taux unique', () => {
  const current = {
    id: 'g1', effectiveFrom: '2026-10-01T08:00:00',
    tiers: [{ fromEur: '0', rate: '0.07' }, { fromEur: 100, rate: 0.06 }],
    minimums: { EUR: '1.00', XOF: 650 },
  }
  it('grille en vigueur : tranches en nombres et minimum en euros', () => {
    expect(toFeeGrid(current, '0.05')).toEqual({
      tiers: [{ fromEur: 0, rate: 0.07 }, { fromEur: 100, rate: 0.06 }], minimumEur: 1,
    })
  })
  it('aucune grille : taux unique `commission_rate`, sans minimum', () => {
    expect(toFeeGrid(null, '0.05')).toEqual({ tiers: [{ fromEur: 0, rate: 0.05 }], minimumEur: 0 })
  })
  it('ni grille ni taux lisible : null, l’exemple n’est pas affiché', () => {
    expect(toFeeGrid(null, null)).toBeNull()
    expect(toFeeGrid(undefined, 'abc')).toBeNull()
  })
  it('grille sans minimum en euros : 0', () => {
    expect(toFeeGrid({ ...current, minimums: {} }, null)?.minimumEur).toBe(0)
  })
})
