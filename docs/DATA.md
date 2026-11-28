# Data provenance

The calculator is only as good as its numbers. This page says where each number comes from and how much to trust it. In the app, **Machine data** shows each machine's sources and confidence, and lets you override any value in your browser.

## Machines: `src/data/machines.json`

- **Source:** a community dump of the game files for *The Planet Crafter v2.103*: [`rizeabovedataworks/planetcraftercompaniondata` `data_v15.json`](https://raw.githubusercontent.com/rizeabovedataworks/planetcraftercompaniondata/main/data_v15.json). Every building with a non-zero energy or terraforming stat is included (125 machines).
- **Cross-check:** independent web research (wiki tables quoted in search results, guides, Steam threads) was compared value by value.
  - `high` (114 machines): web sources agree on energy and every output.
  - `medium` (11): only the game files cover it. That is the Toxicity purification machines plus one name with a diacritic that didn't match.
  - No machine had a web value that disagreed with the game files.
- **Blueprint planet** notes come from [`mikehauck/planet-crafter-planner`](https://github.com/mikehauck/planet-crafter-planner). They say where a blueprint is found, not that the machine only works on that planet.
- **Regenerate** when a new dump is published:

```bash
curl -sLO https://raw.githubusercontent.com/rizeabovedataworks/planetcraftercompaniondata/main/data_v15.json
node scripts/import-game-data.mjs data_v15.json [research.json] [planner-items.json] > src/data/machines.json
```

Units are the game's internal base units per second: O₂ **ppq**, heat **pK**, pressure **nPa**, plants/insects/animals **g**, purification **Pu**. Energy is in **kW**; positive means produced.

## Rules the engine applies: `src/lib/model.js`, `src/data/stats.json`

These come from [`perara/planet-crafter-dedicated-server`](https://github.com/perara/planet-crafter-dedicated-server) (GPL-3.0), a server reimplementation with parity tests against the real game. Only facts were taken from it, no code.

| Rule | Detail | Source |
|---|---|---|
| Ti | O₂ + Heat + Pressure + Biomass, plus Purification once the planet's purification is above 0 | `units.rs` |
| Biomass | Plants + Insects + Animals | `units.rs` |
| Power | Machines run only if production is **strictly greater** than consumption. Being exactly balanced counts as a shortage. | `energy.rs` |
| Power cutoff | Oxygen, heat, pressure and purification generation drop to **0 planet-wide**, including zero-energy items like flower pots. Plants, insects and animals keep growing. | `units.rs` |
| Machine multiplier M | M is the sum of the % of the seeds, larvae, eggs and fuses inside a machine, divided by 100. It **replaces** ×1 rather than adding to it, and applies to that one stat. | `machines.rs`, `production.rs` |
| Rockets | Planet-wide multiplier per stat equal to the sum of the rockets' multipliers. It **replaces** ×1, so one T1 rocket gives ×10 and two give ×20. | `units.rs`, `rockets/tests.rs` |
| Terraformation pace | Scales all generation except energy | `units.rs` |
| Unit ladders | Each step is ×1000. O₂ goes ppq→ppm, heat pK→mK, pressure nPa→Pa, biomass g→Tt, Ti up to YTi. | `units.rs` (label counts) |

Not modelled: the multiplayer terraformation factor, Toxicity's energy cap at low purification, machines placed underwater (which get no power), optimizer range and capacity, and growth/production fuses.

## Rockets: `src/data/modifiers.json`

| Rocket | × each | Confidence | Basis |
|---|---|---|---|
| O₂ T1 | 10 | high | reimplementation test against game data |
| Heat T1, Pressure T1 | 10 | medium | guides, pindrop snippet, same mechanism |
| O₂/Heat/Pressure T2 | 60 | low | pindrop snippet; Fandom says 5000% (×50) |
| Plants / Insects / Animals T1 | 12.5 / 15 / 17.5 | low | Fandom Rockets page only |
| Purification | unknown | — | not found |

Fuses: an O₂ fuse T1 is 500% (×5), confirmed in game data. Heat, pressure and plant fuses are reported at 500%. A T1 optimizer reaches 5 machines per fuse (range 120); a T2 reaches 8 (range 250).

## Stages: `src/data/planets.json`

Prime thresholds come from pindrop.gg's game-file tables, seen only through search snippets because the site was unreachable from the build environment. Blue Sky at 175 kTi is also confirmed by the in-game welcome message. Selenea is medium confidence. Humble (intermediate stages missing), Toxicity, Aqualis (final stage only) and Skeo (none) are partial or low confidence. Use **Custom target** for anything missing.

## Known gaps

- Fuse values other than O₂ T1, and every rocket value except O₂ T1, need confirming in-game.
- Stage lists for Humble, Toxicity, Aqualis and Skeo are incomplete.
- Seed, larva and egg multipliers vary by item and have changed between versions, so none are shipped. Enter M per machine.
