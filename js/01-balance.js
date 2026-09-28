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
  tierNames: ['none','leather','bronze','iron','gilded']
};
