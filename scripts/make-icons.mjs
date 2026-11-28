// Render PNG app icons from the SVGs (iOS ignores SVG manifest icons). Run: node scripts/make-icons.mjs
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'

const jobs = [
  ['public/icon.svg', 'public/apple-touch-icon.png', 180],
  ['public/icon.svg', 'public/icon-192.png', 192],
  ['public/icon.svg', 'public/icon-512.png', 512],
  ['public/icon-maskable.svg', 'public/icon-maskable-512.png', 512],
]
const browser = await chromium.launch()
for (const [src, dest, size] of jobs) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  const svg = readFileSync(src, 'utf8').replace('<svg ', `<svg width="${size}" height="${size}" `)
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`)
  await page.screenshot({ path: dest, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } })
  await page.close()
}
await browser.close()
