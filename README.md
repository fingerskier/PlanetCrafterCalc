# PlanetCrafterCalc

Planet Crafter calculators as an installable, offline-capable PWA (GitHub Pages).

- **Energy balance**: total kW produced, consumed, and net, for what you've built now and for your plan, plus how many of each generator would cover a shortfall.
- **Terraforming rates**: Oxygen, Heat, Pressure, Plants/Insects/Animals → Biomass → Terraformation Index (Ti) per second, plus Purification on Toxicity. Accounts for rockets launched, per-machine multipliers (seeds, larvae, fuses), the game's power cutoff, and custom-game pace and power settings.
- **Prediction**: time to each terraformation stage of the chosen planet (or a custom Ti target), now vs. plan. A solver works out how many of one machine you'd need to reach a stage in N hours, using only machines your world values have unlocked, and shows the power each option costs.
- **Two layouts**: *Simple* (phones: a summary bar plus World / Build / Results tabs) and *Detailed* (desktop: world and boosts, a machine table with Now/Plan/Δ, results, solver, and a machine-data editor). *Auto* picks one based on viewport width.
- **Your data**: saved in your browser. **Share** copies a link that encodes the plan. **Export/Import** saves and loads JSON.

## Data

`src/data/*.json` hold the machine stats (from a v2.103 game-file dump, cross-checked against independent web sources), stage thresholds per planet, rocket multipliers, and unit ladders. Every value lists its `sources` and a `confidence`, and any of them can be overridden locally in **Machine data**. See [`docs/DATA.md`](docs/DATA.md) for provenance and the exact game rules the engine applies (strict power surplus, power cutoff, per-machine multipliers, rockets).

## Develop

```bash
npm install
npm run dev        # local server
npm test           # unit tests (engine, units, state)
BASE_PATH=/PlanetCrafterCalc/ npm run build && npx playwright test --trace off   # e2e (desktop + mobile) under the Pages base path
```

Pushing to `main` deploys to GitHub Pages through `.github/workflows/pages.yml`. Turn this on under Settings → Pages → Source: **GitHub Actions**.

## Layout

```
src/lib/    pure engine: model.js (totals, ETAs, solvers), units.js, state.js, catalog.js
src/ui/     views: simple.js (mobile), detailed.js (desktop), data.js (override editor), vm.js
src/data/   game data JSON (see docs/DATA.md)
scripts/    import-game-data.mjs (regenerate machines.json), make-icons.mjs (PNG icons)
```

Unofficial fan tool, not affiliated with Miju Games.
