# PERSIA — systems design (economy, progression, campaign, bosses, alerts)

The shared spec for the Wave 2 builders. Numbers are **starting values** — put every tunable in your own
module as `Object.assign(B, { <yourArea>: {...} })` (economy may also edit existing values in `js/01-balance.js`).
Where this doc and the research digest disagree, this doc wins. Persian terms only; all fighters male.

## Why (baseline measured by the balance autopilot, before this revamp)
- **24/24 autopilot years ended in collapse** ("No fighters, no coin"); the roster was often **0 by day ~9**.
- Cause #1: the free Pit is a **blood** match → a player following the game's own advice loses ~3 fighters in 10 days.
- Cause #2: **Farr** averaged 6–20 against the 60 needed for Nowruz — there was no path to the finale.
- Cause #3: recovery is slow (+2 HP/day natural) → fighters are rarely fit → income stalls.
- Bug: when tax day and a games day coincide, the games modal **replaces** the tax modal (tax never resolved).
- There is no progression besides slow stat training, and no campaign or bosses.

**Design goals:** a competent player reaches Nowruz; a careless one struggles but gets clear warnings and a way back;
deaths are deliberate (blood matches you chose, or you ordered death); the Haft Khan gives the year a spine;
every daric in and out is visible.

## Calendar (96 days = 4 seasons × 24; one day = 24 s at 1×)
| days | what |
|---|---|
| every day | free **Pit** (1/day), optional **Exhibition** (1/day) |
| every 5–7 days | **Games** vs a rival house (opponents shown in advance) |
| 24, 48, 72 | **Satrap's tax** |
| windows below | **Haft Khan** trials I–VII |
| 96 | **Nowruz Grand Tournament** (if invited) → graded ending |

Haft Khan windows: I 8–15, II 19–26, III 31–38, IV 43–50, V 55–62, VI 67–74, VII 79–88.
Scheduling rule: never put a Games day on the same day as tax or a khan's first day (shift ±1).

## Economy (owner: economy, `js/12-economy.js`)
### Income
- **Games purse** = `(30 + tier*22) × houseRank.purseMult × (story 1.25)`, × `(1 + crowd/150)` on a win; 12% consolation on a loss (existing).
- **Pit (honor, default)**: purse 20–60, loser yields at 0 HP (knocked out; 35% chance of a 2–3 day wound), **nobody dies**.
- **Pit (blood, opt-in toggle in the pit panel)**: purse ×1.8, Farr +2, lethal as today; confirmation text says so plainly.
- **Exhibition** (new, Gate tab or pit panel): 2 of your fighters spar (or 1 vs a hired sparring partner), both yield at 30% HP, no wounds; +20/10 XP (winner/loser), 10–25 darics from the crowd, +1 Farr. 1/day.
- **Wagers** (existing ×2), **khan purses** (campaign), **events**, **Nazr vows** (campaign).
### Expenses
Wages (existing, daily), food 2 / water 1 per unit at market (price drift ±15%, mean-reverting, shown with an arrow), gear, recruits, staff hire/upgrade, buildings (progression), blessings, tax, Satrap gifts, loan interest.
### Ledger / Daftar
- `Ledger.add(cat, amt, note)` records **every** daric change (keep 30 days). Categories — income: `pit, games, exhibition, wagers, khan, events, vows, sales, loans`; expense: `wages, food, water, gear, recruits, staff, buildings, blessings, tax, gifts, interest, healing`.
- Route all existing daric changes through `Econ.earn/Econ.spend` (market buys, gear upgrades, hires, recruits, treat/repair, bets, tax, purses).
- **Ledger Gate tab** (replace the current one): this 7 days by category (income vs expense), net/day, a 20-day darics sparkline (DOM or small canvas), runway in days (coin/food/water), next tax date + amount + projected shortfall.
- Top bar: darics plus 7-day average net per day, coloured (e.g. `312  −18/day`).
### Healing baseline (fixes cause #3)
Natural +4 HP/day (was +2), Rest post +12/day (was +8). Wounds −1 day/day (existing). Hakim as today (+ Hammam building from progression).
### Soft-failure ladder (replaces instant debt loss)
1. **Unpaid wages**: darics never go below 0 from wages. Each hired staffer has loyalty 5; −1 per unpaid day, +1 per paid day (max 5). At 0 that staffer leaves (can be re-hired). The Morshed never leaves but trains at half speed while unpaid.
2. **Hunger/thirst**: −8 HP and −1 Del per day (existing); a fighter with Del ≤ 3 may desert (10%/day).
3. **Tax**: if you can't pay, **arrears** = 110% of the tax, added to the next tax; Satrap favor −25. If arrears are still unpaid at the next tax day → **Ultimatum**: 3 days to pay everything owed or the deed is seized (the only economic loss). Crit alert with countdown.
4. **Sarraf (money-lender)**: from the Gate, borrow 100 or 200 darics; repay 120%/240% by the next tax day (added to the tax bill if unpaid). One loan at a time.
5. **Recruit floor**: if fewer than 2 fit fighters, the Caravanserai always has one free volunteer (village strongman, base 4).
- Remove the old "darics < 0 for 3 days" and "no fighters and < 40 darics" losses. The only hard loss is the Ultimatum (and the 2-defaults rule is replaced by it).
### House rank (reputation) — `Econ.houseRank()` → `{idx, name, purseMult}`
| Farr | rank | purseMult |
|---|---|---|
| 0 | Unknown | 1.00 |
| 15 | Spoken of in the Bazaar | 1.10 |
| 35 | Respected | 1.20 |
| 60 | Renowned (Nowruz invitation) | 1.30 |
| 100 | Legendary | 1.40 |
Rank-up → farman + fanfare. Progression gates building tiers on rank; the Caravanserai offers better recruits per rank (hero chance 10/20/30/40%).
### Satrap favor & gifts
Gifts in fixed tiers 50/100/200 darics (+5/+12/+28 favor). Favor ≥ 20: games purses +15% and the next games opponent tier −0.5; favor ≤ −30: tax +20%.
### Adaptive difficulty ("heat", gentle and hidden)
Games tier = `(1 + day/16) × start + adapt` where `start` ramps 0.7 → 1.0 from day 5 to day 30; `adapt` −0.5 per own death in the last 12 days, −0.3 per consecutive games loss (floor −1.2), +0.15 per consecutive win (cap +0.6).

