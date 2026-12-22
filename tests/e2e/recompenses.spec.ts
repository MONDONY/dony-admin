import { test, expect, type Page } from '@playwright/test'

const ADMIN = { id: 'a1', email: 'admin.1@yadony.com', role: 'ADMIN', status: 'ACTIVE', mustChangePassword: false, permissionOverrides: {} }
const SUPPORT = { ...ADMIN, role: 'SUPPORT' }

const SETTINGS = {
  walletAmount: 5, discountPercent: 80, welcomePercent: 100, codeValidityMonths: 6, maxRewardedReferees: 50,
  feeDiscountEnabled: true, monthlyBudgetEur: 200, budgetAlertPercent: 80, updatedAt: '2026-12-22T16:40:00',
}
const STATS = {
  month: '2027-01', budgetEur: 200, spentEur: 13, walletGrantedEur: 5, waivedFeesEur: 8,
  codesIssued: 4, codesUsed: 1, refereesSignedUp: 6, refereesDelivered: 2,
}
const GRID = {
  id: 'g1', effectiveFrom: '2026-10-01T08:00:00',
  tiers: [{ fromEur: 0, rate: 0.07 }, { fromEur: 100, rate: 0.06 }, { fromEur: 300, rate: 0.05 }],
  minimums: { EUR: 1, XOF: 650, XAF: 650, USD: 1.1, CAD: 1.5, GBP: 0.9, CHF: 0.95 },
}

async function login(page: Page, user = ADMIN) {
  await page.addInitScript((u) => { (window as unknown as { __yadonyAuthSeed: typeof u }).__yadonyAuthSeed = u }, user)
}

async function routeRewards(page: Page, sink: { method: string; url: string; body: string }[], status = 200) {
  await page.route('**/api/v1/admin/commission-grids**', route => route.fulfill({
    json: { current: GRID, history: { content: [GRID], page: 0, size: 1, totalElements: 1, totalPages: 1, last: true } },
  }))
  await page.route('**/api/v1/admin/settings**', route => route.fulfill({ json: [] }))
  await page.route('**/api/v1/admin/rewards/**', (route) => {
    const req = route.request()
    if (req.method() !== 'GET') sink.push({ method: req.method(), url: req.url(), body: req.postData() ?? '' })
    if (status !== 200) return route.fulfill({ status, contentType: 'application/problem+json', json: { type: 'about:blank', status } })
    if (req.method() === 'PUT') return route.fulfill({ json: { ...SETTINGS, ...JSON.parse(req.postData() ?? '{}') } })
    return route.fulfill({ json: req.url().includes('/stats') ? STATS : SETTINGS })
  })
}

test('admin règle le parrainage et voit l’exemple chiffré', async ({ page }) => {
  const calls: { method: string; url: string; body: string }[] = []
  await login(page)
  await routeRewards(page, calls)
  await page.goto('/recompenses')
  await expect(page.locator('h1').first()).toContainText('Récompenses')
  await expect(page.locator('[data-test="rewards-wallet-amount"]')).toHaveValue('5')
  await expect(page.locator('[data-test="rewards-example-discount"] [data-test="rewards-example-row"]')).toHaveCount(3)
  await expect(page.locator('[data-test="rewards-fake-warning"]')).toBeVisible()

  await page.locator('[data-test="rewards-wallet-amount"]').fill('6')
  await page.locator('[data-test="rewards-save"]').click()
  await expect.poll(() => calls.find(c => c.method === 'PUT')?.body ?? '').toContain('"walletAmount":6')
  await expect(page.locator('[data-test="rewards-message"]')).toContainText('Réglages enregistrés')
})

test('changer le sens des remises demande confirmation', async ({ page }) => {
  await login(page)
  await routeRewards(page, [])
  await page.goto('/recompenses')
  await page.locator('[data-test="rewards-mode-price"]').check()
  await expect(page.locator('[role="dialog"]')).toContainText('gardent leurs conditions')
  await page.locator('[data-test="cancel"]').click()
  await expect(page.locator('[data-test="rewards-mode-fee"]')).toBeChecked()
})

test('onglet Budget et suivi dans l’URL', async ({ page }) => {
  await login(page)
  await routeRewards(page, [])
  await page.goto('/recompenses?tab=budget')
  await expect(page.locator('[data-test="rewards-stat-spent"]')).toContainText('13,00')
  await expect(page.locator('[data-test="rewards-budget-eur"]')).toHaveValue('200')
})

test('back sans les routes : « Pas encore disponible sur ce serveur »', async ({ page }) => {
  await login(page)
  await routeRewards(page, [], 404)
  await page.goto('/recompenses')
  await expect(page.locator('[data-test="rewards-unavailable"]')).toHaveText('Pas encore disponible sur ce serveur')
})

test('le rôle SUPPORT est renvoyé sur /denied', async ({ page }) => {
  await login(page, SUPPORT)
  await routeRewards(page, [])
  await page.goto('/recompenses')
  await expect(page).toHaveURL(/\/denied$/)
})
