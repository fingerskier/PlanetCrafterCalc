# PlanetCrafterCalc

Planet Crafter calculators as an installable, offline-capable PWA (GitHub Pages).

- **Energy balance**: total kW produced, consumed, and net, for what you've built now and for your plan, plus how many of each generator would cover a shortfall.
- **Terraforming rates**: Oxygen, Heat, Pressure, Plants/Insects/Animals → Biomass → Terraformation Index (Ti) per second, with boosts (optimizer fuses and similar) and the custom-game terraformation speed.
- **Prediction**: time to each terraformation stage from your current world values, now vs. plan; and a solver for how many of each machine you'd need to reach a stage within N hours.
- **Two layouts**: *Simple* (phones: a summary bar plus World / Build / Results tabs) and *Detailed* (desktop: world and boosts, a machine table with Now/Plan/Δ, results, solver, and a machine-data editor). *Auto* picks one based on viewport width.
- **Your data**: saved in your browser. **Share** copies a link that encodes the plan. **Export/Import** saves and loads JSON.

## Data

`src/data/*.json` hold the machine stats, stage thresholds, boosts, and unit ladders. Every machine lists its `sources` and a `confidence` (high / medium / low). All values are in base in-game units per second: O₂ ppq, Heat pK, Pressure nPa, Biomass g, Energy kW (positive means produced). If a value in your game is different, change it in **Machine data**. Your changes stay local and override the shipped value. See [`docs/DATA.md`](docs/DATA.md) for provenance.

## Develop

```bash
npm install
npm run dev        # local server
npm test           # unit tests (engine, units, state)
npm run build && npx playwright test --trace off   # e2e on desktop + mobile viewports
```

Pushing to `main` deploys to GitHub Pages through `.github/workflows/pages.yml`. Turn this on under Settings → Pages → Source: **GitHub Actions**.

## Layout

```
src/lib/    pure engine: model.js (totals, ETAs, solvers), units.js, state.js, catalog.js
src/ui/     views: simple.js (mobile), detailed.js (desktop), data.js (override editor), vm.js
src/data/   game data JSON
```

Unofficial fan tool, not affiliated with Miju Games.
