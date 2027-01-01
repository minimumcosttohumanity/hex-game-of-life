# Hexbloom

Click **Share** to copy a link to the current model, rules, speed, display options, placement settings and CLAN HALL locations. If clipboard access is blocked, copy the selected URL. The link starts a fresh paused run at generation zero. It does not include biomass, Breeder positions, history or random draws. Anyone with the link can read the settings. Links created from a local file open the public GitHub Pages dashboard.

Open the [illustrated Model I guide](model-i-guide.html) or the [Tartarus server specification](model-i-spec.html) in a browser. Both work offline as standalone files and are available from the dashboard tabs.

Hexbloom simulates growing and fading patches of biomass on a 150 × 150 hex map. Each hex has six neighbours and holds 0–7 biomass. The edges wrap, and a five-to-six-hex sea border surrounds the land.

## Run the dashboard

1. Download the repository from GitHub with **Code → Download ZIP** and extract it, or clone it with Git.
2. Open [index.html](index.html) from the extracted folder in a modern browser. Keep the JavaScript files beside it. No server, package installation or internet connection is required.
3. Choose a model in the header. **Model I** opens by default. Switching models reloads the dashboard and clears the current run.
4. Press **Play** or **Step**. The simulation starts empty and paused. Click or drag on the map to plant by hand. Hover to inspect the terrain, biomass, age and, where applicable, parent seed.

**Pause** freezes the run. **Restart** starts an empty run immediately. **Clear** empties the map and pauses. Both keep CLAN HALL locations and reset harvesters and history. **Restore defaults** resets Model I to a paused run at 24 gen/s with four preset CLAN HALLS. In Models II and III it resets rule controls. Playback speeds are 1, 3, 6, 12 or 24 generations per second.

For a first experiment, run Model I for 120 generations. Note the density, double the plain seed chance from 0.05% to 0.10%, restart and compare. Repeat runs to see how much the random draws vary.

## Save and load TOML settings

Use **Save TOML** to download a preset such as `hexbloom-model-1.toml`. Rename the file to describe your experiment. It contains the model, rule values, speed, display toggles, CLAN HALL placement permissions and up to four CLAN HALL coordinates.

Use **Load TOML** to read a preset from your computer. Hexbloom validates the file before applying it, switches models if necessary and starts paused at generation zero. It asks before replacing an existing run. Biomass, active seeds, Breeder positions, random draws and graph history are not saved. Repeating a preset can produce different results.

To edit a preset, start from an exported file and keep all keys and section names. The offline reader supports the exported TOML format with decimal numbers, `true` or `false`, `#` comments and a single-line `spawners` array of zero-based `[column, row]` pairs. Set `spawners = []` for no CLAN HALLS. Enter percentages in the same units shown in the dashboard, for example `spread = 12` for 12%.

## Choose a model

| Model | Where independent blooms start | What happens next |
| --- | --- | --- |
| I · Biomass feedback | Terrain-specific seed draws below the local biomass target | Excess biomass increases decay in permanent and expired patches. |
| II · Continuous growth | Below the local tolerance band | Individual hexes grow, spread and decay independently. Density affects rates. |
| III · Seed patches | Below the current local target | Descendants share one expiry. Active patches grow and spread even above target, then decay. |

All percentages are probabilities per generation unless labelled as multipliers or bonuses. Each successful spread creates one unit on one empty eligible neighbour. New descendants can first spread in the following generation.

## Model I — local biomass feedback

White rings mark active seeds. Each generation starts by adding up the biomass in each wrapped neighbourhood. A hex with seven units contributes seven times as much as a hex with one. The centre and first ring of each CLAN HALL contribute zero. Divide the local total by the number of land hexes in that neighbourhood and multiply by 2,500 to compare it with the target.

Let r be local biomass density divided by the target. Random seed probability is base chance × (1 − min(1, r)). Decay probability is base decay × max(0, r − 1), capped at 100%. At half the target the seed chance halves. At twice the target the decay chance equals its base rate. At the target both are zero. This feedback does not change manual planting, spread, growth, harvesting or guaranteed deposits.

| Control | Default | Effect |
| --- | --- | --- |
| Plain / hills / mountain seeds | 0.05% / 0.05% / 0.05% | Independent probability per empty hex, from 0% to 100%. Enter 0.06 for 0.06%. |
| Seed lifetime | 100 turns | Each new seed gets 1–100 full turns after birth. Existing seeds retain their expiry. |
| Neighbour spread | 12% | Each active patch hex rolls to colonise one empty neighbour with one unit. |
| Spread retained per step | 40% | Multiply neighbour spread by pᵈ, where p is this percentage as a fraction and d is the wrapped hex distance from the original temporary seed or permanent CLAN HALL to the destination. At 50% retention, 12% becomes 6%, 3% and 1.5% at distances 1, 2 and 3. |
| Biomass growth | 40% | Each active hex independently rolls to add one unit to itself, up to seven. |
| Biomass decay | 0% | Each hex rolls to lose one unit per turn from the first turn of a permanent patch or after a temporary seed expires. |
| Target biomass per 2,500 land hexes | 50 | Reference density for both formulas, adjustable from 1 to 2,500. |
| Smoothing radius | 30 steps | Wrapped neighbourhood used for both probabilities and the heatmap, adjustable from 1 to 74. |

Spread and growth can both succeed in the same turn. Set biomass growth to 0% for single-unit patches, or neighbour spread to 0% to grow only in place. After expiry, each successful decay roll removes one unit. A zero land seed rate disables spontaneous seeding there, but still allows incoming spread and hand planting. Water never holds biomass in any model. All local and global densities exclude water from both the counts and the area.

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

