# Hexbloom

Hexbloom simulates growing and fading patches of biomass on a 150 × 150 hex map. Each hex has six neighbours and holds 0–7 biomass. The edges wrap, and a five-to-six-hex sea border surrounds the land.

## Run the dashboard

1. Download the repository from GitHub with **Code → Download ZIP** and extract it, or clone it with Git.
2. Open [index.html](index.html) from the extracted folder in a modern browser. Keep the JavaScript files beside it. No server, package installation or internet connection is required.
3. Choose a model in the header. **Model I** opens by default. Switching models reloads the dashboard and clears the current run.
4. Press **Play** or **Step**. The simulation starts empty and paused. Click or drag on the map to plant by hand. Hover to inspect the terrain, biomass, age and, where applicable, parent seed.

**Pause** freezes the run. **Restart** starts an empty run immediately. **Clear** empties the map and pauses. Both keep fixed spawner locations and reset harvesters and history. **Restore defaults** resets rule controls. Playback speeds are 1, 3, 6, 12 or 24 generations per second.

For a first experiment, run Model I for 120 generations. Note the density, double the plain seed chance from 0.06% to 0.12%, restart and compare. Repeat runs to see how much the random draws vary.

## Choose a model

| Model | Where independent blooms start | What happens next |
| --- | --- | --- |
| I · Emergent density | Terrain-specific random draws anywhere eligible | Patches spread for a fixed lifetime, then decay. Density is observed only. |
| II · Continuous growth | Below the local tolerance band | Individual hexes grow, spread and decay independently. Density affects rates. |
| III · Seed patches | Below the current local target | Descendants share one expiry. Active patches grow and spread even above target, then decay. |

All percentages are probabilities per generation unless labelled as multipliers or bonuses. Each successful spread creates one unit on one empty eligible neighbour. New descendants can first spread in the following generation.

## Model I — emergent density

Every eligible empty hex gets a seed draw based on its terrain. There is **no target, density feedback or foothill bonus**. The heatmap radius only changes the display. White rings mark active seed origins.

| Control | Default | Effect |
| --- | --- | --- |
| Water / plain / hills / mountain seeds | 0% / 0.06% / 0.03% / 0.01% | Independent probability per empty hex, from 0% to 100%. Enter 0.06 for 0.06%. |
| Seed lifetime | 14 turns | Each new seed gets 1–100 full turns after birth. Existing seeds retain their expiry. |
| Neighbour spread | 12% | Each active patch hex rolls to colonise one empty neighbour with one unit. |
| Biomass growth | 10% | Each active hex independently rolls to add one unit to itself, up to seven. |
| Post-expiry decay | 10% | Each unprotected hex in an expired patch rolls to lose one biomass each turn. |
| Heatmap radius | 28 steps | Compare local occupancy with the observed map mean, using a ±10% colour band. |

Spread and growth can both succeed in the same turn. Set biomass growth to 0% for single-unit patches, or neighbour spread to 0% to grow only in place. After expiry, each successful decay roll removes one unit. A zero land seed rate disables spontaneous seeding there, but still allows incoming spread and hand planting. Zero water seeding also blocks spread, planting and pulses on water.

## Model II — continuous growth

An empty hex can bloom spontaneously when local occupancy is below the lower tolerance limit. The chance rises with the shortfall. Occupied hexes independently roll to gain one biomass, lose one and spread. A gain and loss can cancel. Age records time occupied and never triggers death by itself.

| Control | Default | Effect |
| --- | --- | --- |
| New bloom chance | 0.5% | Base chance at zero density on an eligible foothill, before bonuses and population feedback. |
| Adjacent bloom chance | 1.5% | Chance per occupied hex at target density. |
| Extra spawning below range | 100% | Doubles spontaneous spawning and adjacent spread below the lower limit. |
| Extra decay above range | 100% | Doubles terrain decay above the upper limit. |
| Density response | 3 | Strength of local and map-wide feedback on growth and spread. Zero removes this scaling. |

The two bonuses range from 0% to 300%. Density response ranges from 0 to 6. Growth and spread can rise to four times their base rates before the extra spawning bonus. Occupancy can overshoot the target.

