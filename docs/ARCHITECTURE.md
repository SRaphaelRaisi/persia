# PERSIA: House of Strength — architecture & module contracts

Static site, vanilla JS, no build step, no frameworks, **no external assets** (all art is procedural
canvas drawing, all audio is Web Audio synthesis). Google Fonts `VT323` / `Press Start 2P` via `<link>`
(must degrade to system monospace). In-game language is **Persian only** — never Roman terms. All fighters are male.

`index.html` loads `css/*.css` and then `js/*.js` **in filename order** as classic `<script>` tags.
Classic scripts share one global scope: top-level `function`s, `const`s and `let`s in one file are visible
to later files. **Load-time code may only reference things defined in the same or earlier files**
(call-time references to later files are fine).

## Files

| file | role |
|---|---|
| `js/00-util.js` | `S` (saved state), `RT` (runtime, never saved), seeded RNG `R/RI/RP/RC` (gameplay), visual RNG `rnd/rndi/rndp`, `clamp/lerp/dist/esc/uid/$`, **HOOKS / ACTIONS / GATE_TABS** registries |
| `js/01-balance.js` | `B` — every tunable number lives here |
| `js/02-audio.js` | `AU` (music + sfx), `Crowd`, `Rain` |
| `js/03-content.js` | `C` — names, traits, blessings, rivals, recruits, events (all copy is original) |
| `js/04-state.js` | fighter model, gear, `newGame`, `save/load`, `log/toast`, candidates, games scheduling, `upgradePiece` |
| `js/05-day.js` | `gameTick`, `endOfDay`, `taxDay`, `doEnding` |
| `js/06-sprites.js` | canvas setup, `px`, `drawBig` fighter sprite |
| `js/07-yard.js` | hall layout (POSTS/BUILDINGS), seasons, hall drawing, floaters, sprites in the hall, pointer input |
| `js/08-panels.js` | panels/modals, fighter sheet + paper-doll, roster, staff, Gate tabs, top/bottom bars |
| `js/09-arena.js` | games/pit setup, fight simulation (`updateFight`, `doAttack`, `resolveHit`, AI), results, arena drawing |
| `js/10-main.js` | events, finale, endings, title, settings, tutorial coach, click dispatcher, keyboard, main `frame()` loop |
| `js/11-alerts.js` | alerts, farmans (event letters), journal, forecasts, auto-pause, must-answer |
| `js/12-economy.js` | ledger, markets, purses, soft-failure ladder, patrons |
| `js/13-progression.js` | fighter XP/levels/ranks/perks, Morshed tree, buildings |
| `js/14-campaign.js` | Haft Khan calendar, khan scrolls, rewards, campaign state |
| `js/15-bosses.js` | boss AI (telegraphed moves on the fight clock), boss sprites |
| `js/16-guide.js` | onboarding: first-encounter tips, progressive disclosure (`Guide.unlocked`), hotkeys, `Guide.confirm`, touch long-press |
| `js/99-boot.js` | boots the game **after** every module has registered its hooks |
| `css/style.css` + `css/1x-*.css` | base styles (graphics owns style.css) + one stylesheet per feature module |

`index.html` already links every module file and stylesheet above and contains the DOM containers
`#alertstack` and `#omenstrip` — feature workstreams should not need to edit `index.html`.

## Conventions
- `S` must stay JSON-serialisable. New saved fields: add them in `HOOKS.newGame` **and** migrate old saves in `HOOKS.load` (never assume a field exists).
- Gameplay randomness uses `R/RI/RP/RC` (seeded). Visual-only randomness uses `rnd*`.
- Time: one day = `B.DAY_MS` at 1×; `S.t` is the in-day clock; `endOfDay()` rolls the day. Fights run on the fight clock `F.t` (slow-mo aware). **Never use `setTimeout` for gameplay** — queue on the fight clock (`F.pending`) or the day clock.
- One modal at a time (`openModal`/`closeModal`); an open modal pauses time. Panels (`openPanel`) do not pause.
- Drawing uses **logical 480×270 coordinates** everywhere (`px(x,y,w,h,col)`, `drawBig(x,y,opts)`), regardless of the physical canvas resolution.
- Errors inside hooks are caught and logged with `console.error` (the test harness treats any console.error as a failure).