During the active phase each hex can gain biomass up to seven and spread. Natural decay is suspended. After expiry, growth and spread stop and decay begins. Breeders can remove biomass during either phase. An active seed survives harvesting at its origin until its scheduled expiry.

## Shared settings for Models II and III

| Terrain | Growth | Decay |
| --- | ---: | ---: |
| Water | Disabled | Disabled |
| Plain | 10% | 10% |
| Hills | 8% | 12% |
| Mountains | 4% | 15% |

Growth and decay each range from 0% to 100%. Zero growth blocks new biomass on that terrain. **Sea-facing foothills** sets the independent seed preference from 1× to 40×, default 16×. At 16× an ordinary eligible hex receives one sixteenth of the foothill chance.

Foothills are ocean-facing plains 1–4 steps from a connected range of at least ten mountain hexes. Hills can lie in between. The plain must be closer to the map edge than the ridge. Coverage is capped at 10% of the map. **Show foothills** highlights eligible sites.

### Density controls

- **Mean target** defaults to 50 occupied hexes per 2,500 land hexes, so the whole-map target is 2% of the land area. The slider covers 0–200.
- **Wave amplitude** defaults to 20%. The target at generation g is mean × (1 + amplitude × sin(2πg/14)), where amplitude is a fraction. Set it to 0% for a constant target.
- **Density radius** defaults to 28 and ranges from 1 to 74. Each hex samples a wrapped neighbourhood of 1 + 3r(r + 1) hexes. The target is scaled to the land area inside that neighbourhood.
- **Density tolerance** defaults to ±10%. In Model II it sets the thresholds for extra spawning and decay. In Model III it changes heatmap colours only.

The [terrain preview](terrain-model1.png) shows the shared map before seeding. The generator uses the scanned terrain proportions and smooths separate water, elevation and ridge fields to approximate the size of continuous regions. All positions are synthetic.

## Read the dashboard

The green graph tracks biomass per 2,500 hexes for Model I and counted occupied hexes for Models II and III. Gold shows the target over the last 120 generations. Each occupied hex counts once regardless of biomass. The biomass total sums all units, including CLAN HALL cores. Dark purple represents one unit and bright green seven.

The heatmap shows low density in blue, near-average or near-target density in green and high density in orange. Mean and standard deviation refer to local biomass in Model I and occupancy in Models II and III, normalised per 2,500 land hexes and sampled only on land.

## CLAN HALLS and harvesting

These optional rules apply to all three models.

- Choose **Place CLAN HALLS** and click up to four eligible locations. Click a CLAN HALL again to remove it. Terrain checkboxes control placement. CLAN HALLS require land and a minimum separation of 15 wrapped hex steps. Placement, preset loading and each step of migration enforce this distance.
- **Model I:** Each CLAN HALL is a permanent active seed. Each round it deposits one unit on its centre before harvesting, capped at seven. An established centre can also grow normally. By default **Guarantee radius-1 land deposits** is enabled to add one unit at the centre and each land neighbour after decay and before harvesting. The seven-unit cap still applies. The centre and descendants roll for decay immediately after growth and deposits, before harvesting. Even a fresh deposit can disappear. The seed stays active at zero biomass until removed.
- **Models II and III:** The first pulse establishes the centre. Later pulses add one to the centre and six neighbours, up to seven.
- All models exclude the centre and its six neighbours from density counts. The gold radius-two area protects against natural decay except for Model I permanent patches.
- **Breeders per CLAN HALL** defaults to 10 in Model I and 2 otherwise, from 0 to 100. **Harvest protected cells** is enabled by default in Model I to include the gold areas. Each Breeder takes at most one unit per round on arrival.
- Teams coordinate reachable targets. Breeders start with eight (six in Models II and III) movement points per round. Plains cost one, hills two and mountains three. Water is impassable. The **Max harvest radius** slider limits harvest sites to 1–74 steps from home (15 in Model I, 20 otherwise). Breeders can travel outside the radius across multiple turns to reach an in-range site, but cannot collect outside it. Breeders outside a reduced radius redeploy from home. Breeders may pass through each other but must end on distinct hexes.
- **Max harvest radii** shows the configured limit, even without a harvest. **Harvest flashes** marks harvested cells. Each team chart shows 120 rounds of yield, cumulative harvest and deployment.

### Optional migration

**Allow CLAN HALL migration** is enabled by default in Model I to move after harvest when yield is strictly below 75%. Yield is units collected this round divided by configured Breeders for that hall. With zero Breeders, migration is inactive. The chart reports yield and whether the hall moved.

- **CLAN HALL movement** defaults to 6 points in Model I and 10 otherwise. **Breeder movement** defaults to 8 in Model I and 6 otherwise. Both sliders range from 1 to 30 points per round.
- Each hall looks for more harvestable biomass per land hex in a six-step neighbourhood. It takes a least-cost land route toward the richest reachable area, preferring closer destinations on ties. It stays put if no improvement is available.
- Plains cost 1, hills 2 and mountains 3. Neither unit can travel over water. Unspent movement expires each round.
- The hall retains its team ID and yield history. Breeders keep their positions and travel back into range before harvesting. In Model I the previous permanent patch expires and the hall establishes a new permanent seed at its destination.
- Presets store the current hall coordinates and movement controls. Older presets load with migration off and default movement rates.

## Tests

With Node.js installed, run these commands from the repository folder. No additional packages are needed.

```sh
node model1.test.js
node garden.test.js
node model3.test.js
node migration.test.js
```

The dashboard loads the generated map from [terrain.js](terrain.js). The optional terrain extraction script requires a separate TartarusTools archive. It is unnecessary for normal use.
