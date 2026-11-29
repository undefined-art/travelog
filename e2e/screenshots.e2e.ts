import { expect, test, type Page } from '@playwright/test'

// Store screenshots: `npm run screenshots`. Needs network access for map tiles and photos.
const DEVICES = [
  { name: 'iphone-6.9', viewport: { width: 440, height: 956 }, deviceScaleFactor: 3 }, // 1320x2868
  { name: 'android', viewport: { width: 360, height: 800 }, deviceScaleFactor: 3 }, // 1080x2400
]
const PLACES: [string, string, string][] = [
  ['Paris', '2023-05-12', ''], ['Lisbon', '2023-09-03', ''], ['Barcelona', '2023-09-08', ''],
  ['Rome', '2024-04-20', 'Italy 2024'], ['Florence', '2024-04-24', 'Italy 2024'], ['Venice', '2024-04-27', 'Italy 2024'],
  ['Kyoto', '2025-03-30', 'Japan'], ['Tokyo', '2025-04-04', 'Japan'], ['Reykjavik', '2025-08-15', ''], ['New York', '2026-01-10', ''],
]

async function addPlace(page: Page, [city, date, trip]: [string, string, string]) {
  if (await page.locator('#sheet.open').count()) await page.locator('#sheet .close').click() // the add button is hidden while a sheet is open
  await page.locator('#add').click()
  const c = page.locator('input[name=city]')
  await c.pressSequentially(city, { delay: 20 })
  await page.locator('.sug li').first().waitFor()
  await c.press('ArrowDown'); await c.press('Enter')
  await page.locator('input[name=date]').fill(date)
  if (trip) await page.locator('input[name=trip]').fill(trip)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.locator('#a-pc')).toBeVisible()
}

for (const d of DEVICES) {
  test.describe(d.name, () => {
    test.use({ viewport: d.viewport, deviceScaleFactor: d.deviceScaleFactor, isMobile: true, hasTouch: true, colorScheme: 'dark' })
    test(`store screenshots @shots`, async ({ page }) => {
      test.setTimeout(240_000)
      const shot = (n: string) => page.screenshot({ path: `docs/screens/${d.name}/${n}.png` })
      await page.addInitScript(() => { localStorage.setItem('nudged', '1'); localStorage.setItem('lastExport', String(Date.now())) })
      await page.goto('/')
      await page.locator('#pw').fill('demo-screens-pass')
      await page.getByRole('button', { name: 'Create' }).click()
      await expect(page.locator('#add')).toBeVisible()
      for (const p of PLACES) await addPlace(page, p)

      // reload to get the default world view
      await page.reload()
      await page.locator('#pw').fill('demo-screens-pass')
      await page.getByRole('button', { name: 'Unlock' }).click()
      await expect(page.locator('#add')).toBeVisible()
      await page.waitForTimeout(3000)
      await shot('1-map')

      await page.locator('#stat').click()
      await page.locator('.sx-map canvas.ready').waitFor()
      await page.waitForTimeout(800)
      await shot('2-stats')

      await page.locator('[data-c="Italy"]').click()
      await page.locator('#sheet .hero.ph').waitFor({ timeout: 20_000 }).catch(() => {})
      await page.waitForTimeout(1500)
      await shot('3-country')

      await page.locator('#sheet .tile').first().click()
      await page.locator('#sheet .hero.ph').waitFor({ timeout: 20_000 }).catch(() => {})
      await page.waitForTimeout(3000) // let the detail tiles load
      await shot('4-place')

      await page.locator('#a-pc').click()
      await page.locator('.pcv:not(.busy)').first().waitFor()
      await page.waitForTimeout(800)
      await shot('5-postcard')
    })
  })
}
