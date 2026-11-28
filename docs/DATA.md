# Data provenance

The calculator is only as good as its numbers. This page says where each number comes from and how much to trust it. In the app, **Machine data** shows each machine's sources and confidence, and lets you override any value in your browser.

## Machines: `src/data/machines.json`

- **Source:** a community dump of the game files for *The Planet Crafter v2.103*: [`rizeabovedataworks/planetcraftercompaniondata` `data_v15.json`](https://raw.githubusercontent.com/rizeabovedataworks/planetcraftercompaniondata/main/data_v15.json). Every building with a non-zero energy or terraforming stat is included (125 machines).
- **Cross-check:** independent web research (wiki tables quoted in search results, guides, Steam threads) was compared value by value.
  - `high` (114 machines): web sources agree on energy and every output.
  - `medium` (11): only the game files cover it. That is the Toxicity purification machines plus one name with a diacritic that didn't match.
  - No machine had a web value that disagreed with the game files.
- **Second game-file source:** [pindrop.gg's terraformation calculator](https://pindrop.gg/planet-crafter/terraformation-calculator) reads build 2.103 independently. It matches the dump on all 67 machines both cover; the only differences are float32 rounding such as 0.30000001 vs 0.3.
- **Planet restrictions and item slots** also come from pindrop's game-file data (`planets.only` / `planets.not`, `slots`). The app hides machines a planet can't build: Toxicity purifiers only appear on Toxicity, Ore Crushers only on Humble, and Ore Extractors never on Aqualis.
- **Blueprint planet** tags come from [`mikehauck/planet-crafter-planner`](https://github.com/mikehauck/planet-crafter-planner) and apply only to machines without a game-file planet restriction. A machine tagged with another planet (e.g. T2 Wind turbine → Aqualis) has its unlock threshold checked only on that planet. Anywhere else it counts as "blueprint" and is unknown, so the unlocked-only solver and power suggestions skip it.
- **Regenerate** when a new dump is published:

```bash
curl -sLO https://raw.githubusercontent.com/rizeabovedataworks/planetcraftercompaniondata/main/data_v15.json
node scripts/import-game-data.mjs data_v15.json [research.json] [planner-items.json] [pindrop.json] > src/data/machines.json
```

`pindrop.json` is `{machines:[{id, slots, only, not}]}`, taken from the catalog embedded in the pindrop calculator page.

Units are the game's internal base units per second: O₂ **ppq**, heat **pK**, pressure **nPa**, plants/insects/animals **g**, purification **Pu**. Energy is in **kW**; positive means produced.

## Rules the engine applies: `src/lib/model.js`, `src/data/stats.json`

These come from [`perara/planet-crafter-dedicated-server`](https://github.com/perara/planet-crafter-dedicated-server) (GPL-3.0), a server reimplementation with parity tests against the real game. Only facts were taken from it, no code.

| Rule | Detail | Source |
|---|---|---|
| Ti | O₂ + Heat + Pressure + Biomass, plus Purification once the planet's purification is above 0. That happens within a tick of any purifier running, so a scenario that produces purification counts it. | `units.rs` |
| Biomass | Plants + Insects + Animals | `units.rs` |
| Power | Machines run only if production is **strictly greater** than consumption. Being exactly balanced counts as a shortage. | `energy.rs` |
| Power cutoff | Oxygen, heat, pressure and purification generation drop to **0 planet-wide**, including zero-energy items like flower pots. Plants, insects and animals keep growing. | `units.rs` |
| Machine multiplier M | M is set **per machine and per stat**. It is the sum of the % of the seeds, larvae, eggs and fuses boosting that stat, divided by 100, and it **replaces** ×1 rather than adding to it. A pressure fuse on a T5 Heater raises its pressure, not its heat. | `machines.rs`, `production.rs` |
| Rockets | Planet-wide multiplier per stat equal to the sum of the rockets' multipliers. It **replaces** ×1, so one T1 rocket gives ×10 and two give ×20. It multiplies only the increase; negative outputs are added afterwards. | `units.rs`, `rockets/tests.rs` |
| Terraformation pace | Scales all generation except energy | `units.rs` |
| Unit ladders | Each step is ×1000. O₂ ppq→ppm (4 labels), heat pK→mK (4), pressure nPa→Pa (4), biomass g→Tt (7), plants/insects/animals g→Gt (6), purification (8), Ti (11). The names of Ti's top two labels (RTi, QTi) are assumed. | `units.rs` (label counts) |

Not modelled: the multiplayer terraformation factor, Toxicity's energy cap at low purification, machines placed underwater (which get no power), optimizer range and capacity, and growth/production fuses.

## Rockets, fuses and items: `src/data/modifiers.json`, `src/data/contents.json`

All values are from the game files (build 2.103), via [pindrop.gg](https://pindrop.gg/planet-crafter/terraformation-calculator). RocketOxygen1 = ×10 is also asserted by the reimplementation's tests.

| Rocket | × each |
|---|---|
| O₂ / Heat / Pressure T1 | 10 |
| O₂ / Heat / Pressure T2 | 60 |
| Plants T1 / T2 | 12.5 / 60 |
| Insects T1 / T2 | 15 / 60 |
| Animals T1 / T2 | 17.5 / 67.5 |
| Purification | 10 |

Fuses: Heat, Oxygen, Pressure, Plant and Purification are 500% (×5); Insects and Animals are 750% (×7.5). A T1 optimizer reaches 5 machines per fuse (range 120); a T2 reaches 8 (range 250).

`contents.json` lists the % of every fuse, seed, larva, egg and animal food (95 items). The × fields offer these as suggestions, and **Machine data** shows the full table. The game files don't say which machine accepts which item, so the user picks. Any rocket value can still be corrected locally in **Machine data → Rockets**.

## Stages: `src/data/planets.json`

All six planets have their full stage ladders as Ti thresholds from the game files (build 2.103), via [pindrop.gg/planet-crafter/planets](https://pindrop.gg/planet-crafter/planets): Prime 14 stages, Humble 14, Selenea 6, Aqualis 7, Toxicity 13, Skeo 6 (excluding the starting stage). The one exception is Toxicity's "Toxic dust" (200 kTi): its stage asset has no name key, so the name is inferred and marked medium confidence.

## Known gaps

- Ti's 10th and 11th labels are assumed to be named RTi/QTi; no planet gets near them.
- Not modelled: the multiplayer terraformation factor, Toxicity's energy cap at low purification, underwater power loss, optimizer range and capacity, and growth/production/energy-fuse side effects other than ×.
- Fandom wiki pages return 403 to automated requests, so they weren't used directly.
