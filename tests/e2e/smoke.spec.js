import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('./')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
})

const simple = page => page.getByRole('button', { name: 'Simple', exact: true }).click()
const detailed = page => page.getByRole('button', { name: 'Detailed', exact: true }).click()

test('layout follows viewport and can be forced', async ({ page, isMobile }) => {
  await expect(page.locator('body')).toHaveAttribute('data-layout', isMobile ? 'simple' : 'detailed')
  await (isMobile ? detailed(page) : simple(page))
  await expect(page.locator('body')).toHaveAttribute('data-layout', isMobile ? 'detailed' : 'simple')
})

test('simple: build a powered starter base, persists across reload', async ({ page }) => {
  await simple(page)
  await page.getByRole('button', { name: 'Add one Wind turbine', exact: true }).click()
  await page.locator('details[data-cat="heat"] summary').click()
  await page.getByRole('button', { name: 'Add one T1 Heater' }).click()
  await expect(page.getByTestId('summary')).toContainText('+0.2 kW')
  await page.reload()
  await expect(page.getByTestId('summary')).toContainText('+0.2 kW')
})

test('first click after editing an input is not lost', async ({ page }) => {
  await simple(page)
  const count = page.getByLabel('Wind turbine count', { exact: true })
  await count.fill('3')
  // Click the + button directly while the input still has focus: blur → change → render must not eat the click.
  await page.getByRole('button', { name: 'Add one Wind turbine', exact: true }).click()
  await expect(count).toHaveValue('4')
})

test('detailed: plan vs now, deficit warning, world Ti, overrides', async ({ page }) => {
  await detailed(page)
  await page.getByRole('button', { name: 'Add one T1 Heater (plan)' }).click()
  await expect(page.getByTestId('net-plan')).toHaveText('-1 kW')
  await expect(page.getByTestId('net-now')).toHaveText('0 kW')
  await expect(page.getByTestId('power-warning')).toContainText('short')
  await page.getByLabel('Heat unit').selectOption('nK')
  await page.getByLabel('Heat value').fill('2')
  await page.getByLabel('Heat value').press('Tab')
  await expect(page.getByTestId('world-ti')).toHaveText('2 kTi')
  await page.getByRole('tab', { name: 'Machine data' }).click()
  const e = page.getByLabel('T1 Heater energy')
  await e.fill('-2'); await e.press('Tab')
  await page.getByRole('tab', { name: 'Planner' }).click()
  await expect(page.getByTestId('net-plan')).toHaveText('-2 kW')
  // Blank override reverts to the shipped value.
  await page.getByRole('tab', { name: 'Machine data' }).click()
  await page.getByLabel('T1 Heater energy').fill(''); await page.getByLabel('T1 Heater energy').press('Tab')
  await page.getByRole('tab', { name: 'Planner' }).click()
  await expect(page.getByTestId('net-plan')).toHaveText('-1 kW')
})

test('detailed: solver only offers unlocked machines, powered options first', async ({ page }) => {
  await detailed(page)
  const solver = page.getByTestId('solver')
  await expect(solver).toContainText('T1 Heater')
  await expect(solver).not.toContainText('T5 Heater')
  await page.getByLabel('Only machines unlocked').uncheck()
  await expect(solver).toContainText('Hanging flower Pot')
  await page.getByRole('button', { name: 'Add one Wind turbine (plan)', exact: true }).click()
  await expect(solver.locator('tbody tr').first().locator('td').last()).toHaveClass(/pos/)
})

test('share link opens in an already-open tab and keeps local layout', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await simple(page)
  await page.locator('details[data-cat="heat"] summary').click()
  await page.getByRole('button', { name: 'Add one T3 Heater' }).click()
  await page.getByRole('button', { name: 'Share' }).click()
  const url = await page.evaluate(() => navigator.clipboard.readText())
  expect(url).toContain('#s=')
  await page.getByRole('button', { name: 'Reset' }).click({ trial: true })
  page.once('dialog', d => d.accept())
  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(page.getByTestId('summary')).toContainText('0 kW')
  await page.evaluate(u => { location.hash = new URL(u).hash }, url)
  await expect(page.getByTestId('summary')).toContainText('-17.5 kW')
  await expect(page.locator('body')).toHaveAttribute('data-layout', 'simple')
  await page.reload()
  await expect(page.getByTestId('summary')).toContainText('-17.5 kW')
})

test('import rejects unrelated JSON without wiping state', async ({ page }) => {
  await simple(page)
  await page.getByRole('button', { name: 'Add one Wind turbine', exact: true }).click()
  await page.locator('#import-file').setInputFiles({ name: 'package.json', mimeType: 'application/json', buffer: Buffer.from('{"name":"x"}') })
  await expect(page.locator('#toast')).toHaveText('Not a valid plan file')
  await expect(page.getByTestId('summary')).toContainText('+1.2 kW')
})

test('Toxicity shows purification; other planets hide it', async ({ page }) => {
  await detailed(page)
  await expect(page.getByLabel('Purification value')).toHaveCount(0)
  await page.getByLabel('Planet', { exact: true }).selectOption('toxicity')
  await expect(page.getByLabel('Purification value')).toBeVisible()
  await expect(page.getByTestId('machine-table')).toContainText('T1 Atmosphere purifier')
})

test('detailed: per-stat multiplier and rocket value override', async ({ page }) => {
  await detailed(page)
  await page.getByRole('button', { name: 'Add one T2 Nuclear Reactor (plan)' }).click()
  await page.getByRole('button', { name: 'Add one T2 Nuclear Reactor (plan)' }).click()
  await page.getByRole('button', { name: 'Add one T5 Heater (plan)' }).click()
  const rate = s => page.locator(`[data-key="rate-${s}"] td`).nth(1)
  await expect(rate('pressure')).toHaveText('280 nPa/s')
  const m = page.getByLabel('T5 Heater pressure multiplier (plan)')
  await m.fill('5'); await m.press('Enter')
  await expect(m).toHaveValue('5')
  await expect(rate('pressure')).toHaveText('1.4 µPa/s')
  await expect(rate('heat')).toHaveText('4.53 nK/s')
  await page.getByLabel('Asteroid attraction rocket (Heat T1) plan').fill('1')
  await page.getByLabel('Asteroid attraction rocket (Heat T1) plan').press('Tab')
  await expect(rate('heat')).toHaveText('45.3 nK/s')
  await page.getByRole('tab', { name: 'Machine data' }).click()
  const rv = page.getByLabel('Asteroid attraction rocket (Heat T1) multiplier per rocket')
  await rv.fill('20'); await rv.press('Tab')
  await page.getByRole('tab', { name: 'Planner' }).click()
  await expect(rate('heat')).toHaveText('90.6 nK/s')
})

test('committed count shows the stored (normalized) value', async ({ page }) => {
  await detailed(page)
  const c = page.getByLabel('T1 Heater now', { exact: true })
  await c.fill('2.7'); await c.press('Enter')
  await expect(c).toHaveValue('2')
})
