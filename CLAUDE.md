# Licence Run

Browser driving-exam game in an NFSU2-like style: 3D night city, chase camera, and an examiner that scores every move by the real practical-exam rules of **Germany, France or Bulgaria**. It's original code and art. Nothing is taken from EA / nfsu2.xyz, and it must stay that way.

- Static site with no build step: `index.html` (markup and CSS), `js/game.js` (all game code), and `js/assets.js` (generated `ASSETS` data URIs plus `FACADES` metadata, about 7.8 MB).
- External dependencies, all pinned: three.js r128 UMD from cdnjs, `RGBELoader` from jsdelivr (`three@0.128.0/examples/js/loaders/RGBELoader.js`), and the Google Font *Exo 2*. Exo 2 covers the Cyrillic needed for Bulgarian.
- Hosted on GitHub Pages: `.github/workflows/pages.yml` deploys `index.html`, `js/`, `LICENSE` and `NOTICE` on every push to `main`. Also published as a claude.ai artifact: https://claude.ai/artifact/L82yDBwjbFGY6AfU6wAW3F (slug `9ad90df0-cfea-4ac1-9974-c86781500d3e`).
- Licence: the code is Apache-2.0. The images keep their own licences: CC0 from Poly Haven, and Wikimedia photos under PD, CC0 or CC BY-SA. Keep `NOTICE` and the in-game *Photo credits* list in sync whenever an image changes.
- Never fetch assets or data from `.ru` or `.cn` domains.
- Training game, not an official exam. Keep the in-game disclaimer (`simNote`).

## Scope (v1)

- Countries (rule packs): `de`, `fr`, `bg`. UI languages: `en`, `de`, `fr`, `bg`. Language is chosen independently of country.
- Vehicles: A motorcycle, B car, C truck, D bus. Each has its own physics (`SPEC`) and speed limits.
- Modes: Exam (fails stop the test and show a result screen) and Practice (faults are shown, and the score resets on a fail).
- Time: night (default) / day.
- Routes (`S.route`): `mix` (random), `town`, `country` (west loop `G[0][2]–W1–W2–N1`), `mw` (motorway loop), `full`. `ROUTES` builds the key nodes and `pickStart` puts the player on a random town edge.
- Not built yet: roundabouts, parking manoeuvres, hazard-perception clips, offline bundling of three.js.

## Code map (`js/game.js`)

| Area | Key identifiers |
|---|---|
| i18n | `T` (UI strings), `F` (fault title + explanation per language), `CATN` (French skill names), `SCORE` (scoring description per country × language), `t()`, `ft()` |
| Country data | `CO[cc]`: `lim[cls] = {u, r, m}` (km/h, `m:null` = no motorway limit), town name/sign style, motorway sign colour, `ra` (red+amber phase), zone word |
| Severity | `SEV[code] = [de, fr, bg]` with `m` minor, `M` major, `S` serious/eliminatory/dangerous, `i` info, `null` ignored |
| French grid | `FRCAT` (fault → skill), `CATS` (11 skills, total 31) |
| Road network | `nodes`, `edges`, grid `G[i][j]` (5×5, spacing `SP=100`, lane width `LW=3.5`), rural loops `N1, M1, Ma, Mb, M2, S1` and west `W1, W2` (`N1` is a rural T-junction with corner fillets) |
| Junctions | `n.arms[d]` (d: 0 E, 1 S, 2 W, 3 N; vectors `AV`), `n.ctl[d]` ∈ `light, stop, yield, prio, none`, `n.H` (node half-size: town 11, perpendicular rural bends `half+28` with `n.curve`) |
| Rules engine | `lightState`, `bez/bezAt` (paths through a node), `conflict` (geometric path overlap, cached), `mustYield` (rank → right-hand rule → left turn vs oncoming), `fixOut` |
| Surface | `classify(x,z)` → `road / side / grass / wall` (kerb arcs at town corners, block interiors and motorway barriers are `wall`) |
| AI traffic | `AI[]`, `spawnAI`, `updAI` (IDM car-following, `lineStop`, `blockedAt`, `exitBlocked`, motorway lane logic, indicators) |
| Pedestrians | `crossings`, `updPeds`, `cBlocked` |
| Player | `P`, `physics` (kinematic bicycle model), `roadState` (edge/node tracking, approach info `P.app`), `monitor` (lane/speed/distance rules), `onEnterNode` / `onExitNode` (STOP, red/amber, indicator, right-of-way snapshot), `collide` |
| Scoring | `makeModel()` per country, `fault(code, cooldown)` |
| Route | `newRoute`, `buildPath` (Dijkstra, no U-turn on the first hop), `nextInstr`, reroute on a wrong turn, `route.pull` → stop on the right to finish |
| World look | Photo materials via `ptex` (asphalt, pavement, grass). `buildCity` lines every block with `FACADES` photo buildings; `upper`-kind facades get a shop-front storey. `applyPhotoTime` handles night dimming and window glow. `treeGeo` / `plantTrees` build instanced trees (bark trunk plus real-leaf foliage cards). `loadHDR` loads the HDR skies used for both background and env map. |
| HUD/UI | `hud`, `drawMini`, `renderScore`, `endExam`, `toMenu`, touch buttons `.tb`, gamepad `readPad` |
| Test hooks | `window.__lr` (exposes internals and `step(dt)`); `P.auto = {st, t}` overrides steering/throttle for an autopilot |

