# PERSIA: House of Strength

A real-time gladiator-school management game, re-imagined in mythic Persia. Run a **zurkhaneh** ("house of strength") in old Ray: recruit **pahlevans**, train them at their posts, forge and upgrade their armor piece by piece, and send them into the arena. Win your way to the Nowruz Grand Tournament and crown a **Jahan-Pahlevan** — Champion of the World.

Inspired by the structure of *Domina*, built entirely in Persian / Shahnameh terms.

## Play

It's a single self-contained `index.html` — no build step, no backend, no dependencies. Just open it in a browser, or visit the deployed site.

- **Time ticks** in real time: one day ≈ 15 seconds (pause / 1× / 3×).
- **Drag** fighters between training posts; **click** one to open his sheet.
- **Right-click** a piece of his gear on the paper-doll to upgrade it (helm, shoulders, chest, shins, weapon, shield) — gilded tier needs the smith, Ahangar Kaveh.
- Three fighting schools: **Pahlevan** (sword & shield), **Do-Tigh** (dual blades), **Kamandgir** (lasso & spear).
- Hire staff — Morshed (training), Hakim (healing), Kaveh (smithing), Ashpaz (food) — each with automation upgrades.
- Fights are automated spectacle: disarms, crowd-thrown weapons, blood, mercy pleas.

Progress autosaves to your browser's local storage.

## Tech

Vanilla HTML/CSS/JS, canvas pixel art, Web Audio synthesis. Hosted as a static site on Vercel.