## Extension hooks (00-util.js)
Register with `HOOKS.<name>.push(fn)`. `runHooks` calls all; `firstHook` returns the first truthy result.

| hook | args | when |
|---|---|---|
| `newGame` | `(S)` | new game state built, before first save |
| `load` | `(S)` | after a save loads — migrate here |
| `newFighter` | `(f, opts)` | fighter created |
| `dayStart` / `dayEnd` | `({alive})` / `({alive, starved})` | start / end of `endOfDay` (dayEnd runs before loss checks & save) |
| `frame` | `(dt)` | every hall frame (logic) |
| `drawLudusOverlay` | `()` | after hall sprites are drawn |
| `fighterPanel` | `(f) => html` | extra sections in the fighter sheet |
| `fighterPanelWire` | `(f)` | after the sheet is in the DOM |
| `topbar` / `actionBar` | `() => html` | extra top-bar items / bottom-bar buttons |
| `fightStart` | `(F)` | fight created (set `F.music` to choose the music scene) |
| `combatantInit` | `(c, f, side)` | combatant built |
| `combatantAI` | `(c, F, sim) => true` | return true to take over that combatant's AI this frame (bosses) |
| `modifyHit` | `(hc={F,a,t,dmg,crit,armor})` | mutate before damage is applied (dmg is pre-armour) |
| `afterHit` | `(hc)` | after damage applied (`hc.dmg` is final) |
| `fightEnd` | `(F, playerWon)` | the instant a fight ends |
| `fightResult` | `(F, lines, won)` | push html lines into the result summary (`F.gold`, `F.farrGain` set) |
| `drawCombatant` | `(c, pose) => true` | return true if you drew this combatant yourself (boss sprites) |
| `staffPanel` | `(staffKey) => html` | extra sections in a staff panel (e.g. the Morshed's teachings) |
| `settingsPanel` | `() => html` | extra sections in the Settings panel |
| `drawArenaBackdrop` | `(F) => true` | arena: replace the stands & sand with your own scene (khan wildernesses); sets `fx.custom` (no crowd meter, plaque, front row or camera zoom) |
| `drawArenaGround` | `(F)` | arena: after the floor, before fighters (telegraph markers, props) |
| `drawArenaOverlay` | `(F)` | arena: after fighters & particles (storms, vision masks, boss HUD) |

`ACTIONS['name'] = (el, dataset) => {}` handles `data-a="name"` clicks not handled by the core dispatcher.
`GATE_TABS.push({key, label, render: () => html})` adds a tab to the Gate panel.

## Cross-module APIs (the contracts between feature modules)
The namespaces `SPRITES, FX, Ledger, Econ, Alerts, Prog, Campaign` are **already declared in `js/00-util.js`**
with safe no-op fallbacks, so every module can call them unconditionally and any module can be absent.
The owning module fills them in with `Object.assign(FX, {...})` etc. **Never redeclare these names**
(`const FX = ...` or `function FX` in another file is a SyntaxError that kills the whole game).
Prefer `FX.text(...)` over `txt(...)`, `Prog.awardXP(...)` over `awardXP(...)`, `Campaign.startBossFight(...)`.

### Rendering (owner: graphics) — `js/06-sprites.js`, `js/07-yard.js`
- `txt(str, x, y, {size, col, align, outline, world})` — crisp text drawn at full display resolution, logical coordinates.
- `FX.shake(trauma0to1)`, `FX.hitstop(ms)`, `FX.flash(col, ms)`, `FX.float(x, y, text, kind)` (kind: `dmg|crit|heal|info|gold|xp`), `FX.burst(x, y, kind)` (kind: `blood|spark|dust|gold|petal`).
- `SPRITES[kind] = (x, y, opts) => void` — register custom sprite drawers (bosses, beasts, props). `drawBig` must dispatch to `SPRITES[opts.kind]` when `opts.kind` is set.
- `drawBig` accepts `opts.rank` (0-4) to show a rank sash/belt colour, and `opts.tint` for hit-flash.
- `pxEllipse`, `pxLine` pixel-stepped primitives; `onHud(fn)` draws with px() on the screen-fixed HUD layer (not moved by the arena camera).
- Combatant hints read by the arena renderer: `c.noTag` (no name tag/HP bar), `c.noRing` (no team ring), `c.noPush` (not moved by separation), `c.rad`, `c.boss`; `F.noCrowd` silences stadium shouts.
- `hallT()` (07-yard): the hall's time of day — the day clock turns at dawn.

### Audio (owner: audio) — `js/02-audio.js`
- `AU.music(scene)` scenes: `title, ludus, market, arena, boss, boss:<khanKey>, victory, defeat, nowruz, doom`. Unknown scenes fall back to `arena`.
- `AU.setIntensity(0..3)`; `AU.sfx(name)` — keep existing names, add: `info, good, warn, crit, levelup, rank, coin, tax, clang, hit, crit, kill, roar, growl, hiss, boom, zang, fanfare, parchment`.

### Economy (owner: economy) — `js/12-economy.js`
- `Ledger.add(category, amount, note)` — record every change to darics (positive income / negative expense).
- `Ledger.summary(days)` → `{income:{cat:amt}, expense:{cat:amt}, net, perDay}`; `Ledger.runway()` → days of coin/food/water left.
- `Econ.dailyBurn()`, `Econ.forecast(days)`; `Econ.earn(cat, amt, note)` / `Econ.spend(cat, amt, note)` (preferred over touching `S.darics` directly).

### Alerts (owner: alerts) — `js/11-alerts.js`
- `Alerts.define({id, tier:'crit'|'warn'|'info', test:S=>null|{label, detail, fix, jump}})` — persistent conditions.
- `Alerts.farman({tier, title, body, jump})` — one-off event letters (also written to the journal).
- `Alerts.journal(text, tier)`.
- `Alerts.mustAnswer(label, fn)` — blocks time until the player acts (games/boss/tax days).

### Progression (owner: progression) — `js/13-progression.js`
- `awardXP(f, amount, reason)`; `rankOf(f)` → `{idx, name}`; `hasPerk(f, id)`; facility levels in `S.build`.

### Campaign (owner: campaign) — `js/14-campaign.js`
- `Campaign.state()`; `Campaign.startBossFight(khanKey)` picks the best party and starts the boss (tests & snapshot tool use it).

### Bosses (owner: bosses) — `js/15-bosses.js`
- `Bosses.defs[khanKey]` definitions; `Bosses.start(khanKey, party, opts)` → true if a boss fight began. Khan keys: `lion, thirst, azhdaha, peri, owlad, arzhang, whitediv`.

### Economy extra
- `Econ.houseRank()` → `{idx, name, purseMult}`.

Full numbers for economy, progression, campaign, bosses and alerts: **docs/SYSTEMS.md**.

## Test harness — `tools/` (not deployed)
See `tools/README.md`. Setup once: `cd tools/harness && npm install` (or run a copy outside OneDrive to avoid syncing node_modules).
- `node tools/harness/smoke.js . 3` must print `SMOKE: PASS` before every deploy.
- `node tools/harness/balance2.js . 3 pahlevan --verbose --snapdir=DIR` — full-system autopilot; saves a game state as each khan window opens.
- `node tools/tests/khanlab2.js . DIR 6 [khan] --rested` — fights each khan from those states; `KHAN_TUNE` env overrides `B.bosses.tune`.
- `node tools/tests/boutlen.js .`, `node tools/tests/bosses-features.js .`, `node tools/harness/snapshot.js . OUT`.
- Harness quirk: answer a summons with `ACTIONS.alsummon()` (the player path). `Alerts.answer(id)` dismisses it WITHOUT opening the games/tax/khan screen.