## Model III — seed patches

Only below-target neighbourhoods admit new seeds, including hand-planted seeds. Density controls seed admission only. Every descendant inherits the original seed ID and expiry. Spreading never extends a patch's life.

| Control | Default | Effect |
| --- | --- | --- |
| Seed lifetime | 14 turns | 1–100 active turns after birth, fixed when the seed starts. |
| Seed chance | 0.45% | Probability per eligible empty foothill below target each round. |
| Patch spread | 12% | Probability per active patch hex of adding a neighbour. |
| Post-expiry decay | 100% | Scales terrain decay from 0% to 300% of its listed chance. |

During the active phase each hex can gain biomass up to seven and spread. Natural decay is suspended. After expiry, growth and spread stop and decay begins. Harvesters can remove biomass during either phase. An active seed survives harvesting at its origin until its scheduled expiry.

## Shared settings for Models II and III

| Terrain | Growth | Decay |
| --- | ---: | ---: |
| Water | 0% | 15% |
| Plain | 10% | 10% |
| Hills | 8% | 12% |
| Mountains | 4% | 15% |

Growth and decay each range from 0% to 100%. Zero growth blocks new biomass on that terrain. **Sea-facing foothills** sets the independent seed preference from 1× to 40×, default 16×. At 16× an ordinary eligible hex receives one sixteenth of the foothill chance.

Foothills are ocean-facing plains 1–4 steps from a connected range of at least ten mountain hexes. Hills can lie in between. The plain must be closer to the map edge than the ridge. Coverage is capped at 10% of the map. **Show foothills** highlights eligible sites.

### Density controls

- **Mean target** defaults to 50 occupied hexes per 2,500, equivalent to 450 across the map. The slider covers 0–200.
- **Wave amplitude** defaults to 20%. The target at generation g is mean × (1 + amplitude × sin(2πg/14)), where amplitude is a fraction. Set it to 0% for a constant target.
- **Density radius** defaults to 28 and ranges from 1 to 74. Each hex samples a wrapped neighbourhood of 1 + 3r(r + 1) hexes. The target is scaled to that area.
- **Density tolerance** defaults to ±10%. In Model II it sets the thresholds for extra spawning and decay. In Model III it changes heatmap colours only.

The [terrain preview](terrain-model1.png) shows the shared map before seeding. The generator uses the scanned terrain proportions and smooths separate water, elevation and ridge fields to approximate the size of continuous regions. All positions are synthetic.

## Read the dashboard

The green graph tracks counted occupied hexes over the last 120 generations. Models II and III also show the changing target in gold. Each occupied hex counts once regardless of biomass. The biomass total sums all units, including spawner cores. Dark purple represents one unit and bright green seven.

The heatmap shows low density in blue, near-average or near-target density in green and high density in orange. Mean and standard deviation refer to local occupied-hex counts in the selected radius.

## Fixed spawners and harvesting

These optional rules apply to all three models. Fixed spawners are separate from temporary seeds.

- Choose **Place spawners** and click up to four eligible locations. Click a spawner again to remove it. Terrain checkboxes control placement. Water is disabled by default.
- The first pulse establishes the centre. Later pulses add one to the centre and six neighbours, up to seven. These seven hexes are excluded from density counts. The gold radius-two area is protected from natural decay.
- **Harvesters per spawner** defaults to 2, from 0 to 100. Enable **Harvest protected cells** to include the gold areas. Each worker takes at most one unit per round on arrival.
- Teams coordinate reachable targets. Workers have six movement points per round. Plains cost one, hills two and mountains three. Water is impassable. Routes stay within 20 hexes of home. Workers may pass through each other but must end on distinct hexes.
- **Harvest radii** marks the farthest successful collection per team that round. **Harvest flashes** marks harvested cells. Each team chart shows 120 rounds of yield, cumulative harvest and deployment.

## Tests

With Node.js installed, run these commands from the repository folder. No additional packages are needed.

```sh
node model1.test.js
node garden.test.js
node model3.test.js
```

The dashboard loads the generated map from [terrain.js](terrain.js). The optional terrain extraction script requires a separate TartarusTools archive. It is unnecessary for normal use.
