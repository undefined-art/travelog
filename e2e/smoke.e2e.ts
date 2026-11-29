import { expect, test, type Page } from '@playwright/test'

// The path that must never break: create a vault, add a place, back it up, erase everything, restore from the backup.
const pass = async (page: Page, value: string, twice = false) => {
  const d = page.locator('#dlg')
  await d.locator('input[name=a]').fill(value)
  if (twice) await d.locator('input[name=b]').fill(value)
  await d.getByRole('button', { name: 'OK' }).click()
}
const create = async (page: Page, value: string) => {
  await page.locator('#pw').fill(value)
  await page.getByRole('button', { name: 'Create' }).click()
  await expect(page.locator('#add')).toBeVisible()
}

test('vault, place, backup, erase, restore', async ({ page }) => {
  await page.route(/^https?:\/\/(?!localhost)/, (r) => r.abort()) // no outside lookups: the core works offline
  page.on('dialog', (d) => d.dismiss())
  await page.goto('/')
  await create(page, 'e2e-vault-pass')

  await page.locator('#add').click()
  await page.locator('input[name=city]').fill('Paris')
  await page.locator('input[name=country]').fill('France')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.locator('#stat')).toContainText('1')

  await page.locator('#menu').click()
  const download = page.waitForEvent('download')
  await page.locator('#ex').click()
  await pass(page, 'e2e-backup-pass', true)
  const file = await (await download).path()
  await expect(page.locator('#toast')).toContainText('verified')

  await page.locator('#menu').click()
  await page.locator('#wp').click()
  await page.locator('#dlg [data-ok]').click()
  await create(page, 'another-pass-1')
  await expect(page.locator('#stat')).toContainText('0')

  await page.locator('#imf').setInputFiles(file)
  await pass(page, 'e2e-backup-pass')
  await expect(page.locator('#toast')).toContainText('Imported 1')
  await expect(page.locator('#stat')).toContainText('1')
})
