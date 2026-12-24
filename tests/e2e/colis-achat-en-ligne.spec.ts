import { test, expect, type Page } from '@playwright/test'

/**
 * Achat en ligne livré chez le voyageur : filtre « Type de colis », pastille de la liste et onglet
 * de la fiche. Les routes du back sont simulées par un seul gestionnaire `/admin/bids**`.
 */
const ADMIN = { id: 'a1', email: 'admin.1@yadony.com', role: 'ADMIN', status: 'ACTIVE', mustChangePassword: false, permissionOverrides: {} }
const SHOPPING = '1c1a0000-0000-4000-8000-0000000000d1'
const STANDARD = '1c1a0000-0000-4000-8000-0000000000d2'
const TRIP = '2a2a0000-0000-4000-8000-0000000000d1'

const row = (id: string, parcelKind: string, trackingNumber: string) => ({
  id, status: 'ACCEPTED', announcementId: TRIP, senderName: 'Awa Koné', travelerName: 'Moussa Diallo', corridor: 'Paris → Abidjan', weightKg: 1.5,
  netEur: 16.07, currency: 'EUR', paymentMethod: 'STRIPE', createdAt: '2026-12-22T16:10:00', trackingNumber, recipientName: 'Awa Koné',
  departureDate: '2027-01-04', updatedAt: '2026-12-30T15:42:00', contentCategory: 'Vêtements', parcelKind,
})
const ROWS = [row(SHOPPING, 'SHOPPING', 'DON-ACHAT001'), row(STANDARD, 'STANDARD', 'DON-COLIS002')]
const shopping = {
  state: 'PROBLEM', merchantName: 'Zara', merchantCode: 'ZARA', expectedDeliveryDate: '2026-12-31', consentAt: '2026-12-22T17:04:00', addressStatus: 'VISIBLE',
  address: { label: 'Chez moi', street: '12 rue des Lilas', extra: 'Bâtiment B', postalCode: '93100', city: 'Montreuil', country: 'FR', recipientName: 'Moussa Diallo' },
  addressRevealedAt: '2026-12-22T17:09:00', cartUrl: 'https://www.zara.com/fr/fr/shop/cart', cartCapture: { status: 'NONE' },
  items: [
    { id: 'i1', name: 'Robe longue plissée', quantity: 1, options: 'M, noir', priceAmount: 45.95, priceCurrency: 'EUR', productUrl: 'https://www.zara.com/fr/robe', imageUrl: 'https://photos.test/i1.png' },
    { id: 'i2', name: 'Baskets en toile', quantity: 2, options: '39', priceAmount: 29.95, priceCurrency: 'EUR' },
  ],
  orders: [{ id: 'o1', orderNumber: 'ZR48201937', amount: 105.85, currency: 'EUR', orderedAt: '2026-12-24T10:20:00', expectedDeliveryDate: '2026-12-31',
    trackingUrl: 'https://track.test/ZR48201937', capture: { status: 'AVAILABLE', url: 'https://photos.test/order.png' } }],
  reception: { receivedAt: '2026-12-30T15:42:00', conform: false, problemReason: 'MISSING_OR_DIFFERENT', problemComment: 'Il n’y a que la robe dans le carton.',
    photoUrls: ['https://photos.test/p1.png', 'https://photos.test/p2.png'], photosPurged: false },
}
const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')

async function setup(page: Page) {
  const lists: URL[] = []
  await page.addInitScript((u) => { (window as unknown as { __yadonyAuthSeed: typeof u }).__yadonyAuthSeed = u }, ADMIN)
  await page.route('https://photos.test/**', route => route.fulfill({ contentType: 'image/png', body: PNG_1X1 }))
  await page.route('**/api/v1/admin/bids**', (route) => {
    const u = new URL(route.request().url())
    const path = u.pathname.replace(/^.*\/admin\/bids/, '')
    if (path === '' || path === '/') {
      lists.push(u)
      const kind = u.searchParams.get('parcelKind')
      const content = ROWS.filter(r => !kind || r.parcelKind === kind)
      return route.fulfill({ json: { content, totalElements: content.length, totalPages: 1, number: 0, size: 20 } })
    }
    if (path === '/counts') return route.fulfill({ json: { todo: 0, active: 2, recent: 0, completed: 0, closed: 0, all: 2, alerts: { disputeOpen: 0, noShow: 0, paymentPending: 0, late: 0 } } })
    if (path.endsWith('/timeline')) return route.fulfill({ json: { bidId: SHOPPING, entries: [{ at: '2026-12-30T15:42:00', kind: 'EVENT', label: 'SHOPPING_PROBLEM_REPORTED', source: 'AUDIT', actorKind: 'USER', actorLabel: 'Moussa Diallo' }] } })
    if (path.endsWith('/photos')) return route.fulfill({ json: { bidId: SHOPPING, photos: [] } })
    const bid = ROWS.find(r => path === `/${r.id}`)
    return bid ? route.fulfill({ json: bid.id === SHOPPING ? { ...bid, shopping } : bid }) : route.fulfill({ status: 404, json: {} })
  })
  return lists
}

test('filtre « Type de colis », pastille de la liste et onglet de la fiche', async ({ page }) => {
  const lists = await setup(page)
  await page.goto('/colis?view=ALL')
  await expect(page.locator(`[data-test="bid-shopping-${SHOPPING}"]`)).toHaveText('Achat en ligne')
  await expect(page.locator(`[data-test="bid-shopping-${STANDARD}"]`)).toHaveCount(0)

  await page.locator('[data-test="filter-parcel-kind"]').selectOption('SHOPPING')
  await expect(page.locator(`[data-test="bid-row-${STANDARD}"]`)).toHaveCount(0)
  await expect(page).toHaveURL(/parcelKind=SHOPPING/)
  expect(lists.at(-1)!.searchParams.get('parcelKind')).toBe('SHOPPING')

  await page.locator(`[data-test="bid-row-${SHOPPING}"]`).click()
  await page.locator('[data-test="bid-tab-shopping"]').click()
  await expect(page).toHaveURL(/section=shopping/)
  await expect(page.locator('[data-test="shopping-problem"]')).toContainText('Problème signalé : article manquant ou différent')
  await expect(page.locator('[data-test="shopping-order"]')).toContainText('ZR48201937')
  await expect(page.locator('[data-test="shopping-address"]')).toContainText('12 rue des Lilas')

  // La visionneuse se ferme à Échap sans fermer la fiche.
  await page.locator('[data-test="shopping-problem"] [data-test="shopping-photo"]').first().click()
  await expect(page.getByRole('dialog', { name: 'Achat en ligne' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Achat en ligne' })).toHaveCount(0)
  await expect(page.locator('[data-test="bid-detail"]')).toBeVisible()

  await page.locator('[data-test="bid-tab-tracking"]').click()
  await expect(page.locator('[data-test="timeline-entry"]')).toContainText('Problème signalé à la réception de l’achat')
})

test('colis ordinaire : pas d’onglet, un lien vers lui montre Résumé', async ({ page }) => {
  await setup(page)
  await page.goto(`/colis?view=ALL&open=${STANDARD}&section=shopping`)
  await expect(page.locator('[data-test="bid-panel-summary"]')).toBeVisible()
  await expect(page.locator('[data-test="bid-tab-shopping"]')).toHaveCount(0)
  await expect(page).not.toHaveURL(/section=/)
})
