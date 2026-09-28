'use strict';
/* ============================================================
   12-economy — owned by the economy workstream. See docs/ARCHITECTURE.md and docs/SYSTEMS.md "Economy".
   The Daftar (ledger), market prices, purses, exhibitions, the soft-failure ladder (staff loyalty,
   desertion, arrears → ultimatum, the Sarraf's loans, the recruit floor), house rank and the Satrap's favor.
   Every daric that enters or leaves the house goes through Econ.earn / Econ.spend; anything that slips
   past them is caught by Ledger.sync and booked (as 'other' unless the caller names a category).
   Fills the Ledger and Econ namespaces declared in js/00-util.js — never redeclare them.
   ============================================================ */
Object.assign(B, { econ: {
  ledgerDays: 30, recentEntries: 40, sparkDays: 20,
  // market: prices drift ±band around the base, mean-reverting toward a seasonal mean
  drift: 0.65, noise: 0.07, band: 0.15,
  season: { food:[0.03,-0.03,-0.08,0.08], water:[0,0.08,-0.05,-0.08] },   // spring, summer, autumn, winter
  sellRate: 0.5,
  // the pit: honor bouts by default (nobody dies), blood matches only when chosen
  pitPurse: [20,60], bloodMul: 1.8, bloodFarrWin: 1, bloodFarrLoss: 1, pitWound: 0.35, consolation: 0.12,
  pitSpread: [1.1, 1.4], pitMurderer: 0.12,   // opponent tier = your man's + (uniform −1.1..+0.3), 12%: +1 more
  honorHpFloor: 0.3,                           // after an honor bout a man comes to with at least 30% health
  pitMatchJitter: 0.1,                         // the stranger's health% and blade = yours ± 10%
  // exhibitions: sparring before the quarter, both men bow out at 30% health, no wounds
  exhCoin: [10,25], exhPartnerShare: 0.6, exhFarr: 0, exhYield: 0.3, exhXP: [20,10],
  // the games: purse and the gentle hidden "heat"
  gamesBase: 30, gamesPerTier: 22, storyPurse: 1.25, favorPurse: 1.15, favorTier: -0.5,
  ramp: [5,30,0.7,1.0],               // opponent strength ramps from 70% to 100% between these days
  adaptDeath: -0.5, adaptDeathDays: 12, adaptLoss: -0.3, adaptLossFloor: -1.2, adaptWin: 0.15, adaptWinCap: 0.6,
  khanFirstDays: [8,19,31,43,55,67,79],   // never schedule games on these (fallback if the campaign exposes none)
  // house rank by Farr
  ranks: [ {farr:0,   name:'Unknown',                 mult:1.00},
           {farr:15,  name:'Spoken of in the Bazaar',  mult:1.10},
           {farr:35,  name:'Respected',               mult:1.20},
           {farr:60,  name:'Renowned',                mult:1.30},
           {farr:100, name:'Legendary',               mult:1.40} ],
  heroChance: [0.10,0.20,0.30,0.40,0.40], rankRecruitBase: 0.3,
  // tax, arrears, ultimatum, the Sarraf
  taxRankStep: 0.10, arrearsRate: 1.10, deferFavor: -25, payFavor: 5, ultimatumDays: 3, ultimatumFavor: -10,
  favorLow: -30, favorHigh: 20, favorTaxPenalty: 1.2, favorDriftEvery: 4,
  loans: [ {amt:100, owe:120}, {amt:200, owe:240} ],
  gifts: [ {amt:50, favor:5}, {amt:100, favor:12}, {amt:200, favor:28} ],
  yearEndFarr: -5, yearEndFavor: -20,
  // people
  loyaltyMax: 5, desertDel: 3, desertChance: 0.10, desertChanceLoyal: 0.05, volunteerBase: 4,
}});

const ECON_CATS = {
  pit:'Pit purses', games:'Games purses', exhibition:'Exhibitions', wagers:'Wagers', khan:'Haft Khan', events:'Events',
  vows:'Nazr vows', sales:'Sales', loans:'The Sarraf', wages:'Wages', food:'Bread', water:'Water', gear:'Gear & repairs',
  recruits:'Recruits', staff:'Staff hires', buildings:'Buildings', blessings:'Tilism', tax:"Satrap's tax", gifts:'Gifts to the Satrap',
  interest:'Interest', healing:'Healing', other:'Sundries'
};
const ECON_STAFF = { morshed:'The Morshed', hakim:'Hakim Borzuyeh', kaveh:'Ahangar Kaveh', ashpaz:'Ashpaz Golbahar' };
const ECON_VOL_STORIES = [
  'Walked in from the barley fields with his sandals in his hand. He asks for bread and a mat, nothing more.',
  'A porter from the caravan yard who heard the drum through the wall and could not stop listening.',
  'Swears his grandfather swung meels in this very gowd. Nobody alive can say otherwise.',
  'Broad as a door, shy as a deer. He will fight for his supper and be grateful for the salt.'
];

/* ---- state ---- */
function econDefaults(){
  return { v:1, market:{ food:{dev:0,prev:0}, water:{dev:0,prev:0} }, pitMode:'honor', exhDay:0,
    arrears:0, taxBill:null, ultimatum:null, loan:null, streak:0, deaths:[], rankMax:0, favorTick:0, yearEnd:false };
}
function econState(){
  if(!S) return null;
  if(!S.econ) S.econ=econDefaults();
  const E=S.econ;
  if(!E.market||!E.market.food||!E.market.water) E.market=econDefaults().market;
  if(!Array.isArray(E.deaths)) E.deaths=[];
  return E;
}
function ledgerState(){
  if(!S) return null;
  if(!S.ledger || !Array.isArray(S.ledger.days)) S.ledger={ bal:+S.darics||0, days:[], recent:[] };
  if(!Array.isArray(S.ledger.recent)) S.ledger.recent=[];
  return S.ledger;
}
function econDayRec(L, d){
  for(let i=L.days.length-1;i>=0;i--){ const r=L.days[i]; if(r.d===d) return r; if(r.d<d) break; }
  const rec={d, inc:{}, exp:{}};
  L.days.push(rec); L.days.sort((a,b)=>a.d-b.d);
  const cut=(S?S.day:d)-B.econ.ledgerDays;
  while(L.days.length && L.days[0].d<cut) L.days.shift();
  return rec;
}
const econR1=v=>Math.round(v*10)/10, econR2=v=>Math.round(v*100)/100;
function econFmt(v, unit){ const r=Math.round(v); return (r>0?'+':r<0?'−':'±')+Math.abs(r)+(unit||''); }
function econCatName(c){ return ECON_CATS[c]||String(c); }
function econLoyal(k){ const st=S.staff[k]; return st&&st.loyal!=null ? st.loyal : B.econ.loyaltyMax; }
function econWage(k){ const st=S.staff[k]; return (B.wage[k]||0)+((st&&st.lvl||1)-1); }
function econWagesDue(){ let w=0; for(const k in S.staff){ if(S.staff[k]&&S.staff[k].hired) w+=econWage(k); } return w; }
function econBuildTier(key){   // progression's S.build[key] may be a number or {lvl|tier}
  const v=S&&S.build?S.build[key]:0;
  if(typeof v==='number') return v;
  if(v&&typeof v.lvl==='number') return v.lvl;
  if(v&&typeof v.tier==='number') return v.tier;
  return 0;
}
function econNeeds(alive){
  alive=alive||S.roster.filter(f=>!f.dead);
  const ash=S.staff.ashpaz&&S.staff.ashpaz.hired ? S.staff.ashpaz.lvl : 0;
  const mat=econBuildTier('matbakh');                   // Matbakh: food use −15% per tier
  return { food: econR2(Math.max(0, alive.length-ash)*Math.max(0, 1-0.15*mat)), water: alive.length };
}
function econWaterInflow(){
  const rain=typeof isRainy==='function' && isRainy();
  return (rain?2:0) + econBuildTier('abanbar')*2*(rain?2:1);
}
function econFitCount(){ return S.roster.filter(f=>fit(f)).length; }
function econAlive(){ return S.roster.filter(f=>!f.dead); }
function econKhanDays(){
  try{
    if(Campaign && Array.isArray(Campaign.khanFirstDays)) return Campaign.khanFirstDays;
    const w=B.campaign&&(B.campaign.windows||B.campaign.khanWindows);
    if(Array.isArray(w)&&w.length){ const out=w.map(x=>Array.isArray(x)?x[0]:x&&(x.start||x.from||x.open)).filter(n=>typeof n==='number'); if(out.length) return out; }
  }catch(e){}
  return B.econ.khanFirstDays;
}
function econJump(where){
  if(!S||RT.mode!=='ludus') return;
  if(RT.modal) return;
  if(where==='market'||where==='pit'||where==='ledger'||where==='serai') return openGatePanel(where);
  if(ECON_STAFF[where]) return openStaffPanel(where);
  openGatePanel('ledger');
}

/* ============================================================
   LEDGER — the Daftar's books
   ============================================================ */