## Rules data (sources checked Dec 2026)

Default limits in km/h (town / outside town / motorway); Zone 30 applies to everyone.

- **DE**: A, B 50/100/none (130 advisory); C (>7.5 t) 50/60/80; D 50/80/80.
- **FR**: A, B 50/80/110 (learner/probationary cap; 130 for experienced drivers); C 50/80/90; D 50/80/100.
- **BG**: A, B 50/90/140; C 50/80/90; D 50/80/100.
- Signs on the map: 70 on `N1–M1`, 120 on `Ma–Mb`. A new limit takes effect about 22 m after the node boundary (grace for the sign position).

Scoring models:

- **BG** (IAAA method, real): minor 1, major 3, dangerous 10. Pass ≤ 9 points and ≤ 6 points from major errors.
- **FR** (ECE grid, simplified): 31 points over 11 skills; pass ≥ 20 with no eliminatory (`S`) fault. Minor −1, major −2 in that skill. "Checks & first aid" (3) is not simulated and is given automatically. Harsh braking (`i`) costs the eco/courtesy bonus.
- **DE** (approximation; the real German test is examiner judgement, not points): any `S` fails at once. Minor faults count 1 (major 2), and you fail at 6 points or after the same fault 3 times. Label it as simplified wherever it is shown.

Right of way is the same model in all three countries: lights > priority road > unmarked (yield to the right) > yield/STOP. Left turns yield to oncoming traffic going straight or right. A yield is only required if the paths actually conflict.

## Design decisions to keep

- Light state and STOP speed are measured when the **front** crosses the stop line, and re-armed if the vehicle stops after creeping over. The node-entry check uses the stored value, so long vehicles aren't falsely flagged.
- Collisions only count against the player if the player drove into the other vehicle (player moving, other vehicle ahead in the direction of travel).
- `REVERSE_MW` needs reverse input (`P.revIn`); a crash bounce doesn't count.
- Indicators self-cancel after a heading change of more than about 63° once the steering straightens, and also on exiting the junction turn they signalled.
- Bends (degree-2 nodes) never require indicators or yielding.
- AI deadlock breakers: patience timer at the stop line (only if the node is empty), "don't block the box" (`exitBlocked`), and same-direction-only leaders after waiting more than 1.5 s inside a node.
- `[hidden]{display:none!important}` is required because `.dlg` uses `display:grid`.
- Coarse-pointer (touch) layout uses separate portrait and landscape media queries. Keep controls clear of HUD panels.
- All values loaded into the DOM are our own strings. Keep using `textContent` for anything dynamic from outside.

## Testing

Headless Chrome via Playwright with SwiftShader (`--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`). Route the cdnjs three.js URL and the jsdelivr `RGBELoader` URL to local copies (`npm pack three@0.128.0`), and abort the Google Fonts requests.

- **Smoke test**: load, screenshot the menu, click `#startBtn`, hold W, check there are no `pageerror`s.
- **Full exam sim**: inject an autopilot that sets `P.auto` from a pure-pursuit path built from `route.path` + `bez`, obeys lights/STOP/yield/crossings, and signals at junction turns only. Step `__lr.step(1/60)` in a loop with no rendering. Seed `Math.random` for repeatable runs. Expect PASS for B/A/C in most seeds. Bus runs often fail on kerbs (narrow 3.5 m town lanes).
- **Unit scenarios**: teleport `P` (use the real edge length for direction), then step. Each of these has been verified to fire: STOP, PED, LEFT_LANE, LANE_NO_IND, KEEP_RIGHT, YIELD, NO_IND, WRONG_IND, RED_LIGHT, AMBER, SPEED/SPEED_HIGH, DISTANCE, CURB, OFFROAD, ONCOMING, COLLISION, SEATBELT.
- Autopilot failures are usually the autopilot's fault (no lookahead for limit changes, cone-only leader detection around bends). Check that before changing game rules.

## Conventions

- No build step. Pin library versions. `js/assets.js` is generated from the images in `assets/`. Edit it with a script, never by hand.
- When adding a fault: add `F[code]` in all 4 languages, `SEV[code]` for all 3 countries, and `FRCAT[code]`.
- When adding a country: add `CO`, `SCORE` text in all 4 languages, severities, sign styles, and a check of its real speed limits and exam scoring against official sources (cite them in this file).
- Translations are machine-quality. Get native-speaker review before calling any language final.
