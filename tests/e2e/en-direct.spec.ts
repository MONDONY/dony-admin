import { test, expect, type Page } from '@playwright/test'

const ADMIN_USER = { id: 'user-1', email: 'admin.1@yadony.com', role: 'ADMIN', status: 'ACTIVE', mustChangePassword: false, permissionOverrides: {} }
const IDS = ['SERVER', 'DATABASE', 'STRIPE', 'MOBILE_MONEY', 'IDENTITY', 'STORAGE', 'NOTIFICATIONS', 'MESSAGING', 'MESSAGE_FUNCTION', 'EMAIL']

function snapshot(read: number) {
  const now = new Date().toISOString()
  return {
    generatedAt: now, startedAt: '2026-12-25T06:00:00Z', checking: false,
    services: IDS.map(service => ({
      service, state: service === 'EMAIL' ? 'DOWN' : service === 'STRIPE' ? 'SLOW' : service === 'MOBILE_MONEY' ? 'DISABLED' : 'UP',
      totalCalls: 100 + read * 3, recentCalls: 34, recentFailures: service === 'EMAIL' ? 4 : 0, averageMs: service === 'STRIPE' ? 5400 : 48,
      lastCallAt: now, lastFailureAt: service === 'EMAIL' ? now : null, lastFailureCode: service === 'EMAIL' ? '429' : null,
    })),
    errors: [{ id: 5, at: now, service: 'EMAIL', code: '429', requestId: '4be1c09d77aa', method: 'POST', route: '/auth/email-otp/send', httpStatus: 503 }],
  }
}

async function open(page: Page, handler: (_read: number) => { status: number; body: unknown }) {
  await page.addInitScript((u) => {
    ;(window as unknown as { __yadonyAuthSeed: typeof u }).__yadonyAuthSeed = u
  }, ADMIN_USER)
  await page.route('**/api/v1/admin/**', route => route.abort())
  let read = 0
  await page.route('**/api/v1/admin/supervision', (route) => {
    const r = handler(read++)
    return route.fulfill({ status: r.status, contentType: 'application/json', body: JSON.stringify(r.body) })
  })
  await page.goto('/en-direct')
}

test('montre le service en panne et explique l’erreur', async ({ page }) => {
  await open(page, read => ({ status: 200, body: snapshot(read) }))
  await expect(page.locator('[data-test="supervision-summary"]')).toHaveText('1 service en panne')
  await expect(page.locator('canvas')).toBeVisible()
  await page.locator('[data-test="service-row-EMAIL"]').click()
  await expect(page.locator('[data-test="sheet-advice"]')).toContainText('Les codes par e-mail n’arrivent pas.')
  await page.locator('[data-test="supervision-tab-errors"]').click()
  await page.locator('[data-test="error-row-5"]').click()
  await expect(page.locator('[data-test="error-detail-5"]')).toContainText('4be1c09d77aa')
})

test('serveur arrêté : le dit au lieu de montrer un ancien état', async ({ page }) => {
  await open(page, () => ({ status: 502, body: {} }))
  await expect(page.locator('[data-test="supervision-banner"]')).toContainText('Le serveur Yadony ne répond pas')
  await expect(page.locator('[data-test="service-row-STRIPE"]')).toContainText('Pas de mesure')
})
