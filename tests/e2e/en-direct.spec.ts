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

const step = (service: string, over = {}) => ({ service, startMs: 20, durationMs: 60, calls: 1, failures: 0, code: null, deferred: false, ...over })
const exchange = (id: number, over = {}) => ({
  id, requestId: `4be1c09d77a${id}`, at: new Date().toISOString(), kind: 'CARD_PAYMENT', origin: 'SENDER_APP', method: 'POST', route: '/bids/checkout',
  httpStatus: 200, durationMs: 180, result: 'DONE', sqlCount: 6, steps: [], ...over,
})
const EXCHANGES = [
  exchange(5, { kind: 'MESSAGE_SENT', origin: 'TRAVELER_APP', route: '/internal/messaging/notify', durationMs: 96, sqlCount: 9, steps: [step('NOTIFICATIONS', { durationMs: 71 })] }),
  exchange(4, { httpStatus: 503, result: 'FAILED', durationMs: 5030, steps: [step('STRIPE', { durationMs: 5000, failures: 1, code: 'TIMEOUT' })] }),
  exchange(3, { kind: 'PARCEL_PHOTO', origin: 'TRAVELER_APP', route: '/bids/photos', steps: [step('STORAGE', { calls: 2 })] }),
  exchange(2, { httpStatus: 402, result: 'REFUSED', steps: [step('STRIPE', { durationMs: 640 })] }),
  exchange(1, { kind: 'TRIP_PUBLISHED', origin: 'TRAVELER_APP', route: '/announcements', httpStatus: 201, result: 'INCOMPLETE', steps: [step('NOTIFICATIONS', { calls: 12, failures: 1, code: 'UNAUTHENTICATED', deferred: true })] }),
]
async function serveExchanges(page: Page) {
  await page.route('**/api/v1/admin/supervision/exchanges**', (route) => {
    const after = Number(new URL(route.request().url()).searchParams.get('after'))
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ startedAt: '2026-12-25T06:00:00Z', revision: 5, exchanges: after ? [] : EXCHANGES }) })
  })
}

test('suit un échange en échec, étape par étape', async ({ page }) => {
  await open(page, read => ({ status: 200, body: snapshot(read) }))
  await serveExchanges(page)
  await page.locator('[data-test="exchange-row-4"]').click()
  await expect(page.locator('[data-test="exchange-advice"]')).toContainText('Pas de réponse à temps.')
  await expect(page.locator('[data-test="exchange-stage-STRIPE"]')).toContainText('5,0 s')
  await expect(page.locator('[data-test="city-legend"]')).toContainText('Du serveur aux services')
  await page.locator('[data-test="exchange-close"]').click()
  await expect(page.locator('[data-test="service-sheet"]')).toBeVisible()
})

test('version mobile : la page tient dans l’écran et déplie un échange', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await open(page, read => ({ status: 200, body: snapshot(read) }))
  await serveExchanges(page)
  await page.goto('/m/en-direct')
  await page.locator('[data-test="exchange-row-4"]').click()
  await expect(page.locator('[data-test="exchange-advice"]')).toContainText('Pas de réponse à temps.')
  const main = page.locator('main')
  expect(await main.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0)
  await expect(page.locator('[data-tab="en-direct"]')).toHaveAttribute('aria-current', 'page')
})

/** Historique simulé : une activité inégale sur la période demandée, pour voir la frise et les barres. */
async function serveHistory(page: Page) {
  const CALLS: Record<string, [number, number, number | null]> = {
    SERVER: [6842, 14, 61], DATABASE: [48120, 0, null], NOTIFICATIONS: [512, 3, 180], STORAGE: [390, 0, 95], MOBILE_MONEY: [64, 5, 1240],
    STRIPE: [58, 1, 420], EMAIL: [41, 0, 210], ADDRESSES: [37, 0, 160], IDENTITY: [12, 0, 530], SMS: [9, 2, 310], CALLS: [6, 0, 120], ASSISTANT: [4, 0, 2300],
  }
  await page.route('**/api/v1/admin/supervision/usage**', (route) => {
    const q = new URL(route.request().url()).searchParams
    const services = Object.entries(CALLS).map(([service, [calls, failures, averageMs]]) => ({
      service, calls, failures, averageMs, series: Array.from({ length: 60 }, (_, i) => Math.round(calls / 60 * (1 + Math.sin(i / 5) * 0.8) * (i % 11 ? 1 : 0.1))),
    }))
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ available: true, since: '2020-01-01T00:00:00Z', from: q.get('from'), to: q.get('to'), bucketSeconds: 60, services }) })
  })
  await page.route('**/api/v1/admin/supervision/history**', (route) => {
    const q = new URL(route.request().url()).searchParams
    const from = Date.parse(q.get('from')!)
    const past = EXCHANGES.map((e, i) => ({ ...e, id: 100 + i, at: new Date(from + 60_000 * (i + 1)).toISOString() }))
      .concat({ ...exchange(6, { kind: 'CODE_SENT', route: '/auth/sms-otp/send', steps: [step('SMS')] }), id: 106, at: new Date(from + 400_000).toISOString() })
      .filter(e => !q.get('service') || e.steps.some(s => s.service === q.get('service')))
      .filter(e => q.get('failed') !== 'true' || ['FAILED', 'INCOMPLETE'].includes(e.result))
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ available: true, exchanges: q.get('oldestFirst') === 'true' ? past : past.reverse(), next: null }) })
  })
}

test('période passée : comptages, échanges d’un service, rejeu jusqu’au bout', async ({ page }) => {
  await open(page, read => ({ status: 200, body: snapshot(read) }))
  await serveExchanges(page)
  await serveHistory(page)
  await page.goto('/en-direct')
  await page.locator('[data-test="period-1h"]').click()
  await expect(page.locator('[data-test="past-total"]')).toContainText('demandes reçues par le serveur, 14 échecs.')
  await page.locator('[data-test="supervision-tab-services"]').click()
  await page.locator('[data-test="usage-row-SMS"]').click()
  await page.locator('[data-test="sheet-browse"]').click()
  await expect(page.locator('[data-test^="exchange-row-"]')).toHaveCount(1)
  await page.locator('[data-test="replay-toggle"]').click()
  await expect(page.locator('[data-test="replay-toggle"]')).toHaveText('Pause')
  await expect(page.locator('[data-test="replay-toggle"]')).toHaveText('Rejouer', { timeout: 15_000 })
  await page.locator('[data-test="replay-live"]').click()
  await expect(page.locator('[data-test="supervision-summary"]')).toHaveText('1 service en panne')
})
