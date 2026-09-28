'use strict';
/* ============================================================
   BALANCE
   ============================================================ */
const B = {
  DAY_MS: 24000,
  YEAR_DAYS: 96,
  startDarics: 240, startFood: 30, startWater: 30,
  foodPrice: 2, waterPrice: 1,
  rosterCap: 8,
  wage: { morshed: 2, hakim: 2, kaveh: 2, ashpaz: 1 },
  hireCost: { morshed: 0, hakim: 60, kaveh: 70, ashpaz: 45 },
  upCost: { 2: 90, 3: 180 },
  trainPerDay: 0.24,
  healNatural: 4,                  // HP/day every living man mends on his own (was 2)
  healRest: 12,                    // extra HP/day on the Rest post (was 8)
  taxEvery: 24, taxBase: 80,       // tax modifiers, arrears, loans, markets & purses: B.econ in js/12-economy.js
  gamesGapMin: 5, gamesGapMax: 7,
  pitFee: 0,
  candidatesRefresh: 3,
  finaleFameNeed: 60,
  gearCost: [7,14,26,45],          // cost to reach tier 1..4 (per right-click)
  treatCost: 6, repairCost: 5,
  blessPrice: 65,
  // classes: the three schools of the pit
  classes: {
    pahlevan:  { n:'Pahlevan',  d:'Shamshir & separ — the classic school. Steady blade, strong guard.', wdmg:8,  cd:640, reach:14, shield:true },
    dotigh:    { n:'Do-Tigh',   d:'Two blades, no shield. Fast, twice the steel, thin defense.',        wdmg:5,  cd:430, reach:12, shield:false },
    kamandgir: { n:'Kamandgir', d:'Kamand lasso & neyzeh spear. Ropes the foe helpless, strikes at reach.', wdmg:7, cd:720, reach:19, shield:false }
  },
  pieceNames: { helmet:'Kolah-khud (helm)', shoulderR:'Right shanetab', shoulderL:'Left shanetab', chest:'Jowshan (chest)', shinR:'Right saq-band', shinL:'Left saq-band', weapon:'Weapon', shield:'Separ (shield)' },
  // what each piece does (for tooltips): armour points are subtracted from every blow that lands
  pieceHelp: { helmet:'Armour +0.75 per tier, and crits land softer (−8% crit damage per tier).', chest:'Armour +1.2 per tier — the heaviest piece.',
    shoulderR:'Armour +0.3 per tier.', shoulderL:'Armour +0.3 per tier.', shinR:'Armour +0.28 per tier.', shinL:'Armour +0.28 per tier.',
    weapon:'+2 damage per tier.', shield:'+0.4 armour per tier while carried.' },
  tierNames: ['none','leather','bronze','iron','gilded'],

  /* ---- the fight core (js/09-arena.js) ---- */
  // DUEL PACE — the one knob is duelSec. At the bell the core reckons how long the bout would run on the raw
  // blow maths (the walk in, then health ÷ the blows that land per second after armour, guard and dodge) and
  // slows it so an even bout runs about duelSec of fight clock: pace = (duelSec − walk) ÷ that reckoning, never
  // below 1× nor above duelPaceMax×. Part of the slowdown is longer recoveries between blows (duelCdShare), the
  // rest a smaller bite from each landed blow. Khan trials, bosses and their adds are never paced.
  duelSec: 34,                    // measured: median 1v1 bout 28–30 s at every tier, pit bouts 28–35 s (was 15–20 s)
  duelPaceMax: 2.6,               // a lopsided bout is slowed at most this much (the stronger man still wins it quickly)
  duelCdShare: 0.35,              // share of the pace taken as longer cooldowns (the rest as smaller bites)
  duelLongMs: 45000, duelEaseMs: 20000,   // a long bout wears both men down: past 45 s the pace eases back to 1× over 20 s
  duelPace: 2.0,                  // fixed pace used only if duelSec is set to 0
  fightSpeeds: [1, 2, 4],         // arena speed buttons / keys 1-2-3
  resolveStep: 33, resolveMaxSteps: 30000,   // "Resolve": fixed fight-clock steps, capped
  armorW: { chest:1.2, helmet:0.75, shoulder:0.3, shin:0.28, max:10 },     // armour points per tier of each piece (helm ≈ 0.6 of chest)
  helmCritCut: 0.08,              // each helm tier takes 8% off the crit multiplier (1.8 → 1.48 gilded)
  kneelPerSec: 0.2,               // chance per second a badly hurt man kneels to yield (was 0.0035 per frame)
  // rival fighters by tier: stat ceiling 16 + tier/2 (hard 24) and a level for every rival; men of the rival
  // HOUSES (Games, Nowruz) also climb lateK stat points per tier past lateFrom, carry charms per level above
  // edgeFrom (+2% health, +2% damage, +2.5% chance to turn a landing blow — what perks give our men) and past
  // tier kitFrom come armed a gear tier better. Pit strangers and sparring partners keep the plain curve the
  // pit broker matches against. Measured: an L8 star (stats ~20, gilded blade, iron kit) wins late Games
  // (tier 6–7) about 50–75% depending on his perks (was 93–100%).
  opp: { capBase:16, capPerTier:0.5, capHard:24, lateFrom:4, lateK:2.0, lvlBase:1, lvlPerTier:1.25,
         edgeFrom:4, edgeHP:0.02, edgeDmg:0.02, edgeGuard:0.025, kitFrom:5 },
  traits: { proudCrowd:60, proudDmg:0.15, proudIdle:3, hotWindow:10000, hotDmg:0.18, hotSta:1.4,
            oldwoundChance:0.35, oldwoundMul:0.85, greedyShare:0.10, glassWound:1.3, ironjawMul:0.5 }
};