## Progression (owner: progression, `js/13-progression.js`)
### XP & levels — `Prog.awardXP(f, amount, reason)`, `Prog.level(f)`, `Prog.rankOf(f)`
Sources: Pit win 30 / loss 15; Games win 45 / loss 20; Exhibition 20 / 10; **Khan win 120 / loss 40**; +10 per kill; +5 for mercy shown by your house; training on a post 4 XP/day × Morshed multiplier (1 / 1.3 / 1.6 by level) (via `dayEnd`).
Cumulative XP for L2..L10: 50 / 120 / 220 / 350 / 520 / 730 / 980 / 1270 / 1600.
Each level: +1 to the fighter's two highest-trained stats and **+1 to those stats' hidden caps** (so levels break the training ceiling); full heal.
### Ranks (the real zurkhaneh ladder) — sash colour via `drawBig` `opts.rank`
| levels | rank | idx | sash |
|---|---|---|---|
| 1–2 | Nowcheh | 0 | white |
| 3–4 | Nowkhasteh | 1 | green |
| 5–6 | Pishkesvat | 2 | lapis |
| 7–8 | Miandar | 3 | crimson |
| 9–10 | Saheb-e Taj | 4 | gold |
### Perks — pick 1 of 2 at levels 2, 4, 6, 8, 10 (a modal that pauses)
Row I (L2–4, any class): *Sang-gir* +10% block; *Javanmard* mercy shown gives +2 Farr; *Iron Stomach* eats half; *Nafas-e Amigh* +25% stamina regen; *Pust-e Gav* +8% max HP.
Row II (L6–8, class): Pahlevan *Separ-e Rostam* +15% shield block & −30% knockback; Do-Tigh *Bad-e Saba* +12% attack speed; Kamandgir *Kamand-e Rostam* +25% lasso success and lasso cooldown −20%; any *Chashm-e Baz* +8% crit.
Row III (L10 capstone, class): Pahlevan *Kuh* immune to disarm; Do-Tigh *Tufan* third strike on a double hit 30%; Kamandgir *Gereh-e Kur* roped foes take +50% (was +30%).
Effects via `modifyHit`, `combatantInit`, `combatantAI` is not needed. `Prog.hasPerk(f, id)`.
### Morshed's teachings (Domina's Doctore tree) — in the Morshed's staff panel (`staffPanel` hook)
Researched one at a time; each costs darics + days (the Morshed doesn't boost training while researching).
- *Forutani* (Humility, 60d/3 days, first): fighters kneel to yield at 15% HP in honor bouts instead of being knocked senseless → half the wound chance. Required for the rest.
- *Nafas-e Amigh* (Deep breath, 90d/4d): +20% stamina regen for all.
- *Gard-e Tigh* (Blade guard, 120d/4d): +8% block for all.
- *Charkh-e Tond* (Swift turn, 120d/4d): +6% dodge.
- *Hozur* (Presence, 200d/6d): +1 blessing slot (3 → 4).
- *Zang-e Piruzi* (Victory bell, 150d/5d): +1 Farr per win.
- *Ostad-e Kamand* / *Ostad-e Do-Tigh* (150d/5d each): +10% damage for that school.
### Buildings (permanent progress that survives deaths) — `S.build = {gowd,hammam,abanbar,matbakh,sardam,khabgah}`
3 tiers each, cost 80 / 200 / 450 darics, build time 2 / 4 / 6 days; tier 2 needs house rank Respected, tier 3 Renowned.
Gowd +15% training & XP per tier · Hammam +6 HP/day and −1 wound-day per 2 tiers · Ab-anbar +2 water/day per tier (×2 in rain) · Matbakh food use −15% per tier · Sardam +1 Farr per win per tier · Khabgah roster cap 8 → 10 → 12.
Build from a "Builders" section (a Gate tab or the dorm panel). Show a small visual in the hall per built tier via `drawLudusOverlay` (keep it tasteful; graphics owns the base hall art).

## Campaign — the Haft Khan (owner: campaign, `js/14-campaign.js`)
Legend beats (Ferdowsi): I lion (Rakhsh kills it while Rostam sleeps) · II the waterless desert (a ram leads to water) · III the Azhdaha that appears in the dark · IV the sorceress/peri at a feast (the Name of Yazdan breaks the glamour; lasso) · V **Owlad, a Mazandarani chieftain** (spared and made a guide — not Turanian) · VI Arzhang Div (war-cry; one blow) · VII the White Div (Div-e Sefid) in his cave; his blood restores sight.
- **Herald farman** 5 days before a window; the window's first day raises a must-answer "The trial awaits" (you may still defer within the window).
- **Khan scroll** (modal): procedural boss portrait (use `SPRITES`), one-line legend, 2–3 "what it does" bullets naming each tell, a live **readiness checklist** (e.g. Azhdaha: ✓ iron weapon · ✗ Flame of Atar hung · ✓ a Kamandgir), recommended power vs your best party's `fpow`, choose the party (size per khan), **Attempt** or **Not yet**.
- Attempt = a boss fight (`Bosses.start`). Loss: fighters carried out wounded (5–8 days), **no deaths except Legend difficulty**; you may retry after 3 days if the window is still open. Window closes → the khan is missed (logged, no penalty beyond lost rewards).
- **Rewards** (khan I→VII): purse 120, 160, 200, 250, 300, 350, 400; Farr +8, 9, 10, 11, 12, 13, 15; 120 XP each party member; a **relic** (permanent passive, own panel/list) and a **hall trophy** drawn via `drawLudusOverlay` (lion pelt, ram's horn, dragon scale, the tanbur, Owlad's pennant, Arzhang's helm, the White Div's horn). Relic examples: Lion pelt +5% max HP all; Ram's horn +1 water/day; Dragon scale −1 damage taken; Tanbur +1 Del/5 days; Owlad as guide (Khan VII: the Div sleeps 8 s at start); Arzhang's helm immune to fear; White Div's horn +10% purses.
- **Owlad choice** after Khan V: *Spare and make him your guide* (+Farr 3, helps Khan VII) or *Take his head* (+Farr 6, crowd loves it, −Javanmardi for the ending).
- **Nazr vows** (Battle Brothers ambitions): days 3, 11, 19, … pick 1 of 3 short goals (win 3 pit fights; gild one helm; raise a fighter to Pishkesvat; hire the Hakim; show mercy twice; finish a building). Reward +5 Farr, 30–60 darics, +1 Del all. Failing costs nothing but −1 Del. Show the active vow + progress.
- **Nowruz invitation**: Farr ≥ 60 **or** ≥ 4 khans cleared. The finale (2 bouts) stays; rename opponents to "Puladvand, champion of the Black Lion" and "Tahmtan of Turan, champion of champions".
- **Graded ending — Nowruz lamps** (replaces the binary quiet ending): points = house rank 0–4 + khans cleared 0–7 + fighters at Miandar or higher 0–3 + treasury (1 at 500, 2 at 1000) + finale (invited 1, won round 1 2, champion 3) + Javanmardi (≥5 mercies 2, ≥2 1). 0–3 → 1 lamp, 4–7 → 2, 8–11 → 3, 12+ → 4. Each lamp count has its own ending text; show the lamps drawn procedurally. Keep the JAHAN-PAHLEVAN title for a finale win. Also a "lamps so far" preview in the ledger or campaign panel.
- `Campaign.startBossFight(khanKey)` picks the best available party and starts the boss (used by tests/snapshots).

## Bosses (owner: bosses, `js/15-bosses.js`)
A boss is a pseudo-fighter object passed to `beginFight` as an opponent (`{name, boss:key, stats, caps, gear, traits:[], cls, ...}` so existing code paths don't crash), tagged in `combatantInit`, driven by `combatantAI` (return true), drawn by `drawCombatant` (return true) using sprites registered in `SPRITES`, damage-shaped by `modifyHit`, and rewarded via campaign on `fightEnd`/`fightResult`. All timing on the fight clock `F.t` — **never setTimeout**.
**Engine:** each boss has phases (by HP%), a weighted move list per phase (never the same move 3× in a row), and every move has **anticipation (≥ 600 ms, with a visible tell + sound) → strike → recovery (the punish window; boss takes +25% damage)**. Show the next move's intent icon above the head and a boss HP bar with phase ticks on the crisp text layer. Adds (minions) where specified, capped. Arena props per khan (reeds, dunes, dark pass with torch circles, garden feast, dust, fortress gate, cave).
**Morshed's calls** (boss fights only): 2 charges (3 if Morshed level 3) as buttons: *Hazar!* (Beware — only during a windup: everyone in the zone steps out/braces) and *Hala!* (Now — only during recovery: +50% damage for 2 s).
| khan | boss | party | HP | armour | signature (tell → hit) | counterplay |
|---|---|---|---|---|---|---|
| I | Man-eater of the Reeds (lion) | 1 | 280 | 1 | claw 9–12 every 1.1 s; **pounce** every 3rd move at the lowest-HP fighter: crouch + tail lash 1200 ms → 26 dmg + 0.8 s knockdown | Charkh ≥ 10 dodges most pounces; bronze+ shield braces and stuns the lion 1.2 s |
| II | The Red Sands + the Ghul | 1–2 | 340 | 1 | **thirst**: after 20 s each fighter loses HP over time (less with Tab) and regains stamina at half speed; **mirages** at 66%/33%: splits into 3, only the real one casts a shadow | pack water skins before the fight (5 water each, ≤3, +15 s each before thirst); hit the one with a shadow |
| III | Azhdaha of the Pass | 2 | 560 | 6 (reduced by (weaponTier−2)×2) | night arena with torch circles; **vanish** 3.5 s then erupts under a fighter (dust ring 1400 ms → 28); **venom breath** cone every 3rd move (rear-up 1500 ms → poison); exposed belly after breath | iron+ weapons pierce scale; Flame of Atar lights the pass; a Kamandgir can rope it out of a vanish |
| IV | The Peri-Witch's Feast | 2 | 440 | 2 | veiled phase: takes 50% damage and heals 2%/s while her tanbur plays; **song of desire** (notes arc 1500 ms → a fighter is charmed 6 s and attacks his ally unless Del×0.04 resists) | a Kamandgir's lasso or the Morshed's call *"In the Name of Yazdan"* breaks the veil; high Del |
| V | Owlad, Marchlord of Mazandaran + 2 riders | 2 | 360 (+140 each rider) | 3 | riders charge along a dust line (1200 ms → 20; shields brace); *Challenge*: Owlad calls out your strongest, others deal −50% to him until that duel resolves | shields; focus the riders first; Owlad yields at 20% HP → the spare/behead choice |
| VI | Arzhang Div at the fortress gate | 3 | 820 | 3 | noon sun-dial: 10 s of every 30 s the div is slowed 30% and takes +25%; **fear roar** (chest-beat 1400 ms → ring; Del < 12 flee 2 s; Lion-Heart immune); adds at 75/50/25% (2 div-lings of 50 HP, max 3) | fight at noon, high Del/Lion-Heart, kill adds, Arzhang's-helm not yet (it's his) |
| VII | Div-e Sefid in his cave | 3 | 1400 | 4 | P1 club slam (1300 ms circle → 36) & sweep (900 ms arc → 18); **P2 the Storm** (66–33%): vision shrinks, −25% accuracy unless Flame of Atar/Mithra's Eye hung, falling boulders with ground shadows; **P3** (<33%): enraged, faster, shorter windups | Owlad as guide (sleeps 8 s at start, ×1.5 dmg); blessings; a full-strength party |
Difficulty scaling: Story HP ×0.8, Legend ×1.25 (+lethal). Target (headless sim, a sensibly-geared party at the expected day): win rate Khan I ~85%, IV ~60%, VII ~45% on Pahlevan.

## Alerts (owner: alerts, `js/11-alerts.js`, `css/11-alerts.css`, DOM `#alertstack`, `#omenstrip`)
- **Persistent alerts** (conditions, RimWorld-style) in a right-side DOM stack (crisp text), priority-sorted crit > warn > info; one row per condition with a count ("3 men wounded"); tooltip: facts / fix / one line of Morshed flavour; **click jumps to the fix** (market, pit, ledger, sheet — repeated clicks cycle culprits; right-click cycles back). Hysteresis (separate on/off thresholds), 2 s minimum display, bounce only on first appearance, max 3 info rows, info hidden while any crit is active.
- **Forecasts**: food/water days, coin runway (darics / daily burn), tax projection (amount, days, projected shortfall), unpaid-staff countdown, ultimatum countdown, boss window countdown, games tomorrow.
- **Farmans** (event letters): scroll icons below the alerts for events/results/deaths/rank-ups/relics/recruits/boss omens; left-click opens with "Go there", right-click dismisses (paper rustle). Everything also goes to the **Journal**.
- **Journal**: a filterable history (all / money / fights / house / campaign), replacing the Ledger tab's text log.
- **Omen strip** under the top bar: 7 day cells (today..+6) with icons for tax, games, khan window, season change, rain, Nowruz; hover for details; click opens the relevant panel.
- **Modal queue**: `openModal` while a modal is open must QUEUE, not replace (fixes the tax/games collision); `closeModal` shows the next.
- **Must-answer**: on games/khan/tax days, time does not advance until answered (the speed buttons read "Answer the summons ▸").
- **Auto-pause settings** (via `settingsPanel` hook, saved in localStorage): on crit — never / slow to 1× / pause (default pause); on warn — never / slow to 1× (default) / pause.
- **Dawn ledger whisper**: at each day rollover a brief line ("Day 14 · +40 pit · −9 wages · −6 bread → 118d · runway 9 days") using `Ledger.summary(1)`.
- Replace `drawWarnRibbon` and most `toast()` usage (keep `toast` as a fallback). Sounds: `AU.sfx('info'|'warn'|'crit'|'good'|'parchment')` rate-limited.
- Catalog (at least): debt/ultimatum (crit), no food/water tomorrow (crit), tax due and short (crit ≤1 day, warn ≤5), food/water ≤3 days (warn), coin runway ≤4 days (warn), staff unpaid (warn, with leave countdown), fighter near death while wounded (crit), wounded men (info), worn weapons < 50% (info), unhappy fighter Del ≤ 4 (warn), khan window open/closing (warn), games tomorrow (info), level-up/perk pending (info), building finished (info), idle fighters (info).
