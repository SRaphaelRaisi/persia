'use strict';
/* ============================================================
   THE TICKING DAY
   ============================================================ */
function gameTick(dtMs){
  if(RT.mode!=='ludus' || !S || S.ending) return;
  if(RT.modal || S.speed===0 || RT.mustAnswer) return;   // RT.mustAnswer: set by the alerts module on summons days
  S.t += dtMs*S.speed;
  if(S.t>=B.DAY_MS){ S.t-=B.DAY_MS; endOfDay(); }
}
function endOfDay(){
  Ledger.sync('other');                      // anything that slipped past Econ belongs to the day that is closing
  S.day++;
  RT.dayFlash=1;
  const alive=S.roster.filter(f=>!f.dead);
  runHooks('dayStart', {alive});
  // ---- the dawn accounts (js/12-economy.js): booked to the day that just closed ----
  RT.econClosing=true;
  if(Econ.dawnUltimatum()){ RT.econClosing=false; return; }   // the only economic loss: an unanswered ultimatum
  const need=Econ.needs(alive);
  let starved=false;
  if(S.food>=need.food) S.food=Math.round((S.food-need.food)*100)/100; else { S.food=0; starved=true; }
  if(S.water>=need.water) S.water-=need.water; else { S.water=0; starved=true; }
  if(starved){ alive.forEach(f=>{ f.hp=Math.max(5,f.hp-8); f.stats.del=Math.max(1,f.stats.del-1); }); if(S.day%3===0) log('Empty jars, empty pans. The fighters weaken.'); }
  Econ.payWages();                           // darics never go below 0 for wages: unpaid staff lose loyalty instead
  Econ.closeDay();
  RT.econClosing=false;
  // training (on the spot) — an unpaid Morshed drums at half the tempo
  const ms=S.staff.morshed;
  const tmul=(ms.hired?(1+(ms.lvl-1)*.3)*(ms.unpaid?.5:1):0.6)*(S.blessings.includes('zal')?1.35:1)*(S.diff==='story'?1.2:1);
  alive.forEach(f=>{
    if(f.wound>0){ f.wound=Math.max(0,f.wound-1); if(f.wound===0) log(`${f.name} is healed and back on his feet.`); }
    else if(!starved){
      const g=B.trainPerDay*tmul;
      const gain=(k,m)=>{ const cap=f.caps[k]; if(f.stats[k]<cap){ const b=Math.floor(f.stats[k]); f.stats[k]=Math.min(cap, +(f.stats[k]+g*(m||1)).toFixed(2)); if(Math.floor(f.stats[k])>b) ludusGain(f, '+1 '+({zur:'Zur',tab:'Tab',charkh:'Charkh',fan:'Fan'}[k])); } };
      if(f.training==='zur') gain('zur');
      else if(f.training==='tab'){ gain('tab'); f.hp=Math.min(maxHp(f),f.hp+3); }
      else if(f.training==='charkh') gain('charkh');
      else if(f.training==='fan'){ gain('fan'); if(RC(.04*(f.traits.includes('glassbones')?1.8:1))) wound(f,8); }
      else if(f.training==='rest'){ f.hp=Math.min(maxHp(f),f.hp+B.healRest); }
    }
    f.hp=Math.min(maxHp(f), f.hp+B.healNatural);   // natural mending — the Hakim is still the real cure
    if(f.poached){ f.fledHouse=true; }
  });
  // the Hakim's rounds: one patient at a time — unless he is a master
  if(S.staff.hakim.hired){
    const hurt=alive.filter(f=>f.hp<maxHp(f)||f.wound>0).sort((a,b)=>(a.hp/maxHp(a))-(b.hp/maxHp(b)));
    const healAmt=(12+S.staff.hakim.lvl*6)*(S.blessings.includes('anahita')?2:1);
    const patients = S.staff.hakim.lvl>=3 ? hurt : hurt.slice(0, S.staff.hakim.lvl); // lvl3 = parallel healing
    patients.forEach(f=>{ f.hp=Math.min(maxHp(f),f.hp+healAmt); if(f.wound>0) f.wound=Math.max(0,f.wound-1); });
  }
  // Kaveh's bench: automatic weapon repair at level 2+
  if(S.staff.kaveh.hired && S.staff.kaveh.lvl>=2){ alive.forEach(f=>{ if(f.wcond<100){ f.wcond=100; } }); }
  S.roster=S.roster.filter(f=>{ if(f.fledHouse){ log(`${f.name} left for the Black Lion. The drum notes it, flatly.`); return false; } return true; });
  // desertion, market prices, the Satrap's favor, unanswered bills, the year's reckoning, the recruit floor
  Econ.dawnHouse(alive, starved);
  assignPosts();
  if(S.flags.ringdove && S.day%4===0) alive.forEach(f=>f.stats.del=Math.min(20,f.stats.del+1));
  if(S.roster.some(f=>f.traits.includes('poet')&&!f.dead) && S.day%5===0) alive.forEach(f=>f.stats.del=Math.min(20,f.stats.del+1));
  if(isRainy()){ S.water+=2; if(S.day%6===0) log('The seasonal rains fill the cistern (+water).');
    firstTip('rain','The rains have come — autumn and winter fill your cistern a little each day. The year is aging, though: reach 60 Farr, or clear four of the Haft Khan trials, before Nowruz to be invited to the grand tournament.'); }   // a boon of the wet seasons
  if(S.flags.cheapSteel){ S.flags.cheapSteelDays=(S.flags.cheapSteelDays||0)+1; if(S.flags.cheapSteelDays>10){ delete S.flags.cheapSteel; delete S.flags.cheapSteelDays; } }
  if(S.day-S.candDay>=B.candidatesRefresh) refreshCandidates();
  let taxToday=false;
  if(S.day>=S.taxDue && S.day<B.YEAR_DAYS-1){ taxDay(); taxToday=true; }
  if(S.nextGamesDay && S.day>=S.nextGamesDay){
    if(taxToday || !S.gamesInfo){   // never two summons on one dawn: the games wait a day for the clerk
      if(S.gamesInfo){ S.nextGamesDay=S.day+1; S.gamesInfo.day=S.nextGamesDay; } else S.nextGamesDay=0;
    } else Alerts.mustAnswer(`The games of ${S.gamesInfo.houseName}`, ()=>openGamesModal());
  }
  else if(!S.nextGamesDay && S.day<B.YEAR_DAYS-8) scheduleNextGames();
  if(S.day>=B.YEAR_DAYS && !S.ending && !RT.modal){ openFinale(); }
  else if(RC(0.18) && !RT.modal && S.day>2){ fireEvent(); }
  runHooks('dayEnd', {alive, starved});
  if(S.ending) return;
  // gentle survival nudges (each once until you recover). There is no instant loss for debt any more:
  // the soft-failure ladder (js/12-economy.js) ends only in an unanswered ultimatum.
  if(S.darics<18 && !S.flags.lowWarned){ S.flags.lowWarned=true;
    firstTip('lowcoin','Coin is low — but the Pit is free, and an honor bout never kills. Send a fit man down any day for a purse. The Ledger (Gate ▸ Ledger, or press L) shows where every daric goes.', {dom:'[data-a="gate"][data-v="pit"]'}); }
  if(S.darics>=30) S.flags.lowWarned=false;
  if((S.food<=0||S.water<=0) && !S.flags.starveWarned){ S.flags.starveWarned=true; AU.sfx('warn');
    Alerts.farman({tier:'warn', title:'Empty jars', body:'Your men hunger and thirst: every dawn like this costs them health and heart, and the heartsick may slip away. Buy bread and water at the Market (the Gate).', jump:()=>econJump('market')}); }
  if(S.food>alive.length && S.water>alive.length) S.flags.starveWarned=false;
  syncBars();
  save();
}
function taxDay(){
  S.taxDue+=B.taxEvery;
  Econ.openTaxBill();          // the bill, the modal, arrears & the ultimatum live in js/12-economy.js
}
function doEnding(key, note){ S.ending={key,note:note||''}; save(); showEnding(); }
