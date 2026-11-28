import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
})

test('layout follows viewport and can be forced', async ({ page, isMobile }) => {
  await expect(page.locator('body')).toHaveAttribute('data-layout', isMobile ? 'simple' : 'detailed')
  await page.getByRole('button', { name: isMobile ? 'Detailed' : 'Simple' }).click()
  await expect(page.locator('body')).toHaveAttribute('data-layout', isMobile ? 'detailed' : 'simple')
})

test('adding a heater changes power and persists', async ({ page }) => {
  await page.getByRole('button', { name: 'Simple' }).click()
  await page.locator('details[data-cat="heat"] summary').click()
  await page.getByRole('button', { name: 'Add one Heater T1' }).click()
  await expect(page.getByTestId('summary')).toContainText('-1 kW')
  await page.reload()
  await expect(page.getByTestId('summary')).toContainText('-1 kW')
})

test('detailed: plan vs now, world Ti, data overrides', async ({ page }) => {
  await page.getByRole('button', { name: 'Detailed' }).click()
  await page.getByRole('button', { name: 'Add one Heater T1 (planned)' }).click()
  await expect(page.getByTestId('net-plan')).toHaveText('-1 kW')
  await expect(page.getByTestId('net-now')).toHaveText('0 kW')
  await page.getByLabel('Heat value').fill('2')
  await page.getByLabel('Heat unit').selectOption('nK')
  await page.getByLabel('Heat value').fill('2')
  await page.getByLabel('Heat value').press('Enter')
  await expect(page.getByTestId('world-ti')).toHaveText('2 kTi')
  await page.getByRole('tab', { name: 'Machine data' }).click()
  const e = page.getByLabel('Heater T1 energy')
  await e.fill('-2'); await e.press('Enter')
  await page.getByRole('tab', { name: 'Planner' }).click()
  await expect(page.getByTestId('net-plan')).toHaveText('-2 kW')
})

test('share link restores counts', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByRole('button', { name: 'Simple' }).click()
  await page.locator('details[data-cat="heat"] summary').click()
  await page.getByRole('button', { name: 'Add one Heater T3' }).click()
  await page.getByRole('button', { name: 'Share' }).click()
  const url = await page.evaluate(() => navigator.clipboard.readText())
  expect(url).toContain('#s=')
  await page.evaluate(() => localStorage.clear())
  await page.goto(url)
  await expect(page.getByTestId('summary')).toContainText('-17.5 kW')
})
