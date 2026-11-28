import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/e2e',
  use: { baseURL: 'http://localhost:4173/PlanetCrafterCalc/' },
  webServer: { command: 'npx vite preview --port 4173 --strictPort --base /PlanetCrafterCalc/', url: 'http://localhost:4173/PlanetCrafterCalc/', reuseExistingServer: false },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
})
