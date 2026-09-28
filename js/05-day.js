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
  S.day++;
  RT.dayFlash=1;
  const alive=S.roster.filter(f=>!f.dead);
  runHooks('dayStart', {alive});
  let foodNeed=Math.max(0, alive.length - (S.staff.ashpaz.hired?S.staff.ashpaz.lvl:0));
  const waterNeed=alive.length;
  let starved=false;
  if(S.food>=foodNeed) S.food-=foodNeed; else { S.food=0; starved=true; }
  if(S.water>=waterNeed) S.water-=waterNeed; else { S.water=0; starved=true; }
  if(starved){ alive.forEach(f=>{ f.hp=Math.max(5,f.hp-8); f.stats.del=Math.max(1,f.stats.del-1); }); if(S.day%3===0) log('Empty jars, empty pans. The fighters weaken.'); }
  let wages=0; for(const k in S.staff) if(S.staff[k].hired) wages+=B.wage[k]+(S.staff[k].lvl-1);
  if(S.darics>=wages){ S.darics-=wages; S.flags.unpaidDays=0; }
  else { // can't cover wages — staff work unpaid rather than dragging you into a death-spiral of debt
    S.darics=0; S.flags.unpaidDays=(S.flags.unpaidDays||0)+1;
    if(S.flags.unpaidDays===1){ AU.sfx('warn'); toast('No coin for wages — your people work unpaid for now. Win a free Pit fight to set it right.'); }
    if(S.flags.unpaidDays%5===0){ alive.forEach(f=>f.stats.del=Math.max(1,f.stats.del-1)); // morale slips the longer it drags
      const leavers=['ashpaz','kaveh','hakim'].filter(k=>S.staff[k].hired);
      if(S.flags.unpaidDays>=15 && leavers.length){ const q=leavers[leavers.length-1]; S.staff[q].hired=false; log(`Unpaid too long — ${({ashpaz:'the Ashpaz',kaveh:'Kaveh',hakim:'the Hakim'})[q]} left the house.`); }
    }
  }
  // training (on the spot)
  const tmul=(S.staff.morshed.hired?1+(S.staff.morshed.lvl-1)*.3:0.6)*(S.blessings.includes('zal')?1.35:1)*(S.diff==='story'?1.2:1);
  alive.forEach(f=>{
    if(f.wound>0){ f.wound=Math.max(0,f.wound-1); if(f.wound===0) log(`${f.name} is healed and back on his feet.`); }
    else if(!starved){
      const g=B.trainPerDay*tmul;
      const gain=(k,m)=>{ const cap=f.caps[k]; if(f.stats[k]<cap){ const b=Math.floor(f.stats[k]); f.stats[k]=Math.min(cap, +(f.stats[k]+g*(m||1)).toFixed(2)); if(Math.floor(f.stats[k])>b) ludusGain(f, '+1 '+({zur:'Zur',tab:'Tab',charkh:'Charkh',fan:'Fan'}[k])); } };
      if(f.training==='zur') gain('zur');
      else if(f.training==='tab'){ gain('tab'); f.hp=Math.min(maxHp(f),f.hp+3); }
      else if(f.training==='charkh') gain('charkh');
      else if(f.training==='fan'){ gain('fan'); if(RC(.04*(f.traits.includes('glassbones')?1.8:1))) wound(f,8); }
      else if(f.training==='rest'){ f.hp=Math.min(maxHp(f),f.hp+8); }
    }
    f.hp=Math.min(maxHp(f), f.hp+2);   // thin natural mending — the Hakim is the real cure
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
  assignPosts();
  if(S.flags.ringdove && S.day%4===0) alive.forEach(f=>f.stats.del=Math.min(20,f.stats.del+1));
  if(S.roster.some(f=>f.traits.includes('poet')&&!f.dead) && S.day%5===0) alive.forEach(f=>f.stats.del=Math.min(20,f.stats.del+1));
  if(isRainy()){ S.water+=2; if(S.day%6===0) log('The seasonal rains fill the cistern (+water).');
    firstTip('rain','The rains have come — autumn and winter fill your cistern a little each day. The year is aging, though: reach 60 Farr before Nowruz to enter the grand tournament.'); }   // a boon of the wet seasons
  if(S.flags.cheapSteel){ S.flags.cheapSteelDays=(S.flags.cheapSteelDays||0)+1; if(S.flags.cheapSteelDays>10){ delete S.flags.cheapSteel; delete S.flags.cheapSteelDays; } }
  if(S.day-S.candDay>=B.candidatesRefresh) refreshCandidates();
  if(S.day>=S.taxDue && S.day<B.YEAR_DAYS-1){ taxDay(); }
  if(S.nextGamesDay && S.day>=S.nextGamesDay){ openGamesModal(); }
  else if(!S.nextGamesDay && S.day<B.YEAR_DAYS-8) scheduleNextGames();
  if(S.day>=B.YEAR_DAYS && !S.ending && !RT.modal){ openFinale(); }
  else if(RC(0.18) && !RT.modal && S.day>2){ fireEvent(); }
  runHooks('dayEnd', {alive, starved});
  if(S.ending) return;
  // subtle survival nudges (each fires once until you recover)
  if(S.darics>=0 && S.darics<18 && !S.flags.lowWarned){ S.flags.lowWarned=true; AU.sfx('warn'); toast('Darics running low — win a Pit fight (Gate, any day) or the Games to earn coin.');
    firstTip('lowcoin','Coin is low — but the Pit is free. Send a fit man down here any day for a purse (and you can wager on him too). Just don\'t let darics sit below zero for 3 days.', {dom:'[data-a="gate"][data-v="pit"]'}); }
  if(S.darics>=30) S.flags.lowWarned=false;
  if((S.food<=0||S.water<=0) && !S.flags.starveWarned){ S.flags.starveWarned=true; AU.sfx('warn'); toast('Your men hunger and thirst — buy food & water at the Market (the Gate).'); }
  if(S.food>alive.length && S.water>alive.length) S.flags.starveWarned=false;
  if(S.darics<0){ S.flags.brokeDays=(S.flags.brokeDays||0)+1;
    if(S.flags.brokeDays===1){ AU.sfx('warn'); toast('The purse is in debt. Three days like this and the deed is forfeit — fight for coin now!'); }
    if(S.flags.brokeDays>=3) return doEnding('fallen','Creditors took the deed for debts no purse could answer.');
  } else S.flags.brokeDays=0;
  if(!S.roster.some(f=>!f.dead) && S.darics<40) return doEnding('fallen','No fighters, no coin, no road back.');
  syncBars();
  save();
}
function taxDay(){
  S.taxDue+=B.taxEvery;
  const tax=Math.round(B.taxBase*(S.diff==='legend'?1.25:S.diff==='story'?.8:1));
  openModal(`<h2>The Satrap's tax</h2>
  <div class="story">The clerk arrives with the ledger before the dew dries. Due today: <b>${tax} darics</b>.${S.defaults?'<br><b style="color:#9E1F1F">You have defaulted once. A second default forfeits the deed.</b>':''}</div>
  <div class="choices">
    ${S.darics>=tax?`<button class="pixbtn gold" data-a="paytax" data-v="${tax}">Pay the clerk (${tax}d)</button>`:
    `<button class="pixbtn" disabled>Pay the clerk (${tax}d) — you have ${Math.max(0,Math.floor(S.darics))}</button>
     <button class="pixbtn red" data-a="defaulttax">Default. Let him write what he writes</button>`}
  </div>`);
}
function doEnding(key, note){ S.ending={key,note:note||''}; save(); showEnding(); }