Object.assign(Ledger, {
  cats: ECON_CATS,
  // record a change to darics (the caller has moved S.darics, or uses Econ.earn/spend which do both)
  add(cat, amt, note){
    const L=ledgerState(); if(!L) return;
    amt=+amt; if(!isFinite(amt) || Math.abs(amt)<0.005) return;
    cat=cat||'other';
    const d=Math.max(1, S.day-(RT.econClosing?1:0));   // dawn charges belong to the day that just closed
    const rec=econDayRec(L, d);
    const side=amt>0?rec.inc:rec.exp;
    side[cat]=econR2((side[cat]||0)+Math.abs(amt));
    L.bal=econR2((+L.bal||0)+amt);
    L.recent.push({d, c:cat, a:econR2(amt), n:String(note||'').slice(0,64)});
    if(L.recent.length>B.econ.recentEntries) L.recent.splice(0, L.recent.length-B.econ.recentEntries);
  },
  // book any difference between S.darics and the books (money moved by code that bypassed Econ)
  sync(cat, note){
    const L=ledgerState(); if(!L) return 0;
    if(!isFinite(S.darics)){ console.error('economy: darics became '+S.darics+' — restored from the ledger'); S.darics=Math.round(L.bal)||0; }
    const diff=S.darics-L.bal;
    if(Math.abs(diff)>=0.5) Ledger.add(cat||'other', diff, note||'unrecorded');
    L.bal=S.darics;
    return diff;
  },
  // totals over the last `days` COMPLETED days (dawn charges are booked to the day they close)
  summary(days){
    days=Math.max(1, Math.round(days||7));
    const out={income:{}, expense:{}, totalIn:0, totalOut:0, net:0, perDay:0, days:1};
    if(!S||!S.ledger||!Array.isArray(S.ledger.days)) return out;
    const to=S.day-1, from=S.day-days;
    for(const r of S.ledger.days){
      if(r.d<from||r.d>to) continue;
      for(const k in r.inc){ out.income[k]=econR2((out.income[k]||0)+r.inc[k]); out.totalIn+=r.inc[k]; }
      for(const k in r.exp){ out.expense[k]=econR2((out.expense[k]||0)+r.exp[k]); out.totalOut+=r.exp[k]; }
    }
    out.totalIn=Math.round(out.totalIn); out.totalOut=Math.round(out.totalOut);
    out.days=Math.max(1, Math.min(days, S.day-1));
    out.net=out.totalIn-out.totalOut;
    out.perDay=econR1(out.net/out.days);
    return out;
  },
  today(){
    const out={income:{}, expense:{}, totalIn:0, totalOut:0};
    const r=S&&S.ledger&&S.ledger.days.find(x=>x.d===S.day); if(!r) return out;
    for(const k in r.inc){ out.income[k]=r.inc[k]; out.totalIn+=r.inc[k]; }
    for(const k in r.exp){ out.expense[k]=r.exp[k]; out.totalOut+=r.exp[k]; }
    out.totalIn=Math.round(out.totalIn); out.totalOut=Math.round(out.totalOut);
    return out;
  },
  // days of coin / bread / water left at the current burn
  runway(){
    if(!S) return {coin:99, food:99, water:99};
    const burn=Econ.dailyBurn(), n=econNeeds();
    const wNet=n.water-econWaterInflow();
    return {
      coin: burn>0 ? clamp(Math.floor(Math.max(0,S.darics)/burn),0,99) : 99,
      food: n.food>0 ? clamp(Math.floor(S.food/n.food),0,99) : 99,
      water: wNet>0 ? clamp(Math.floor(S.water/wNet),0,99) : 99,
    };
  },
  // closing balances, oldest first: [{d, bal}] for the last n days, plus today's running balance
  history(n){
    n=n||B.econ.sparkDays; if(!S||!S.ledger) return [];
    const out=S.ledger.days.filter(r=>r.close!=null && r.d>=S.day-n && r.d<S.day).map(r=>({d:r.d, bal:r.close}));
    out.push({d:S.day, bal:Math.round(S.darics), today:true});
    return out.slice(-n);
  },
  recent(n){ return S&&S.ledger ? S.ledger.recent.slice(-(n||10)).reverse() : []; },
});

/* ============================================================
   ECON — money in, money out, and everything that hangs on it
   ============================================================ */
