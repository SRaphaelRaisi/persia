# PERSIA test tools (not deployed)

Headless harness: jsdom loads `index.html` over a fake origin (`http://persia.test`) with a stub canvas
(or real pixels via @napi-rs/canvas), no audio, and a manually pumped animation loop.

Setup once: `cd tools/harness && npm install`

| Command (from the repo root) | What it does |
|---|---|
| `node tools/harness/smoke.js . 3` | 3 headless years with a simple policy; must end `SMOKE: PASS` (any console error fails) |
| `node tools/harness/balance.js . 8 pahlevan` | simple autopilot, economy survival numbers |
| `node tools/harness/balance2.js . 3 pahlevan --verbose [--snapdir=DIR --tag=x]` | full-system autopilot (buildings, teachings, perks, khans, exhibitions); `--snapdir` saves the game state when each khan window opens |
| `node tools/tests/khanlab2.js . DIR 10 [khanKey] [--rested]` | fights each khan N times from those saved states (as-is / rested); `KHAN_TUNE='{"lion":{"hp":0.7,"dmg":0.8}}'` overrides B.bosses.tune |
| `node tools/tests/boutlen.js .` | median fight-clock length of 1v1 bouts by tier |
| `node tools/tests/bosses-features.js .` | boss mechanics checks (tells ≥ 600 ms, counters, every boss fights through) |
| `node tools/harness/snapshot.js . OUTDIR` | real-pixel PNGs of title, hall, doll, portrait and arena |
