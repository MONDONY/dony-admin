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

// ── Roues ────────────────────────────────────────────────────────────────────

const WHEELS = {
  normal: {
    active: false, chances: 3, cooldownMinutes: 300, monthlyWinCap: 2, minAge: 18, chancesExpiryDays: 30,
    prizes: [
      { id: 'p1', type: 'FEE_CODE', percent: 100, validityDays: 14, probabilityBp: 200, audience: 'ALL', active: true },
      { id: 'p2', type: 'FEE_CODE', percent: 80, validityDays: 14, probabilityBp: 600, audience: 'ALL', active: true },
      { id: 'p3', type: 'FEE_CODE', percent: 50, validityDays: 14, probabilityBp: 1200, audience: 'ALL', active: true },
      { id: 'p4', type: 'FEE_CODE', percent: 20, validityDays: 14, probabilityBp: 2000, audience: 'ALL', active: true },
    ],
  },
  gold: { active: false, chances: 3, monthlyWinCap: 4, monthlyWalletWinCap: 2, minAge: 18, chancesExpiryDays: 30, prizes: [] },
  objectives: [{ type: 'ACCOUNT_COMPLETED', chances: 3, active: true }],
  goldSources: [{ type: 'PARCEL_DELIVERED', chances: 3, active: true }],
  countries: [
    { callingCode: '33', country: 'FR', open: true, legalStatus: 'OPEN' },
    { callingCode: '221', country: 'SN', open: false, legalStatus: 'TO_CHECK' },
  ],
  display: { maxPerDay: 2, laterBeforePause: 3, pauseDays: 7, moments: [{ moment: 'APP_OPEN', content: 'NORMAL', delaySeconds: 3, frequency: 'DAILY', active: true }] },
}
const WHEEL_STATS = {
  month: '2027-01', players: 120, spins: 540, wins: 60, codesIssued: 58, codesUsed: 9, walletGrantedEur: 4, waivedFeesEur: 22.5,
  moments: [{ moment: 'APP_OPEN', shown: 200, played: 80, later: 60 }],
  suspicious: [{ userIdA: 'aaaa-1', userIdB: 'bbbb-2', deliveries: 6 }],
}

/** À appeler APRÈS `routeRewards` : Playwright sert la dernière route enregistrée. */
async function routeWheels(
  page: Page, sink: { method: string; url: string; body: string }[],
  opts: { status?: number; wheels?: unknown; putStatus?: number; putBody?: unknown } = {},
) {
  await page.route('**/api/v1/admin/rewards/wheels**', (route) => {
    const req = route.request()
    if (req.method() !== 'GET') sink.push({ method: req.method(), url: req.url(), body: req.postData() ?? '' })
    if (opts.status) return route.fulfill({ status: opts.status, contentType: 'application/problem+json', json: { type: 'about:blank', status: opts.status } })
    if (req.method() === 'PUT') {
      if (opts.putStatus) return route.fulfill({ status: opts.putStatus, contentType: 'application/problem+json', json: opts.putBody })
      return route.fulfill({ json: JSON.parse(req.postData() ?? '{}') })
    }
    return route.fulfill({ json: req.url().includes('/wheels/stats') ? WHEEL_STATS : (opts.wheels ?? WHEELS) })
  })
}

