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
    // 200 € : frais 13, prix 213, 5 % du prix = 10,65 : reste 2,35
    expect(feeAfterDiscount(200, GRID, 5, 'price')).toBe(2.35)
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