Object.assign(Econ, {
  daftarSections: [],     // other modules may push (() => html) to add a section to the Daftar
  earn(cat, amt, note){
    if(!S) return 0; amt=Math.round(+amt||0); if(!amt) return 0;
    ledgerState(); S.darics+=amt; Ledger.add(cat, amt, note); return amt;
  },
  spend(cat, amt, note){
    if(!S) return 0; amt=Math.round(+amt||0); if(!amt) return 0;
    ledgerState(); S.darics-=amt; Ledger.add(cat, -amt, note); return amt;
  },
  canAfford(amt){ return !!S && S.darics>=Math.round(+amt||0); },
  trySpend(cat, amt, note){
    if(!S) return false; amt=Math.round(+amt||0); if(amt<0) return false;
    if(amt===0) return true;          // nothing to pay (the free volunteer): never refused, even from a purse in the red
    if(S.darics<amt){ AU.sfx('warn'); toast(`Not enough darics (${amt} needed).`); return false; }
    Econ.spend(cat, amt, note); return true;
  },
  needs(alive){ return econNeeds(alive); },
  wagesDue(){ return S?econWagesDue():0; },
  burn(){
    if(!S) return {wages:0, food:0, water:0, total:0};
    const n=econNeeds(), wages=econWagesDue();
    const food=n.food*Econ.price('food'), water=Math.max(0, n.water-econWaterInflow())*Econ.price('water');
    return { wages, food:econR1(food), water:econR1(water), total:econR1(wages+food+water) };
  },
  dailyBurn(){ return Econ.burn().total; },
  // day-by-day projection with no new income: [{day, darics, food, water, notes:[]}]
  forecast(days){
    if(!S) return [];
    days=Math.max(1, Math.min(30, days||7));
    const E=econState(), n=econNeeds(), wages=econWagesDue(), inflow=econWaterInflow();
    let d=S.darics, food=S.food, water=S.water; const out=[];
    for(let i=1;i<=days;i++){
      const day=S.day+i, notes=[];
      food-=n.food; water-=n.water-inflow;
      if(food<0){ notes.push('bread runs out'); food=0; }
      if(water<0){ notes.push('water runs out'); water=0; }
      d-=Math.min(Math.max(0,d), wages);
      if(E.ultimatum && day===E.ultimatum.due+1) notes.push(`deed forfeit unless ${E.ultimatum.owed}d paid`);
      if(day===S.taxDue && day<B.YEAR_DAYS-1){ const t=Econ.taxProjection(); notes.push(`tax ${t.bill}d`); d-=t.bill; }
      if(S.nextGamesDay===day) notes.push('games');
      out.push({day, darics:Math.round(d), food:Math.floor(food), water:Math.floor(water), notes});
    }
    return out;
  },
  /* ---- market ---- */
  price(res){
    const base=res==='water'?B.waterPrice:B.foodPrice;
    const E=econState(); const dev=E?E.market[res].dev:0;
    return econR2(base*(1+dev));
  },
  cost(res, n){ return n>0 ? Math.max(1, Math.round(Econ.price(res)*n)) : 0; },
  trend(res){
    const m=econState().market[res], up=m.dev-m.prev;
    if(up>0.005) return {sym:'▲', cls:'pr-up', tip:'dearer than yesterday'};
    if(up<-0.005) return {sym:'▼', cls:'pr-down', tip:'cheaper than yesterday'};
    return {sym:'▬', cls:'pr-flat', tip:'steady'};
  },
  buy(res, n){
    n=Math.max(0, Math.round(+n||0)); if(!n||!S) return false;
    const cost=Econ.cost(res, n);
    if(!Econ.trySpend(res, cost, `${n} ${res==='food'?'bread':'water'}`)) return false;
    S[res]+=n; AU.sfx('coin');
    return true;
  },
  sell(res, n){
    n=Math.max(0, Math.round(+n||0)); if(!n||!S||S[res]<n) return false;
    const gain=Math.max(1, Math.round(Econ.price(res)*n*B.econ.sellRate));
    S[res]-=n; Econ.earn('sales', gain, `sold ${n} ${res==='food'?'bread':'water'}`); AU.sfx('coin');
    return true;
  },
  stockWeek(){
    const n=econNeeds(), inflow=econWaterInflow();
    const food=Math.max(0, Math.ceil(n.food*7-S.food)), water=Math.max(0, Math.ceil((n.water-inflow)*7-S.water));
    return { food, water, cost: Econ.cost('food', food)+Econ.cost('water', water) };
  },
  /* ---- house rank ---- */
  houseRank(farr){
    const F=farr!=null?farr:(S?S.farr:0), rs=B.econ.ranks; let i=0;
    for(let k=0;k<rs.length;k++) if(F>=rs[k].farr) i=k;
    return { idx:i, name:rs[i].name, purseMult:rs[i].mult, next:rs[i+1]||null };
  },
  /* ---- the pit, the games, the exhibition ---- */
  pitMode(){ const E=econState(); return E&&E.pitMode==='blood' ? 'blood' : 'honor'; },
  // the hooded stranger is drawn from men of roughly your fighter's weight — sometimes a farm boy,
  // sometimes a murderer — but never beyond what the pits hold at this time of year
  pitTier(f){
    const avg=(f.stats.zur+f.stats.tab+f.stats.charkh+f.stats.fan)/4;
    const own=(avg-3.5)/1.6;
    const cap=0.6+S.day/18+1.2;
    return clamp(own + R()*B.econ.pitSpread[1]-B.econ.pitSpread[0] + (RC(B.econ.pitMurderer)?1:0), 0.3, cap);
  },
  // pit men fight in whatever they own: kit close to your man's, a piece better or worse here and there
  pitGear(o, f){
    for(const p of PIECES){ o.gear[p]=clamp((f.gear[p]||0)+(RC(.35)?RI(-1,1):0), 0, 4); }
    if(!B.classes[o.cls].shield) o.gear.shield=0;
    return o;
  },
  // the pit broker keeps the wagers honest by pairing like with like: the stranger comes in about as
  // bruised as your man, his blade about as worn
  pitMatch(f){
    const j=B.econ.pitMatchJitter;
    return { pct: clamp(f.hp/maxHp(f)+(R()*2-1)*j, 0.35, 1), wcond: clamp((f.wcond==null?100:f.wcond)+(R()*2-1)*j*100, 15, 100) };
  },
  // who is readiest to fight: health first, then strength (the pit & games lists put him first)
  readiness(f){ return (f.hp/maxHp(f))*100 + fpow(f)*0.5; },
  readyOrder(list){ return list.slice().sort((a,b)=>Econ.readiness(b)-Econ.readiness(a)); },
  pitPurse(blood){   // the pit pays the same to every house; rank multiplies the games purses only
    return Math.round(RI(B.econ.pitPurse[0], B.econ.pitPurse[1])*(blood?B.econ.bloodMul:1));
  },
  adapt(){
    const E=econState(); if(!E) return 0;
    const deaths=E.deaths.filter(d=>d>S.day-B.econ.adaptDeathDays).length;
    const st=E.streak||0;
    const streak= st<0 ? Math.max(B.econ.adaptLossFloor, -st*B.econ.adaptLoss) : Math.min(B.econ.adaptWinCap, st*B.econ.adaptWin);
    return clamp(streak + deaths*B.econ.adaptDeath, -2, B.econ.adaptWinCap);
  },
  gamesTier(day){
    day=day||S.day;
    const r=B.econ.ramp, start=clamp(r[2]+(r[3]-r[2])*(day-r[0])/(r[1]-r[0]), r[2], r[3]);
    const base=(1+day/16)*start + (S.diff==='legend'?1:0) - (S.diff==='story'?.7:0);
    const favor=S.favor&&S.favor.satrap>=B.econ.favorHigh ? B.econ.favorTier : 0;
    return { baseTier: clamp(base,1,7), tier: clamp(base+Econ.adapt()+favor,1,7) };
  },
  gamesPurse(baseTier){
    const rk=Econ.houseRank(), fav=S.favor&&S.favor.satrap>=B.econ.favorHigh;
    return Math.round((B.econ.gamesBase+baseTier*B.econ.gamesPerTier)*rk.purseMult*(S.diff==='story'?B.econ.storyPurse:1)*(fav?B.econ.favorPurse:1));
  },
  // never put the games on a tax day or a khan's first day — shift ±1 (then ±2)
  gamesDayClear(day){
    const khans=econKhanDays();
    const blocked=d=> d<=S.day || (d%B.taxEvery===0) || d===S.taxDue || khans.includes(d);
    for(const off of [0,1,-1,2,-2]){ if(!blocked(day+off)) return day+off; }
    return day+3;
  },
  // purses, wagers, Farr and the record for any fight — called from showFightResult (js/09-arena.js)
  settleFight(F, won, lines){
    const cfg=F.cfg, kind=cfg.kind, E=econState();
    for(const c of F.all) if(c.side==='L' && c.dead) E.deaths.push(S.day);
    E.deaths=E.deaths.filter(d=>d>S.day-30);
    // an honor bout stops at the knockout: the men come to bruised, not bled white
    // (the exhibition writes its far-side man's health first, then floors both of yours)
    if(kind==='exhibition') return econSettleExhibition(F, lines);
    econHpFloor(F);
    const known=kind==='pit'||kind==='games'||kind==='finale';
    const cat=cfg.ledgerCat || (kind==='pit'?'pit':known?'games':'khan');
    const purseMul=(1+F.crowd/150)*(S.blessings.includes('mithra')?1.2:1)*(S.flags.gearMended?1.1:1);
    delete S.flags.gearMended;
    const blood=cfg.type==='blood';
    let gold=0, farr=0;
    const base = known ? (cfg.purse||30) : (+cfg.purse||0);   // khans & bosses pay their own rewards (campaign)
    if(won){
      if(base>0){ gold=Math.round(base*purseMul); Econ.earn(cat, gold, kind==='pit'?'pit purse':(cfg.houseName||'purse')); }
      if(kind==='pit') farr = blood ? B.econ.bloodFarrWin : 0;
      else if(known) farr = Math.round(2+F.crowd/16);
      if(cfg.bet){ const w=cfg.bet*2; Econ.earn('wagers', w, 'wager paid'); gold+=w; lines.push(`Your wager pays: +${w} darics.`); }
      S.farr+=farr; S.stats.wins++;
      if(kind==='games') E.streak=Math.max(1, (E.streak||0)+1);
    } else {
      if(known && base>0){ gold=Math.round(base*B.econ.consolation); Econ.earn(cat, gold, 'consolation'); }
      if(kind==='pit') farr = blood ? -B.econ.bloodFarrLoss : 0;
      else if(known) farr = -2;
      S.farr=Math.max(0, S.farr+farr);
      S.stats.losses++;
      if(cfg.bet) lines.push(`Your wager is gone: −${cfg.bet} darics.`);
      if(kind==='games') E.streak=Math.min(-1, (E.streak||0)-1);
    }
    S.stats.fights++;
    const where=kind==='pit'?(blood?'Blood pit':'Pit bout'):kind==='games'?'Games vs '+(cfg.houseName||'the rival house'):kind==='finale'?'Grand Tournament':(cfg.houseName||'Trial');
    const farrTxt=farr>0?`Farr +${farr}`:farr<0?`Farr −${-farr}`:'';
    return {
      gold, farr: Math.max(0,farr),
      title: won?'VICTORY':'DEFEAT',
      story: won ? `The crowd roars your house's name. Purse: <b>${gold} darics</b>${farrTxt?' · '+farrTxt:''}.`
                 : `The sand forgives, eventually.${gold?` Consolation: ${gold} darics.`:''}${farrTxt?` ${farrTxt}.`:''}`,
      log: `${where}: ${won?'WON':'lost'}${gold?` — ${gold} darics`:''}${farrTxt?', '+farrTxt:''}. Crowd ${Math.round(F.crowd)}.`,
    };
  },
  /* ---- the Satrap's tax ---- */
  taxAmount(){
    const diff=S.diff==='legend'?1.25:S.diff==='story'?.8:1;
    const fav=S.favor&&S.favor.satrap<=B.econ.favorLow ? B.econ.favorTaxPenalty : 1;
    return Math.round(B.taxBase*diff*(1+B.econ.taxRankStep*Econ.houseRank().idx)*fav);
  },
  // the next bill as it stands today, and how the purse looks against it
  taxProjection(){
    const E=econState();
    if(E.taxBill){ const b=E.taxBill, bill=econBillTotal(b); return {day:S.day, daysLeft:0, tax:b.tax, arrears:b.arrears, loan:b.loanP+b.loanI, bill, pending:true,
      projected:Math.round(S.darics), shortPace:Math.max(0,bill-Math.round(S.darics)), shortWorst:Math.max(0,bill-Math.round(S.darics))}; }
    const last=S.taxDue>=B.YEAR_DAYS-1;
    const daysLeft=Math.max(0, S.taxDue-S.day), tax=last?0:Econ.taxAmount();
    const loan=E.loan&&!last ? E.loan.owe : 0;
    const bill=tax+(E.arrears||0)+loan;
    const pace=Ledger.summary(7).perDay;
    const projected=Math.round(S.darics+pace*daysLeft);
    const worst=Math.round(S.darics-econWagesDue()*daysLeft);
    return { day:S.taxDue, daysLeft, tax, arrears:E.arrears||0, loan, bill, last, pending:false, projected,
      shortPace:Math.max(0,bill-projected), shortWorst:Math.max(0,bill-worst) };
  },
  openTaxBill(){
    const E=econState();
    const loan=E.loan; E.loan=null;
    E.taxBill={ day:S.day, tax:Econ.taxAmount(), arrears:E.arrears||0, loanP:loan?loan.amt:0, loanI:loan?loan.owe-loan.amt:0 };
    E.arrears=0;
    Alerts.mustAnswer("The Satrap's clerk is at the gate", ()=>Econ.openTaxModal());
  },
  openTaxModal(){
    const E=econState(), b=E.taxBill; if(!b) return;
    const total=econBillTotal(b), have=Math.floor(Math.max(0,S.darics)), can=S.darics>=total;
    const lastTax=S.taxDue>=B.YEAR_DAYS-1;
    const owe=Math.round(total*B.econ.arrearsRate), oweRest=Math.round((total-b.arrears)*B.econ.arrearsRate);
    const when=lastTax?`at the year's reckoning (day ${B.YEAR_DAYS-1})`:`at the next tax (day ${S.taxDue})`;
    const parts=[`this season's tax <b>${b.tax}</b>`];
    if(b.arrears) parts.push(`last season's arrears <b>${b.arrears}</b>`);
    if(b.loanP) parts.push(`the Sarraf's loan <b>${b.loanP+b.loanI}</b> (he sold the note to the clerk)`);
    let choices='';
    if(can) choices+=`<button class="pixbtn gold" data-a="paytax" data-v="${total}">Pay the clerk (${total}d)</button>`;
    else choices+=`<button class="pixbtn" disabled>Pay the clerk (${total}d) — you have ${have}</button>`;
    const borrow=econBorrowButtons();
    if(!b.arrears){
      choices+=`<button class="pixbtn ${can?'':'red'}" data-a="defaulttax">Ask for time — owe ${owe}d ${when} (Satrap's favor ${B.econ.deferFavor})</button>`;
      if(!can) choices+=borrow;
    } else if(!can && S.darics>=b.arrears){
      choices+=`<button class="pixbtn red" data-a="econclearold">Clear last season's arrears (${b.arrears}d) and ask time for the rest — owe ${oweRest}d ${when}</button>`+borrow;
    } else if(!can){
      choices+=borrow+`<button class="pixbtn red" data-a="econultimatum">Tell him the truth — the house cannot pay (an ultimatum: ${B.econ.ultimatumDays} days)</button>`;
    }
    openModal(`<h2>The Satrap's tax</h2>
    <div class="story">The clerk arrives with the ledger before the dew dries. Owed today: <b>${total} darics</b> — ${parts.join(', ')}.
    ${b.arrears&&!can?`<br><b style="color:#9E1F1F">Last season's arrears are still unpaid. If they stay unpaid today, the Satrap gives three days — and then takes the deed.</b>`:''}</div>
    <div class="choices">${choices}</div>`);
  },
  payTax(auto){     // auto: settled at dawn without the modal (leave whatever modal is open alone)
    const E=econState(), b=E.taxBill; if(!b){ if(!auto) closeModal(); return; }
    const total=econBillTotal(b);
    if(S.darics<total){ if(!auto) toast(`Not enough darics (${total} needed).`); return; }
    Econ.spend('tax', b.tax+b.arrears, "the Satrap's tax");
    if(b.loanP) Econ.spend('loans', b.loanP, "the Sarraf's note");
    if(b.loanI) Econ.spend('interest', b.loanI, "the Sarraf's interest");
    S.favor.satrap=clamp(S.favor.satrap+B.econ.payFavor,-100,100);
    E.taxBill=null;
    AU.sfx('coin'); AU.sfx('tax'); log(`Tax paid: ${total} darics.`);
    if(!auto) closeModal();
    syncBars();
  },
  deferTax(){
    const E=econState(), b=E.taxBill; if(!b||b.arrears){ closeModal(); return; }
    const total=econBillTotal(b), owe=Math.round(total*B.econ.arrearsRate);
    E.arrears=owe; E.taxBill=null; S.defaults=(S.defaults||0)+1;
    S.favor.satrap=clamp(S.favor.satrap+B.econ.deferFavor,-100,100);
    AU.sfx('warn');
    log(`The clerk writes arrears of ${owe} darics against the house.`);
    Alerts.journal(`Tax deferred: ${owe} darics now owed as arrears.`, 'warn');
    closeModal();
    const last=S.taxDue>=B.YEAR_DAYS-1;
    openModal(`<h2>The clerk writes</h2><div class="story">He writes for a long time, in beautiful handwriting, and leaves without tea.
      <b>${owe} darics</b> are now owed ${last?`at the year's reckoning (day ${B.YEAR_DAYS-1})`:`at the next tax, day ${S.taxDue}`}. You may pay them early from the Daftar.
      ${last?'':'If they are still unpaid on that day, the Satrap will give three days and not one more.'}</div>
      <div class="choices"><button class="pixbtn" data-a="closemodal">So be it</button></div>`);
    syncBars();
  },
  clearOldArrears(){
    const E=econState(), b=E.taxBill; if(!b||!b.arrears||S.darics<b.arrears) return;
    Econ.spend('tax', b.arrears, "last season's arrears");
    b.arrears=0;
    Econ.deferTax();
  },
  declareUltimatum(auto){
    const E=econState(), b=E.taxBill; if(!b) return;
    const owed=econBillTotal(b);
    E.ultimatum={ day:S.day, due:S.day+B.econ.ultimatumDays, owed };
    E.taxBill=null; E.arrears=0;
    S.favor.satrap=clamp(S.favor.satrap+B.econ.ultimatumFavor,-100,100);
    AU.sfx('crit'); AU.sfx('zang');
    log(`ULTIMATUM: ${owed} darics by the end of day ${E.ultimatum.due}, or the deed goes to the Satrap.`);
    if(!auto) closeModal();
    Alerts.farman({tier:'crit', title:"The Satrap's ultimatum",
      body:`${owed} darics by the end of day ${E.ultimatum.due}, or the deed is his. The Pit is free, and the Sarraf lends. Whatever the strongbox holds at dawn goes to the clerk first.`,
      jump:()=>econJump('ledger')});
    syncBars();
  },
  payUltimatum(){
    const E=econState(), U=E.ultimatum; if(!U) return;
    const pay=Math.min(Math.floor(Math.max(0,S.darics)), U.owed); if(pay<=0) return;
    Econ.spend('tax', pay, 'toward the ultimatum');
    U.owed-=pay;
    if(U.owed<=0){ E.ultimatum=null; AU.sfx('good'); log('The ultimatum is answered in full. The seizure order is torn up at the gate.');
      Alerts.farman({tier:'info', title:'The deed is safe', body:'The clerk counts twice, bows once, and tears the seizure order in half.'}); }
    else AU.sfx('coin');
  },
  payArrears(){
    const E=econState(); if(!E.arrears) return;
    const pay=Math.min(Math.floor(Math.max(0,S.darics)), E.arrears); if(pay<=0) return;
    Econ.spend('tax', pay, 'arrears paid early'); E.arrears-=pay; AU.sfx('coin');
    if(!E.arrears) log('The arrears are paid. The clerk strikes the line through with a flourish.');
  },
  /* ---- the Sarraf ---- */
  loanOpen(){ const E=econState(); return !E.loan && S.taxDue<B.YEAR_DAYS-1; },
  borrow(i){
    const E=econState(), L=B.econ.loans[i]; if(!L||!Econ.loanOpen()) return false;
    E.loan={ amt:L.amt, owe:L.owe, day:S.day, due:S.taxDue };
    Econ.earn('loans', L.amt, 'the Sarraf lends');
    AU.sfx('coin');
    log(`Borrowed ${L.amt} darics from the Sarraf — ${L.owe} to repay by the tax on day ${S.taxDue}.`);
    return true;
  },
  repay(){
    const E=econState(), L=E.loan; if(!L||S.darics<L.owe) return false;
    Econ.spend('loans', L.amt, 'repaid the Sarraf'); Econ.spend('interest', L.owe-L.amt, "the Sarraf's interest");
    E.loan=null; AU.sfx('coin'); log('The Sarraf is repaid. He weighs every coin twice and smiles once.');
    return true;
  },
  /* ---- the Satrap's favor ---- */
  gift(i){
    const g=B.econ.gifts[i]; if(!g) return false;
    if(!Econ.trySpend('gifts', g.amt, 'gift to the Satrap')) return false;
    S.favor.satrap=clamp(S.favor.satrap+g.favor,-100,100);
    AU.sfx('bell'); log(`A gift of ${g.amt} darics goes up to the palace. The Satrap's favor warms (+${g.favor}).`);
    return true;
  },
  favorMood(v){
    v=v==null?(S.favor.satrap||0):v;
    if(v<=B.econ.favorLow) return {name:'Displeased', cls:'bad', fx:'tax +20%'};
    if(v<0) return {name:'Cool', cls:'', fx:'no effect yet'};
    if(v<B.econ.favorHigh) return {name:'Neutral', cls:'', fx:`at ${B.econ.favorHigh}: purses +15%, gentler games`};
    return {name:'Pleased', cls:'good', fx:'games purses +15%, gentler opponents'};
  },
  /* ---- staff ---- */
  hire(k){
    const st=S.staff[k]; if(!st||st.hired) return false;
    if(!Econ.trySpend('staff', B.hireCost[k]||0, `hired ${ECON_STAFF[k]||k}`)) return false;
    st.hired=true; st.loyal=B.econ.loyaltyMax; st.unpaid=false;
    log(`${({kaveh:'Ahangar Kaveh',hakim:'The Hakim',ashpaz:'The Ashpaz',morshed:'The Morshed'})[k]||k} joins the house.`);
    return true;
  },
  raiseStaff(k){
    const st=S.staff[k]; if(!st||!st.hired) return false;
    const c=B.upCost[st.lvl+1]; if(!c) return false;
    if(!Econ.trySpend('staff', c, `${ECON_STAFF[k]||k} to level ${st.lvl+1}`)) return false;
    st.lvl++; return true;
  },
  payWages(){ return econPayWages(); },
  /* ---- the dawn: called from endOfDay (js/05-day.js) ---- */
  dawnUltimatum(){
    const E=econState(), U=E.ultimatum; if(!U) return false;
    if(S.darics>=U.owed){
      Econ.spend('tax', U.owed, 'ultimatum settled at dawn'); E.ultimatum=null;
      log('At dawn the clerk takes what was owed. The seizure order is torn up at the gate.');
      Alerts.farman({tier:'info', title:'The deed is safe', body:'The strongbox held enough. The clerk counts twice, bows once, and leaves.'});
      return false;
    }
    if(S.day>U.due){
      doEnding('fallen',`The ultimatum ran out with ${U.owed} darics still owed. At dawn the Satrap's men nailed the seizure order to the gate; the deed is his, and the drum belongs to no one.`);
      return true;
    }
    return false;
  },
  closeDay(){
    const L=ledgerState(); Ledger.sync('other');
    econDayRec(L, Math.max(1,S.day-(RT.econClosing?1:0))).close=Math.round(S.darics);
  },
  dawnHouse(alive, starved){
    const E=econState();
    E.pitMode='honor';            // blood terms are chosen afresh each day — deaths stay deliberate
    econDesertion(alive, starved);
    econMarketDrift();
    // the Satrap's favor drifts slowly back toward indifference
    E.favorTick=(E.favorTick||0)+1;
    if(E.favorTick%B.econ.favorDriftEvery===0 && S.favor.satrap) S.favor.satrap+=S.favor.satrap>0?-1:1;
    // a bill the clerk left unanswered (the modal was lost) is settled the only way it can be
    if(E.taxBill && E.taxBill.day<S.day){
      const b=E.taxBill, total=econBillTotal(b);
      if(S.darics>=total){ Econ.payTax(true); Alerts.journal(`The clerk, finding no one at the door, took the tax from the strongbox (${total}d).`, 'info'); }
      else if(b.arrears && S.darics<b.arrears){ Econ.declareUltimatum(true); }
      else if(b.arrears){ Econ.spend('tax', b.arrears, "last season's arrears"); b.arrears=0; econSilentDefer(); }
      else econSilentDefer();
    }
    // the year's reckoning: debts are settled before Nowruz, one way or another
    if(S.day>=B.YEAR_DAYS-1 && !E.yearEnd){ E.yearEnd=true; econYearEnd(); }
    econRecruitFloor();
  },
  ensureVolunteer(quiet){ return econEnsureVolunteer(quiet); },
  declineGames(){
    closeModal(); S.farr=Math.max(0,S.farr-5); S.favor.satrap=clamp(S.favor.satrap-5,-100,100);
    log('You declined the games. The city shrugs; the Farr dims.'); scheduleNextGames(); syncBars();
  },
  netWorth(){ const E=econState(); return Math.round(S.darics-(E.arrears||0)-(E.loan?E.loan.owe:0)-(E.ultimatum?E.ultimatum.owed:0)-(E.taxBill?econBillTotal(E.taxBill):0)); },
});

function econBillTotal(b){ return (b.tax||0)+(b.arrears||0)+(b.loanP||0)+(b.loanI||0); }
// the honor-bout floor (cfg.hpFloor) for every man of the house in the fight: side L, and in an exhibition
// between two of your own men the one on the far side too
function econHpFloor(F){
  const fl=F.cfg&&F.cfg.hpFloor; if(!fl) return;
  for(const c of F.all){
    const f=c.f; if(!f || c.dead || f.dead) continue;
    if(c.side!=='L' && !S.roster.includes(f)) continue;
    f.hp=Math.max(f.hp, Math.round(maxHp(f)*fl));
  }
}
function econSilentDefer(){
  const E=econState(), b=E.taxBill; if(!b) return;
  E.arrears=Math.round(econBillTotal(b)*B.econ.arrearsRate); E.taxBill=null; S.defaults=(S.defaults||0)+1;
  S.favor.satrap=clamp(S.favor.satrap+B.econ.deferFavor,-100,100);
  log(`The clerk left without an answer and wrote ${E.arrears} darics of arrears against the house.`);
  Alerts.journal(`Tax unanswered: ${E.arrears} darics written as arrears.`, 'warn');
}
function econYearEnd(){
  const E=econState(); let owed=(E.arrears||0)+(E.loan?E.loan.owe:0);
  if(!owed) return;
  const pay=Math.min(owed, Math.floor(Math.max(0,S.darics)));
  if(pay>0) Econ.spend('tax', pay, "the year's reckoning");
  owed-=pay; E.arrears=0; E.loan=null;
  if(owed>0){
    S.farr=Math.max(0,S.farr+B.econ.yearEndFarr); S.favor.satrap=clamp(S.favor.satrap+B.econ.yearEndFavor,-100,100);
    log(`The year's reckoning: ${owed} darics could not be paid and are marked against the house's name (Farr ${B.econ.yearEndFarr}).`);
    Alerts.farman({tier:'warn', title:"The year's reckoning", body:`The clerk collected ${pay} darics. ${owed} more are written against your name in the Satrap's book — the city hears of it.`});
  } else log(`The year's reckoning: ${pay} darics settled. The house enters Nowruz owing nothing.`);
}
function econPayWages(){
  const staff=Object.keys(S.staff).filter(k=>S.staff[k]&&S.staff[k].hired);
  // the most aggrieved are paid first; the Morshed, who never leaves, waits last
  staff.sort((a,b)=>((a==='morshed')-(b==='morshed')) || (econLoyal(a)-econLoyal(b)));
  const unpaid=[], left=[];
  for(const k of staff){
    const st=S.staff[k], w=econWage(k);
    if(w<=0 || S.darics>=w){
      if(w>0) Econ.spend('wages', w, ECON_STAFF[k]||k);
      st.loyal=Math.min(B.econ.loyaltyMax, econLoyal(k)+1); st.unpaid=false;
    } else {
      st.unpaid=true; st.loyal=Math.max(0, econLoyal(k)-1); unpaid.push(k);
      if(k!=='morshed' && st.loyal<=0) left.push(k);
    }
  }
  if(unpaid.length && !left.length){
    Alerts.journal(`No coin for wages: ${unpaid.map(k=>ECON_STAFF[k]).join(', ')} worked unpaid.`, 'warn');
    if(!S.flags.wageWarned){ S.flags.wageWarned=true; AU.sfx('warn');
      Alerts.farman({tier:'warn', title:'Wages unpaid', body:'The strongbox is empty at dawn, so your people work for promises. Five unpaid dawns in a row and a hired hand walks out; an unpaid Morshed drums at half the tempo. An honor bout in the Pit costs nothing.', jump:()=>econJump('pit')}); }
  }
  if(!unpaid.length) S.flags.wageWarned=false;
  for(const k of left){
    const st=S.staff[k]; st.hired=false; st.lvl=1; st.loyal=B.econ.loyaltyMax; st.unpaid=false;
    log(`Unpaid five dawns running, ${ECON_STAFF[k]} packed his tools and left the house.`);
    AU.sfx('warn');
    Alerts.farman({tier:'warn', title:`${ECON_STAFF[k]} has left`, body:'Five dawns without wages. He bears the house no grudge and may be hired again — at the full price, and from the first rung.', jump:()=>econJump(k)});
  }
  return { paid: staff.filter(k=>!unpaid.includes(k)), unpaid, left };
}
function econDesertion(alive, starved){
  if(!starved) return;
  for(const f of alive){
    if(f.dead || f.stats.del>B.econ.desertDel) continue;
    const loyal=f.freedman || f.traits.includes('lionheart');
    if(RC(loyal?B.econ.desertChanceLoyal:B.econ.desertChance)) f.deserted=true;
  }
  const gone=S.roster.filter(f=>f.deserted);
  if(!gone.length) return;
  S.roster=S.roster.filter(f=>!f.deserted);
  for(const f of gone){
    log(`${f.name} slipped out before dawn. An empty belly argues louder than an oath.`);
    AU.sfx('warn');
    Alerts.farman({tier:'warn', title:`${f.name} has deserted`, body:`Hungry, thirsty and heartsick, ${f.name} left in the night. Keep bread and water above your fighter count, and their hearts (Del) above ${B.econ.desertDel}.`, jump:()=>econJump('market')});
  }
  assignPosts();
}
function econMarketDrift(){
  const E=econState(), s=typeof seasonIdx==='function'?seasonIdx():0;
  for(const res of ['food','water']){
    const m=E.market[res]; m.prev=m.dev;
    const mean=(B.econ.season[res]||[0,0,0,0])[s]||0;
    m.dev=Math.round(clamp(mean+(m.dev-mean)*B.econ.drift+(R()*2-1)*B.econ.noise, -B.econ.band, B.econ.band)*1000)/1000;
  }
}
function econVolunteer(){
  const f=newFighter({base:B.econ.volunteerBase, capB:3, origin:'village', cls:'pahlevan'});
  return { f, kind:'village', kindName:'Volunteer — asks only bread', price:0, story:RP(ECON_VOL_STORIES), hidden:true, volunteer:true };
}
function econEnsureVolunteer(quiet){
  if(!S||!Array.isArray(S.candidates)) return false;
  if(econAlive().length>=B.rosterCap || econFitCount()>=2) return false;
  if(S.candidates.some(c=>c.volunteer)) return false;
  S.candidates.push(econVolunteer());
  if(!quiet) Alerts.farman({tier:'info', title:'A volunteer at the caravanserai', body:'Word has gone round that your gowd is short of men. A village strongman waits at the caravanserai and asks nothing but bread and a mat.', jump:()=>econJump('serai')});
  return true;
}
function econRecruitFloor(){
  if(!econAlive().length){
    // an empty gowd cannot earn: the first volunteer simply walks in
    let i=S.candidates.findIndex(c=>c.volunteer);
    const v=i>=0?S.candidates.splice(i,1)[0]:econVolunteer();
    S.roster.push(v.f); assignPosts();
    log(`No one stood in the gowd — until ${v.f.name}, a village strongman, knocked at dawn asking for bread and a place to train.`);
    Alerts.farman({tier:'info', title:'A man at the gate', body:`No one stood in the gowd, so ${v.f.name} simply walked in. He asks only bread. An honor bout in the Pit will not cost his life.`, jump:()=>econJump('pit')});
  }
  econEnsureVolunteer(false);
}
function econCheckRank(){
  const E=econState(); if(!E) return;
  const rk=Econ.houseRank();
  if(E.rankMax==null) E.rankMax=rk.idx;
  if(rk.idx>E.rankMax){
    E.rankMax=rk.idx;
    const body=[
      '',
      'Tea-sellers in the bazaar argue over your fighters by name. Games purses swell by a tenth, and better men drift toward your gate.',
      'The kadkhodas nod when your banner passes. Games purses are a fifth richer, and builders will take on greater works for you.',
      'Your name is written on the Nowruz list in gold ink. Games purses +30%, and the Grand Tournament expects you.',
      'The house is sung about in two provinces and cursed in a third. Games purses +40%. The Satrap himself asks after your men.'
    ][rk.idx]||'';
    AU.sfx('fanfare'); AU.sfx('rank');
    log(`The house is now ${rk.name}.`);
    Alerts.farman({tier:'info', title:`The house is ${rk.name}`, body, jump:()=>econJump('ledger')});
  }
}
function econBorrowButtons(){
  if(!Econ.loanOpen()) return '';
  return B.econ.loans.map((L,i)=>`<button class="pixbtn" data-a="econborrow" data-v="${i}">Borrow ${L.amt} from the Sarraf (repay ${L.owe} by day ${S.taxDue})</button>`).join('');
}

/* ---- exhibitions ---- */
function econSettleExhibition(F, lines){
  const cfg=F.cfg;
  const L=F.all.find(c=>c.side==='L'), Rc=F.all.find(c=>c.side==='R');
  // exhibitions are sparring, not bouts: put back the record the core result loop just changed
  for(const c of [L,Rc]){
    if(!c) continue; const snap=cfg.snap&&cfg.snap[c.f.id]; if(!snap) continue;
    Object.assign(c.f, {wins:snap.wins, losses:snap.losses, fame:snap.fame}); c.f.stats.del=snap.del;
  }
  if(Rc && !cfg.partner){ const f=Rc.f; f.hp=clamp(Math.round(Rc.hp),1,maxHp(f)); f.wcond=Math.round(clamp(Rc.wcond-RI(2,5),15,100)); }
  econHpFloor(F);                 // both of your men bow out at the floor, whichever side of the sand they stood on
  const lWon=!!(L&&!L.yielded&&!L.dead);
  const win=lWon?L:Rc, lose=lWon?Rc:L;
  const ours=c=>c && (!cfg.partner || c.side==='L');
  const [xw,xl]=B.econ.exhXP;
  if(ours(win)) Prog.awardXP(win.f, xw, 'exhibition');
  if(ours(lose)) Prog.awardXP(lose.f, xl, 'exhibition');
  cfg.xpAwarded=true;
  const [c0,c1]=B.econ.exhCoin;
  const gold=Math.round((c0+(c1-c0)*clamp(F.crowd,0,100)/100)*(cfg.partner?B.econ.exhPartnerShare:1));
  Econ.earn('exhibition', gold, 'the crowd at the exhibition');
  const farr=B.econ.exhFarr; S.farr+=farr;
  if(ours(win)) lines.push(`<b>${esc(win.f.name)}</b> has the better of it (+${xw} XP).`);
  else lines.push(`The sparring partner has the better of it today.`);
  if(ours(lose)) lines.push(`<b>${esc(lose.f.name)}</b> bows out and learns from it (+${xl} XP).`);
  return { gold, farr, title:'EXHIBITION',
    story:`Nobody bleeds, everybody learns. The quarter tosses coins onto the sand: <b>${gold} darics</b>${farr?` · Farr +${farr}`:''}.`,
    log:`Exhibition: ${esc(win?win.f.name:'')} had the better of it — ${gold} darics from the crowd, +${farr} Farr.` };
}
function econExhGo(){
  const E=econState(); if(!E||E.exhDay===S.day) return;
  const ids=(RT.exhPick||[]).filter(id=>{ const f=S.roster.find(x=>x.id===id); return f&&fit(f); }).slice(0,2);
  if(!ids.length) return;
  const a=S.roster.find(x=>x.id===ids[0]);
  let b, partner=false;
  if(ids[1]) b=S.roster.find(x=>x.id===ids[1]);
  else {
    const avg=(a.stats.zur+a.stats.tab+a.stats.charkh+a.stats.fan)/4;
    b=genOppFighter(clamp((avg-3)/1.6-0.3, 0.5, 6), 'A sparring partner from the bazaar', '#5A4632'); partner=true;
  }
  E.exhDay=S.day; RT.exhPick=[];
  const snap={}; for(const f of [a,b]) if(f&&S.roster.includes(f)) snap[f.id]={wins:f.wins, losses:f.losses, fame:f.fame, del:f.stats.del};
  RT.econExhR = partner?null:b.id;
  closePanel();
  log(partner?`${a.name} spars with a hired partner before the quarter.`:`${a.name} and ${b.name} spar before the quarter.`);
  beginFight({ kind:'exhibition', type:'honor', purse:0, bet:0, mine:[a], opps:[b], houseName:'the exhibition', partner, snap, woundChance:0, hpFloor:B.econ.exhYield });
  RT.econExhR=null;
}

/* ============================================================
   GATE TAB BODIES (called from openGatePanel in js/08-panels.js)
   ============================================================ */
function econMarketTab(){
  const rw=Ledger.runway(), n=econNeeds();
  const days=v=>v>=99?'many':v;
  let h=`<p>Stores: <b>${Math.floor(S.food)}</b> bread · <b>${Math.floor(S.water)}</b> water — about <b>${days(rw.food)}</b> / <b>${days(rw.water)}</b> days.
    Each living fighter eats 1 and drinks 1 a day${S.staff.ashpaz.hired?`; the Ashpaz feeds ${S.staff.ashpaz.lvl} for free`:''}${econWaterInflow()?`; the cistern gathers ${econWaterInflow()} water a day`:''}.</p>
  <div class="mkt">`;
  for(const res of ['food','water']){
    const p=Econ.price(res), tr=Econ.trend(res), label=res==='food'?'Bread':'Water';
    const act=res==='food'?'buyfood':'buywater';
    h+=`<div class="mkt-row"><span class="mkt-name"><b>${label}</b> ${p.toFixed(2)}d <span class="${tr.cls}" title="${tr.tip}">${tr.sym}</span></span>
      <button class="pixbtn small" data-a="${act}" data-v="10" ${S.darics<Econ.cost(res,10)?'disabled':''}>+10 (${Econ.cost(res,10)}d)</button>
      <button class="pixbtn small" data-a="${act}" data-v="30" ${S.darics<Econ.cost(res,30)?'disabled':''}>+30 (${Econ.cost(res,30)}d)</button>
      <button class="pixbtn small dark" data-a="econsell" data-v="${res}" ${S[res]<10?'disabled':''} title="Sell 10 back to the bazaar at half the going price">sell 10 (+${Math.max(1,Math.round(p*10*B.econ.sellRate))}d)</button></div>`;
  }
  const wk=Econ.stockWeek();
  h+=`</div><div class="rowflex" style="margin-top:6px">
    <button class="pixbtn gold small" data-a="econstock" ${wk.cost<=0||S.darics<wk.cost?'disabled':''} title="Top up bread and water to last seven days">Stock a week${wk.cost>0?` (+${wk.food} bread, +${wk.water} water: ${wk.cost}d)`:' — stores are full'}</button>
    <span class="muted">Daily upkeep at today's prices: ${Econ.burn().total}d (wages ${econWagesDue()}).</span></div>
  <p class="muted" style="margin-top:4px">${econMarketNote()}</p>`;
  return h;
}
function econMarketNote(){
  const s=typeof seasonIdx==='function'?seasonIdx():0, E=econState();
  const f=E.market.food.dev, w=E.market.water.dev;
  const lines=[];
  if(f<=-0.08) lines.push('The bakers are generous today — a good day to fill the jars.');
  else if(f>=0.08) lines.push('Bread is dear this week; the baker blames the millers, the millers blame the rain.');
  if(w<=-0.08) lines.push('Water-carriers are underselling each other at the gate.');
  else if(w>=0.08) lines.push('Summer thirst: the water-sellers raise their cups and their prices.');
  if(!lines.length) lines.push(['Spring: the bazaar is lively and the prices honest.','Summer: water runs dear by midday.','Autumn: the harvest keeps bread cheap.','Winter: the rains fill cisterns, but the ovens eat fuel.'][s]);
  return lines.join(' ')+' Prices drift a little each dawn.';
}
function econPitTab(){
  const E=econState(), used=S.pitDay===S.day, blood=Econ.pitMode()==='blood';
  const [p0,p1]=B.econ.pitPurse;
  const lo=Math.round(p0*(blood?B.econ.bloodMul:1)), hi=Math.round(p1*(blood?B.econ.bloodMul:1));
  let h=`<p>The pits under the old bathhouse: quick coin, little glory. <b>Free to enter</b>, one fight a day — your reliable purse when times are lean.</p>
  <div class="rowflex pitmode"><span>Terms:</span>
    <button class="pixbtn small ${blood?'':'gold'}" data-a="pitmode" data-v="honor" title="The loser is knocked senseless, not killed">Honor bout</button>
    <button class="pixbtn small ${blood?'red':''}" data-a="pitmode" data-v="blood" title="To the death, unless mercy is begged and granted">Blood match</button></div>
  <p class="${blood?'pit-blood':'muted'}">${blood
    ? `<b>Blood match:</b> purse ${lo}–${hi}d and +${B.econ.bloodFarrWin} Farr on a win. <b>Either man may die on the sand</b> — yours included.`
    : `<b>Honor bout:</b> purse ${lo}–${hi}d on a win (a little on a loss). The loser is knocked senseless, not killed; about one in three limps home hurt for a few days. No Farr — the pit is for coin.`}</p>`;
  h+= used ? '<p class="tag bad">The pit has had its fight today. Come back tomorrow.</p>'
    : `<div class="rowflex">${Econ.readyOrder(S.roster.filter(fit)).map(f=>{ const pct=Math.round(f.hp/maxHp(f)*100);
        return `<button class="pixbtn small" data-a="pitpick" data-fid="${f.id}" title="${B.classes[f.cls].n}, health ${Math.floor(f.hp)}/${maxHp(f)}">Send ${esc(f.name)} <span class="${pct<60?'pr-up':'muted'}">${pct}%</span></button>`; }).join('')
        ||'<span class="muted">No fit fighter — heal someone first (Rest, or the Hakim).</span>'}</div>
      <div class="muted">The readiest men are listed first. To keep the wagers honest the broker pairs like with like — a bruised man meets a bruised man — but every bout costs health, and the games will not be so kind.</div>`;
  // exhibitions
  const [c0,c1]=B.econ.exhCoin;
  h+=`<h3>Exhibition <span class="muted">sparring before the quarter</span></h3>
  <p class="muted">Pick two of your men to spar, or one to face a hired partner. Both bow out at ${Math.round(B.econ.exhYield*100)}% health — no wounds. The crowd tosses ${c0}–${c1} darics${B.econ.exhFarr?`, +${B.econ.exhFarr} Farr`:''}, and both men learn from it (+${B.econ.exhXP[0]}/${B.econ.exhXP[1]} XP). Once a day.</p>`;
  if(E.exhDay===S.day) h+='<p class="tag">The quarter has had its exhibition today.</p>';
  else {
    const fitters=S.roster.filter(fit); RT.exhPick=(RT.exhPick||[]).filter(id=>fitters.some(f=>f.id===id));
    const pk=RT.exhPick;
    h+=`<div class="rowflex">${fitters.map(f=>`<button class="pixbtn small ${pk.includes(f.id)?'gold':''}" data-a="exhpick" data-fid="${f.id}">${esc(f.name)}</button>`).join('')||'<span class="muted">No one fit to spar today.</span>'}</div>
    ${fitters.length?`<div class="rowflex" style="margin-top:4px"><button class="pixbtn small gold" data-a="exhgo" ${pk.length?'':'disabled'}>${pk.length===2?'Stage the exhibition':pk.length===1?'Spar with a hired partner':'Pick one or two men'}</button></div>`:''}`;
  }
  return h;
}
function econLedgerTab(){
  const E=econState(), s=Ledger.summary(7), td=Ledger.today(), rk=Econ.houseRank(), burn=Econ.burn(), rw=Ledger.runway(), tp=Econ.taxProjection();
  const netCls=v=>v>0.5?'up':v<-0.5?'down':'flat';
  let h=`<div class="daftar">
  <div class="dft-head">
    <div class="dft-big"><span class="muted">Treasury</span> <b>${Math.floor(S.darics)}</b> darics <span class="econnet ${netCls(s.perDay)}">${econFmt(s.perDay,'/day')}</span></div>
    <div><span class="muted">House</span> <b>${rk.name}</b> · games purses ×${rk.purseMult.toFixed(2)} · Farr <b>${Math.floor(S.farr)}</b>${rk.next?` <span class="muted">(${rk.next.farr} for ${rk.next.name})</span>`:''}</div>
    <div class="muted">Day ${S.day} of ${B.YEAR_DAYS} · the Grand Tournament invites houses of ${B.finaleFameNeed}+ Farr or 4 cleared khans</div>
  </div>`;
  if(E.ultimatum){
    const U=E.ultimatum;
    h+=`<div class="dft-crit"><b>ULTIMATUM:</b> ${U.owed} darics by the end of day ${U.due} (${Math.max(0,U.due-S.day)} day${U.due-S.day===1?'':'s'} left after today) or the deed is seized. Whatever the strongbox holds at dawn goes to the clerk first.
      <div class="rowflex"><button class="pixbtn small gold" data-a="econpayult" ${S.darics<1?'disabled':''}>${S.darics>=U.owed?`Pay it all (${U.owed}d)`:`Pay what you can (${Math.floor(Math.max(0,S.darics))}d)`}</button>${econBorrowButtons().replace(/class="pixbtn"/g,'class="pixbtn small"')}</div></div>`;
  }
  if(E.taxBill) h+=`<div class="dft-crit">The Satrap's clerk is waiting at the gate: <b>${econBillTotal(E.taxBill)} darics</b>. <button class="pixbtn small gold" data-a="econtaxopen">Receive him</button></div>`;
  // the week in the books
  const rows=(m,dir)=>{ const ks=Object.keys(m).sort((a,b)=>m[b]-m[a]); const mx=Math.max(1,...ks.map(k=>m[k]));
    return ks.length? ks.map(k=>`<div class="dft-row ${dir}"><span>${econCatName(k)}</span><span class="dft-bar"><i style="width:${Math.round(m[k]/mx*100)}%"></i></span><b>${Math.round(m[k])}</b></div>`).join('')
      : '<div class="muted">nothing yet</div>'; };
  h+=`<h3>The last ${s.days} day${s.days>1?'s':''} <span class="muted">${econFmt(s.net)} · ${econFmt(s.perDay,'/day')}</span></h3>
  <div class="dft-cols">
    <div class="dft-col"><div class="dft-ch in">Income +${s.totalIn}</div>${rows(s.income,'in')}</div>
    <div class="dft-col"><div class="dft-ch out">Expenses −${s.totalOut}</div>${rows(s.expense,'out')}</div>
  </div>
  <div class="muted">Today so far: +${td.totalIn} / −${td.totalOut}. Wages, bread and water are booked at dawn to the day that closed.</div>`;
  // sparkline
  // bars scale between the period's low and high (a floor under the low keeps the smallest bar visible)
  const hist=Ledger.history(B.econ.sparkDays), vals=hist.map(p=>p.bal), hiV=Math.max(...vals), loV=Math.min(...vals);
  const base=loV<0?loV:Math.max(0, loV-Math.max(10,(hiV-loV)*0.35)), span=Math.max(1,hiV-base);
  h+=`<h3>Treasury, last ${hist.length} day${hist.length>1?'s':''} <span class="muted">low ${loV} · high ${hiV}</span></h3>
  <div class="dft-spark">${hist.map(p=>`<i class="${p.bal<0?'neg':''}${p.today?' today':''}" style="height:${clamp(Math.round((p.bal-base)/span*100),4,100)}%" title="Day ${p.d}${p.today?' (now)':''}: ${p.bal}d"></i>`).join('')}</div>`;
  // runway
  const rtag=(v,lbl,warn)=>`<span class="tag ${v<=warn?'bad':v>=99?'good':''}">${lbl} ${v>=99?'plenty':v+' day'+(v===1?'':'s')}</span>`;
  h+=`<h3>Runway <span class="muted">upkeep ${burn.total}d/day</span></h3>
  <div class="rowflex">${rtag(rw.coin,'coin',4)} ${rtag(rw.food,'bread',3)} ${rtag(rw.water,'water',3)}</div>
  <div class="muted">wages ${burn.wages} · bread ${burn.food} · water ${burn.water} darics a day at today's prices.</div>`;
  // the tax
  h+=`<h3>The Satrap's tax</h3>`;
  if(tp.pending) h+='<p>The clerk is here today.</p>';
  else if(tp.last && !tp.arrears) h+=`<p class="muted">No more tax this year. The year's reckoning comes on day ${B.YEAR_DAYS-1}.</p>`;
  else {
    const parts=[]; if(tp.tax) parts.push(`tax ${tp.tax}`); if(tp.arrears) parts.push(`arrears ${tp.arrears}`); if(tp.loan) parts.push(`the Sarraf's note ${tp.loan}`);
    h+=`<p>${tp.last?`Year's reckoning, day ${B.YEAR_DAYS-1}`:`Day ${tp.day}`} — in <b>${tp.daysLeft}</b> day${tp.daysLeft===1?'':'s'}: <b>${tp.bill} darics</b> <span class="muted">(${parts.join(' + ')||'nothing owed'})</span></p>
    <p>${tp.shortPace>0?`<span class="tag bad">at your recent pace you will be ${tp.shortPace}d short</span>`:`<span class="tag good">at your recent pace: covered (≈${tp.projected}d)</span>`}
    ${tp.shortWorst>0&&tp.shortPace<=0?`<span class="muted">— but ${tp.shortWorst}d short if you earn nothing more</span>`:''}</p>`;
  }
  if(E.arrears) h+=`<div class="rowflex"><span class="tag bad">Arrears ${E.arrears}d</span><button class="pixbtn small" data-a="econpayarrears" ${S.darics<1?'disabled':''}>${S.darics>=E.arrears?`Pay the arrears now (${E.arrears}d)`:`Pay what you can (${Math.floor(Math.max(0,S.darics))}d)`}</button>
    <span class="muted">Unpaid on the next tax day, they become an ultimatum.</span></div>`;
  // the Sarraf
  h+=`<h3>The Sarraf <span class="muted">money-lender by the spice gate</span></h3>`;
  if(E.loan) h+=`<div class="rowflex"><span>You owe him <b>${E.loan.owe}d</b> (borrowed ${E.loan.amt} on day ${E.loan.day}), due with the tax on day ${E.loan.due}.</span>
    <button class="pixbtn small" data-a="econrepay" ${S.darics<E.loan.owe?'disabled':''}>Repay now (${E.loan.owe}d)</button></div>`;
  else if(Econ.loanOpen()) h+=`<p class="muted">One loan at a time, repaid with the next tax (unpaid, it joins the tax bill).</p><div class="rowflex">${B.econ.loans.map((L,i)=>`<button class="pixbtn small" data-a="econborrow" data-v="${i}">Borrow ${L.amt} → repay ${L.owe} by day ${S.taxDue}</button>`).join('')}</div>`;
  else h+='<p class="muted">"No more notes this year," he says, and closes the shutter a hand\'s width.</p>';
  // the Satrap's favor
  const fm=Econ.favorMood();
  h+=`<h3>The Satrap's court</h3>
  <p>Favor <b>${S.favor.satrap}</b> <span class="tag ${fm.cls}">${fm.name}</span> <span class="muted">${fm.fx}. Paying the tax on time pleases him; deferring it does not.</span></p>
  <div class="rowflex">${B.econ.gifts.map((g,i)=>`<button class="pixbtn small" data-a="econgift" data-v="${i}" ${S.darics<g.amt?'disabled':''}>Gift ${g.amt}d (+${g.favor})</button>`).join('')}
  <span class="muted">Full gifts only — the palace counts.</span></div>`;
  // record
  h+=`<h3>Record</h3><p>${S.stats.wins}W / ${S.stats.losses}L · mercies ${S.mercies} · ${econAlive().length} men in the house</p>`;
  for(const fn of Econ.daftarSections){ try{ h+=fn()||''; }catch(e){ console.error('daftar section:', e); } }
  // recent entries
  const rec=Ledger.recent(10);
  h+=`<h3>Recent entries</h3><div class="dft-entries">${rec.length?rec.map(e=>`<div class="dft-entry"><span><span class="muted">D${e.d}</span> ${econCatName(e.c)}${e.n?` <span class="muted">— ${esc(e.n)}</span>`:''}</span><b class="${e.a>=0?'pr-down':'pr-up'}">${econFmt(e.a)}</b></div>`).join(''):'<div class="muted">The pages are still clean.</div>'}</div>`;
  // the house journal lives with the alerts module when present; otherwise keep the old text log here
  if(typeof Alerts.openJournal==='function') h+=`<div class="rowflex" style="margin-top:6px"><button class="pixbtn small" data-a="econjournal">Open the house journal</button></div>`;
  else h+=`<details class="dft-journal"><summary>The house journal</summary><div>${S.log.slice(-30).reverse().map(l=>`<div class="dft-entry"><span><span class="muted">D${l.d}</span> ${esc(l.t)}</span></div>`).join('')}</div></details>`;
  h+=`<p class="muted" style="margin-top:6px">Press <b>L</b> in the hall to open or close the Daftar.</p></div>`;
  return h;
}

/* ============================================================
   HOOKS, ACTIONS, ALERTS
   ============================================================ */
HOOKS.newGame.push(S=>{
  S.econ=econDefaults();
  S.econ.rankMax=Econ.houseRank(S.farr).idx;
  S.ledger={ bal:S.darics, days:[], recent:[] };
  for(const k in S.staff){ S.staff[k].loyal=B.econ.loyaltyMax; S.staff[k].unpaid=false; }
});
HOOKS.load.push(S=>{
  S.econ=Object.assign(econDefaults(), S.econ||{});
  econState();
  if(S.econ.rankMax==null) S.econ.rankMax=Econ.houseRank(S.farr).idx;
  if(!S.ledger||!Array.isArray(S.ledger.days)) S.ledger={ bal:S.darics, days:[], recent:[] };
  if(!S.favor) S.favor={satrap:0};
  for(const k in S.staff){ if(S.staff[k].loyal==null) S.staff[k].loyal=B.econ.loyaltyMax; if(S.staff[k].unpaid==null) S.staff[k].unpaid=false; }
  if(S.flags){ delete S.flags.brokeDays; delete S.flags.unpaidDays; }
  if(!Array.isArray(S.candidates)) S.candidates=[];
});
HOOKS.frame.push(()=>{ if(!S||S.ending) return; Ledger.sync('other'); econCheckRank(); });
HOOKS.topbar.push(()=>{
  if(!S) return '';
  const s=Ledger.summary(7), v=s.perDay, cls=v>0.5?'up':v<-0.5?'down':'flat';
  if(typeof queueMicrotask==='function') queueMicrotask(econPlaceNet);
  return `<span class="res econnet ${cls}" id="econnet" data-a="gate" data-v="ledger" title="Average over the last ${s.days} day${s.days>1?'s':''}: +${s.totalIn} in, −${s.totalOut} out. Click for the Daftar (L).">${econFmt(v,'/day')}</span>`;
});
function econPlaceNet(){   // sit the net/day figure right beside the darics count (DOM placement only)
  try{
    const tb=$('topbar'), net=$('econnet'); if(!tb||!net) return;
    const dar=[...tb.querySelectorAll('.res')].find(el=>/^Darics/.test(el.title||''));
    if(dar && net.previousElementSibling!==dar) dar.after(net);
  }catch(e){ /* the page is going away */ }
}
HOOKS.staffPanel.push(k=>{
  const st=S&&S.staff[k]; if(!st||!st.hired) return '';
  const l=econLoyal(k), mx=B.econ.loyaltyMax;
  return `<div class="econ-loyal"><b>Loyalty</b> <span class="lpips">${Array.from({length:mx},(_,i)=>`<i class="${i<l?'on':''}"></i>`).join('')}</span>
    ${st.unpaid?'<span class="tag bad">unpaid</span>':'<span class="tag good">paid</span>'} <span class="muted">wage ${econWage(k)}/day</span>
    <div class="muted">${k==='morshed'?'The Morshed never leaves the house — but an unpaid drum beats at half the tempo, and training halves with it.'
      :`Paid at dawn. Each unpaid dawn costs a pip, each paid one restores it; at none he leaves${st.unpaid?` — <b>${l} unpaid dawn${l===1?'':'s'} left</b>`:''}.`}</div></div>`;
});
// exhibitions: a spar ends when a man drops to 30% — he bows out, unhurt
HOOKS.combatantInit.push((c,f,side)=>{
  if(side!=='R') return;
  if(RT.econExhR && f.id===RT.econExhR){ c.hp=Math.max(1,f.hp); c.wcond=f.wcond; }           // our own man on the far side
  else if(RT.econPitMatch){ c.hp=Math.max(1,Math.round(c.maxhp*RT.econPitMatch.pct)); c.wcond=RT.econPitMatch.wcond; }
});
HOOKS.afterHit.push(hc=>{
  const F=hc.F; if(!F||!F.cfg||F.cfg.kind!=='exhibition') return;
  const t=hc.t; if(t.yielded||t.dead||t.hp>t.maxhp*B.econ.exhYield) return;
  t.hp=Math.max(1,t.hp); t.yielded=true; t.kneel=true;
  if(typeof fFloat==='function') fFloat(t.x,t.y-46,'bows out','#9FE2A0');
});
HOOKS.fightEnd.push((F)=>{ if(F&&F.cfg&&F.cfg.kind==='exhibition'&&!F.cfg.partner) F.result=true; });   // two of ours: the house wins either way

Object.assign(ACTIONS, {
  pitmode(el,ds){ const E=econState(); E.pitMode=ds.v==='blood'?'blood':'honor'; if(E.pitMode==='blood') AU.sfx('warn'); openGatePanel('pit'); },
  exhpick(el,ds){ const id=ds.fid; RT.exhPick=RT.exhPick||[];
    if(RT.exhPick.includes(id)) RT.exhPick=RT.exhPick.filter(x=>x!==id); else { RT.exhPick.push(id); if(RT.exhPick.length>2) RT.exhPick.shift(); }
    openGatePanel('pit'); },
  exhgo(){ econExhGo(); },
  econstock(){ const wk=Econ.stockWeek(); if(wk.cost<=0) return; if(S.darics<wk.cost){ toast(`Not enough darics (${wk.cost} needed).`); return; }
    if(wk.food) Econ.buy('food', wk.food); if(wk.water) Econ.buy('water', wk.water); openGatePanel('market'); },
  econsell(el,ds){ const res=ds.v==='water'?'water':'food', sell=()=>{ if(Econ.sell(res, 10)) openGatePanel('market'); };
    const men=S.roster.filter(f=>!f.dead).length, left=Math.floor(S[res])-10, word=res==='food'?'bread':'water';
    // selling is at half price and buying back costs full: ask first when it would leave less than three days' worth
    if(left<men*3 && typeof Guide!=='undefined' && Guide.confirm) Guide.confirm({ title:'Sell 10 '+word+'?', body:'At half the going price. That leaves <b>'+Math.max(0,left)+'</b> '+word+' for '+men+' '+(men===1?'man':'men')+' who need '+men+' a day, and buying it back costs full price.', yes:'Sell anyway', onYes:sell });
    else sell(); },
  econgift(el,ds){ if(Econ.gift(+ds.v)) openGatePanel('ledger'); },
  econborrow(el,ds){ if(!Econ.borrow(+ds.v)) return;
    if(RT.modal && econState().taxBill) Econ.openTaxModal(); else if(!RT.modal) openGatePanel('ledger'); syncBars(); },
  econrepay(){ if(Econ.repay()) openGatePanel('ledger'); },
  econpayarrears(){ Econ.payArrears(); openGatePanel('ledger'); syncBars(); },
  econpayult(){ Econ.payUltimatum(); openGatePanel('ledger'); syncBars(); },
  econclearold(){ Econ.clearOldArrears(); syncBars(); },
  econultimatum(){ Econ.declareUltimatum(); },
  econtaxopen(){ closePanel(); Econ.openTaxModal(); },
  econjournal(){ if(typeof Alerts.openJournal==='function'){ closePanel(); Alerts.openJournal('money'); } },
});
document.addEventListener('keydown', e=>{
  if(RT.mode!=='ludus'||!S||RT.modal||e.ctrlKey||e.metaKey||e.altKey) return;
  if(e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  if(e.key==='l'||e.key==='L'){ if(RT.panel && document.querySelector('#panel .daftar')) closePanel(); else openGatePanel('ledger'); }
});

// money moved by code outside this module (gear upgrades, event choices) is booked to the right page
function econWrap(name, cat, note){
  const orig=window[name]; if(typeof orig!=='function') return;
  window[name]=function(...a){
    let n=''; try{ n=typeof note==='function'?note(...a):note; }catch(e){}
    Ledger.sync('other'); const r=orig.apply(this,a); if(S) Ledger.sync(cat, n); return r; };
}
econWrap('upgradePiece', 'gear', (f,p)=>`${f&&f.name?f.name+': ':''}${B.pieceNames[p]||p||'gear'}`);
econWrap('resolveEvent', 'events', ()=>RT.evCtx&&RT.evCtx.e ? RT.evCtx.e.id : 'a matter at the gate');
// the Caravanserai greys out every "Sign him" whose price is above the purse — which, with the purse in the
// red, includes the free volunteer (price 0). A free man can always be signed while there is a bed for him.
(function(){
  const orig=window.openGatePanel; if(typeof orig!=='function') return;
  window.openGatePanel=function(...a){
    const r=orig.apply(this,a);
    try{
      if(S && RT.gateTab==='serai' && econAlive().length<B.rosterCap)
        document.querySelectorAll('#panel [data-a="recruit"][disabled]').forEach(b=>{
          const cd=S.candidates[+b.dataset.i]; if(cd && cd.price===0) b.disabled=false; });
    }catch(e){ console.error('economy serai:', e); }
    return r;
  };
})();

/* ---- persistent alerts (the alerts module draws them) ---- */
// the alerts module's generic money alerts are superseded by these ledger-aware ones (same facts, one row each)
for(const id of ['ultimatum','tax','coin','arrears','loan','unpaid']) Alerts.define({id, test:()=>null});
Alerts.define({ id:'econ-ultimatum', tier:'crit', test:S=>{ const U=S.econ&&S.econ.ultimatum; if(!U) return null;
  const left=Math.max(0,U.due-S.day);
  return { label:`Ultimatum: ${U.owed}d, ${left}d left`, detail:`${U.owed} darics are owed by the end of day ${U.due}, or the Satrap seizes the deed. You hold ${Math.floor(S.darics)}.`,
    fix:'Pay from the Daftar (Gate ▸ Ledger), win in the Pit, or borrow from the Sarraf.', jump:()=>econJump('ledger') }; } });
Alerts.define({ id:'econ-taxbill', tier:'crit', test:S=>{ const b=S.econ&&S.econ.taxBill; if(!b) return null;
  return { label:`Tax due: ${econBillTotal(b)}d`, detail:'The Satrap\'s clerk is waiting at the gate for an answer.', fix:'Receive him in the Daftar.', jump:()=>{ closePanel(); Econ.openTaxModal(); } }; } });
Alerts.define({ id:'econ-taxshort', tier:'crit', test:S=>{ if(!S.econ||S.econ.taxBill) return null; const t=Econ.taxProjection();
  if(t.last || t.daysLeft>1 || S.darics>=t.bill) return null;
  return { label:`Tax ${t.bill}d ${t.daysLeft?'tomorrow':'today'} — short ${Math.ceil(t.bill-S.darics)}`, detail:`The clerk comes on day ${t.day} for ${t.bill} darics; the strongbox holds ${Math.floor(S.darics)}.`,
    fix:'A Pit bout, an exhibition, or the Sarraf can close the gap.', jump:()=>econJump('ledger') }; } });
Alerts.define({ id:'econ-taxsoon', tier:'warn', test:S=>{ if(!S.econ||S.econ.taxBill) return null; const t=Econ.taxProjection();
  if(t.last || t.daysLeft<=1 || t.daysLeft>5 || t.shortPace<=0) return null;
  return { label:`Tax ${t.bill}d in ${t.daysLeft}d (short ${t.shortPace})`, detail:`At your recent pace you will hold about ${t.projected} darics on day ${t.day}.`,
    fix:'Earn in the Pit or the games, trim spending, or pay the arrears early.', jump:()=>econJump('ledger') }; } });
Alerts.define({ id:'econ-arrears', tier:'warn', test:S=>{ const a=S.econ&&S.econ.arrears; if(!a||S.econ.ultimatum) return null;
  return { label:`Arrears: ${a}d owed`, detail:`Unpaid on the next tax day (day ${S.taxDue}), the arrears become a three-day ultimatum.`, fix:'Pay them early in the Daftar.', jump:()=>econJump('ledger') }; } });
Alerts.define({ id:'econ-loan', tier:'warn', test:S=>{ const L=S.econ&&S.econ.loan; if(!L) return null; const left=L.due-S.day;
  if(left>5 || S.darics>=L.owe) return null;
  return { label:`Sarraf: ${L.owe}d due in ${Math.max(0,left)}d`, detail:`Unpaid, the note joins the tax bill on day ${L.due}.`, fix:'Repay in the Daftar when you can.', jump:()=>econJump('ledger') }; } });
Alerts.define({ id:'econ-wages', tier:'warn', test:S=>{ const ks=Object.keys(S.staff||{}).filter(k=>S.staff[k].hired&&S.staff[k].unpaid); if(!ks.length) return null;
  const leaver=ks.filter(k=>k!=='morshed').sort((a,b)=>econLoyal(a)-econLoyal(b))[0];
  return { label: leaver?`Unpaid: ${ECON_STAFF[leaver].split(' ').pop()} leaves in ${econLoyal(leaver)}d`:'Unpaid: the Morshed drums slow',
    detail:`${ks.map(k=>ECON_STAFF[k]).join(', ')} went unpaid at dawn. Wages due: ${econWagesDue()} darics a day.`,
    fix:'Earn in the Pit (free), or sell surplus at the Market.', jump:()=>econJump(leaver||'morshed') }; } });
Alerts.define({ id:'econ-runway', tier:'warn', test:S=>{ if(!S.ledger) return null; const r=Ledger.runway(), net=Ledger.summary(7).perDay;
  if(r.coin>4 || net>=0 || S.day<4) return null;
  return { label:`Coin: ${r.coin} day${r.coin===1?'':'s'} left`, detail:`Upkeep is ${Econ.dailyBurn()} darics a day and the last week ran ${econFmt(net,'/day')}.`,
    fix:'Send a fit man to the Pit — honor bouts are free and never kill.', jump:()=>econJump('pit') }; } });
Alerts.define({ id:'econ-volunteer', tier:'info', test:S=>{ if(!Array.isArray(S.candidates)||!S.candidates.some(c=>c.volunteer)) return null;
  return { label:'A volunteer waits', detail:'Your gowd is short of fit men; a village strongman at the caravanserai asks only bread.', fix:'Sign him at the Caravanserai (free).', jump:()=>econJump('serai') }; } });
Alerts.define({ id:'econ-favor', tier:'info', test:S=>{ if(!S.favor||S.favor.satrap>B.econ.favorLow) return null;
  return { label:'The Satrap is displeased', detail:`Favor ${S.favor.satrap}: the next tax is 20% heavier.`, fix:'A gift from the Daftar warms him.', jump:()=>econJump('ledger') }; } });