test.describe('roues', () => {
  test('?tab=roue affiche les réglages lus, l’attente en heures et les probabilités en %', async ({ page }) => {
    await login(page)
    await routeRewards(page, [])
    await routeWheels(page, [])
    await page.goto('/recompenses?tab=roue')
    await expect(page.locator('[data-test="wheel-chances"]')).toHaveValue('3')
    await expect(page.locator('[data-test="wheel-cooldown"]')).toHaveValue('5')
    await expect(page.locator('[data-test="wheel-cooldown-unit"]')).toHaveValue('h')
    await expect(page.locator('[data-test="wheel-prize-row"]')).toHaveCount(4)
    await expect(page.locator('[data-test="wheel-prize-probability-2"]')).toHaveValue('12')
    await expect(page.locator('[data-test="wheel-lost-value"]')).toHaveText('60 %')
  })

  test('modifier les chances et enregistrer envoie PUT /wheels/normal en minutes et points de base', async ({ page }) => {
    const calls: { method: string; url: string; body: string }[] = []
    await login(page)
    await routeRewards(page, [])
    await routeWheels(page, calls)
    await page.goto('/recompenses?tab=roue')
    await page.locator('[data-test="wheel-chances"]').fill('4')
    await page.locator('[data-test="rewards-save"]').click()
    await expect.poll(() => calls.find(c => c.method === 'PUT')?.url ?? '').toMatch(/\/admin\/rewards\/wheels\/normal$/)
    const body = JSON.parse(calls.find(c => c.method === 'PUT')!.body)
    expect(body.chances).toBe(4)
    expect(body.cooldownMinutes).toBe(300)
    expect(body.prizes[0].probabilityBp).toBe(200)
    expect(body.prizes[2].probabilityBp).toBe(1200)
    await expect(page.locator('[data-test="rewards-message"]')).toContainText('Réglages enregistrés')
  })

  test('l’arrêt immédiat envoie active:false sans cliquer sur Enregistrer', async ({ page }) => {
    const calls: { method: string; url: string; body: string }[] = []
    await login(page)
    await routeRewards(page, [])
    await routeWheels(page, calls, { wheels: { ...WHEELS, normal: { ...WHEELS.normal, active: true } } })
    await page.goto('/recompenses?tab=roue')
    await page.locator('[data-test="wheel-stop"]').click()
    await page.locator('[data-test="confirm"]').click()
    await expect.poll(() => calls.filter(c => c.method === 'PUT').length).toBe(1)
    const put = calls.find(c => c.method === 'PUT')!
    expect(put.url).toMatch(/\/admin\/rewards\/wheels\/normal$/)
    expect(JSON.parse(put.body).active).toBe(false)
    await expect(page.locator('[data-test="rewards-message"]')).toContainText('arrêtée')
    await expect(page.locator('[data-test="wheel-stop"]')).toHaveCount(0)
  })

  test('ouvrir le Sénégal demande confirmation ; annuler ne change rien', async ({ page }) => {
    const calls: { method: string; url: string; body: string }[] = []
    await login(page)
    await routeRewards(page, [])
    await routeWheels(page, calls)
    await page.goto('/recompenses?tab=roue')
    await page.locator('[data-test="wheel-country-switch-221"]').click()
    await expect(page.locator('[role="dialog"]')).toContainText('À vérifier')
    await page.locator('[data-test="cancel"]').click()
    await expect(page.locator('[data-test="wheel-country-switch-221"]')).toHaveAttribute('aria-checked', 'false')
    await expect(page.locator('[data-test="rewards-save"]')).toBeDisabled()
    expect(calls).toHaveLength(0)
  })

  test('422 prizes[2].probabilityBp : l’erreur s’affiche sous la troisième ligne', async ({ page }) => {
    await login(page)
    await routeRewards(page, [])
    await routeWheels(page, [], {
      putStatus: 422,
      putBody: { type: 'about:blank', status: 422, code: 'reward-settings-invalid', field: 'prizes[2].probabilityBp', detail: 'Probabilité refusée.' },
    })
    await page.goto('/recompenses?tab=roue')
    await page.locator('[data-test="wheel-chances"]').fill('4')
    await page.locator('[data-test="rewards-save"]').click()
    await expect(page.locator('[data-test="wheel-prize-row"]').nth(2).locator('[role="alert"]')).toHaveText('Probabilité refusée.')
    await expect(page.locator('[data-test="wheel-prize-row"]').nth(1).locator('[role="alert"]')).toHaveCount(0)
  })

  test('routes des roues en 404 alors que le parrainage répond : Parrainage et Budget restent utilisables', async ({ page }) => {
    await login(page)
    await routeRewards(page, [])
    await routeWheels(page, [], { status: 404 })
    await page.goto('/recompenses?tab=roue')
    await expect(page.locator('[data-test="wheels-unavailable"]')).toHaveText('Pas encore disponible sur ce serveur')
    await page.locator('[data-test="rewards-tab-parrainage"]').click()
    await expect(page.locator('[data-test="rewards-wallet-amount"]')).toHaveValue('5')
    await page.locator('[data-test="rewards-tab-budget"]').click()
    await expect(page.locator('[data-test="rewards-stat-spent"]')).toContainText('13,00')
    await expect(page.locator('[data-test="wheel-stats"]')).toHaveCount(0)
  })

  test('Budget et suivi : statistiques de la roue et comptes signalés', async ({ page }) => {
    await login(page)
    await routeRewards(page, [])
    await routeWheels(page, [])
    await page.goto('/recompenses?tab=budget')
    await expect(page.locator('[data-test="wheel-stat-players"]')).toContainText('120')
    await expect(page.locator('[data-test="wheel-suspicious-a"]')).toHaveAttribute('href', /\/users\/aaaa-1$/)
  })
})
