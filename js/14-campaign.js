'use strict';
/* ============================================================
   14-campaign — the Haft Khan (seven trials of the old road): the khan calendar, herald farmans,
   the Tumar panel, khan scrolls with a live readiness checklist, party picking, rewards, Yadegar
   relics, hall trophies, the Owlad judgement, Nazr vows, the Nowruz invitation and the graded
   lamps ending.  Owner: campaign workstream.  See docs/ARCHITECTURE.md and docs/SYSTEMS.md.
   Everything lives inside one closure; the outside world reaches it through the Campaign namespace.
   ============================================================ */
Object.assign(B, { campaign: {
  heraldLead: 5,              // days of notice before a window opens
  retryGap: 3,                // days between attempts after a lost trial
  lossWound: [5, 8],          // days a man carried off the road needs to mend
  xpWin: 120, xpLoss: 40,
  inviteFarr: B.finaleFameNeed || 60, inviteKhans: 4,   // Nowruz: Farr OR khans cleared
  vowFirst: 3, vowEvery: 8, vowFarr: 5, vowDarics: [30, 60],
  reckon: { grim: 0.85, favoured: 1.1, perCounter: 0.05 },
  skins: { max: 3, water: 5 },
  owlad: { guideFarr: 3, headFarr: 6 },
  lampCuts: [4, 8, 12],       // points needed for 2 / 3 / 4 lamps
  // windows (inclusive), party size [min,max], recommended party power (sum of fpow), purse, Farr
  khans: [
    { key:'lion',     start: 8, end:15, party:[1,1], rec: 30, purse:120, farr: 8 },
    { key:'thirst',   start:19, end:26, party:[1,2], rec: 40, purse:160, farr: 9 },
    { key:'azhdaha',  start:31, end:38, party:[2,2], rec: 80, purse:200, farr:10 },
    { key:'peri',     start:43, end:50, party:[2,2], rec: 92, purse:250, farr:11 },
    { key:'owlad',    start:55, end:62, party:[2,2], rec:104, purse:300, farr:12 },
    { key:'arzhang',  start:67, end:74, party:[3,3], rec:168, purse:350, farr:13 },
    { key:'whitediv', start:79, end:88, party:[3,3], rec:186, purse:400, farr:15 },
  ],
}});

(function(){
const CB = B.campaign;
const ORD = ['First','Second','Third','Fourth','Fifth','Sixth','Seventh'];
const DEF = {}; CB.khans.forEach((d,i)=>{ DEF[d.key]=Object.assign({num:i+1, ord:ORD[i]}, d); });

/* ---------------- words (all original prose) ---------------- */
const TXT = {
  lion: { name:'The Man-eater of the Reeds', short:'Reed Lion',
    legend:'Rostam slept among the reeds with his horse grazing close by. A lion came for the sleeper, and Rakhsh met it with hoof and tooth.',
    herald:'Word comes down the river road: a man-eater hunts the reed-beds, and the ferrymen will not cross.',
    tells:[
      '<b>Claw</b> — quick, light swipes about once a second. Steady harm, nothing more.',
      '<b>Pounce</b> — every third move it <b>crouches low and lashes its tail</b> for over a second, then leaps on your weakest man: a heavy blow that knocks him flat.',
      'A man with <b>Charkh 10+</b> usually sidesteps the pounce; a <b>bronze or better separ</b> braces it and leaves the lion dazed. Strike then.' ],
    relic:{ id:'lion', n:'Pelt of the Reed Lion', d:'+5% health for every man of the house in every fight.' },
    trophy:'a lion pelt on the dormitory wall' },
  thirst: { name:'The Red Sands', short:'Red Sands',
    legend:'The second road has no beast at all, only the sun. When the riders could walk no farther, a white ram crossed the dunes and led them to a spring.',
    herald:'A caravan master warns of the red waste beyond the passes: three days without a well, and something in the heat that wears a traveller\'s face.',
    tells:[
      '<b>Thirst</b> — after <b>20 seconds</b> on the sand every man bleeds health slowly and gets his wind back at half pace. High <b>Tab</b> slows it.',
      '<b>Mirage</b> — at two-thirds and one-third of its strength the Ghul <b>shimmers and splits in three</b>. Only the true one <b>casts a shadow</b>.',
      'Pack <b>water skins</b> before you leave (5 water each, up to 3): every skin holds the thirst off 15 seconds longer.' ],
    relic:{ id:'thirst', n:'The Ram\'s Horn', d:'The spring follows the house: +1 water every day.' },
    trophy:'the ram\'s horn over the kitchen' },
  azhdaha: { name:'The Azhdaha of the Pass', short:'Azhdaha',
    legend:'Twice the serpent rose out of the night and twice it was gone before the torches found it. The third time the pass was lit, and it died in the light.',
    herald:'Shepherds come down from the high pass with half their flocks and none of their dogs. Something coils in the rocks up there after dark.',
    tells:[
      'A <b>night fight</b> by torchlight. Its scales turn weak steel aside: <b>iron or better</b> bites.',
      '<b>Vanish</b> — it sinks into the dark, then a <b>ring of dust and cracking ground</b> marks where it will burst up. Get out of the ring.',
      '<b>Venom</b> — every third move it <b>rears up</b> and breathes a poison cone; afterwards its <b>belly is open</b> for a moment.' ],
    relic:{ id:'azhdaha', n:'Scale of the Azhdaha', d:'Every man of the house takes 1 less harm from each blow.' },
    trophy:'a dragon scale above the forge' },
  peri: { name:'The Peri-Witch\'s Feast', short:'Peri-Witch',
    legend:'A feast laid in an empty meadow, a tanbur, a voice too sweet for the road. When the Name of Yazdan was spoken over the cup, the fair face fell away from a hag.',
    herald:'Travellers speak of a banquet laid for no one in a green meadow off the road, and of a singer who asks each man his name.',
    tells:[
      '<b>Veiled</b> — while her <b>tanbur plays</b> she takes only half harm and slowly heals.',
      '<b>Song of Desire</b> — <b>notes arc toward one man</b> for a breath and a half; unless his heart (<b>Del</b>) holds, he turns on his ally for 6 seconds.',
      'A <b>Kamandgir\'s lasso</b>, or the Morshed\'s call <b>in the Name of Yazdan</b>, tears the veil away.' ],
    relic:{ id:'peri', n:'The Peri\'s Tanbur', d:'Its song sweetens the house: +1 Del for every man each fifth day.' },
    trophy:'the tanbur on the Morshed\'s sardam' },
  owlad: { name:'Owlad, Marchlord of Mazandaran', short:'Owlad',
    legend:'Owlad held the marches of Mazandaran with a lance and a hundred riders. Beaten, he was spared, and a spared man knows the roads.',
    herald:'Riders under a green banner have been turning merchants back at the marches of Mazandaran. Their lord, Owlad, lets it be known that he fears no house of strength.',
    tells:[
      '<b>Riders\' charge</b> — two horsemen gallop along a <b>line of dust</b>; a <b>separ braces</b> the charge, bare men are trampled.',
      '<b>Challenge</b> — Owlad calls out your strongest man; the others strike Owlad at half force until that duel is settled.',
      'Beaten, he <b>yields</b>, and what becomes of him is yours to decide.' ],
    relic:{ id:'guide', n:'Owlad, Guide of the Marches', d:'He knows the last road: at the Seventh Khan the White Div is found asleep.' },
    relicHead:{ id:'pennant', n:'Owlad\'s Banner', d:'The crowd remembers the blade: +1 Farr for every Games won.' },
    trophy:'Owlad\'s banner by the gate' },
  arzhang: { name:'Arzhang Div at the Fortress Gate', short:'Arzhang Div',
    legend:'Arzhang Div kept the gate of the div-fortress. A war-cry out of Sistan, a single blow, and the gate had no keeper.',
    herald:'Smoke rises over the div-fortress on the Mazandaran road. Its keeper, Arzhang, has begun to raid the villages below.',
    tells:[
      '<b>Fear roar</b> — he <b>beats his chest</b>, then a red ring rolls out: men with <b>Del under 12</b> flee for a moment. Lion-Hearts stand.',
      '<b>Noon</b> — for 10 seconds of every 30 the sun stands high: the div is slowed and takes more harm.',
      '<b>Div-lings</b> join the fight as he weakens. Cut them down before they swarm.' ],
    relic:{ id:'arzhang', n:'Arzhang\'s Helm', d:'No roar frightens the house, and your Nowruz champion strikes 15% harder.' },
    trophy:'Arzhang\'s helm above the Hakim\'s door' },
  whitediv: { name:'The White Div in his Cave', short:'White Div',
    legend:'In a cave at the end of the seventh road sleeps the White Div, who blinded a king and his army with hail and stone. Only his blood can give them back their sight.',
    herald:'The last road opens in the dead of winter. At its end, in a cave above the snow line, the White Div waits for whoever is left.',
    tells:[
      '<b>Club slam</b> (a circle on the ground) and <b>sweep</b> (an arc in front of him). Step out of the marks.',
      '<b>The Storm</b> — at two-thirds, sight shrinks and <b>boulders fall where shadows gather</b>. Flame of Atar or Mithra\'s Eye keeps the eye clear.',
      'Below a third he <b>rages</b>: faster, with shorter warnings. With <b>Owlad as guide</b> you find him asleep.' ],
    relic:{ id:'whitediv', n:'Horns of the White Div', d:'+10% on every purse the house wins from here on.' },
    trophy:'the White Div\'s horns over the sardam' },
};

/* ---------------- state ---------------- */
function fresh(){
  const khans={}; for(const d of CB.khans) khans[d.key]={won:0,tries:0,last:0,herald:0,opened:0,lastCall:0,missed:0};
  return { v:1, khans, owlad:null, owladPending:false, active:null,
    vow:null, vowOffer:null, vowOfferDay:0, vowsKept:0, vowsBroken:0,
    pitWins:0, gamesWins:0, khanWins:0, finaleR1:false,
    invited:false, inviteSent:false, warn60:false, warn80:false, trophyDay:{} };
}
function cs(){ if(!S) return null; if(!S.campaign||typeof S.campaign!=='object') S.campaign=fresh(); return S.campaign; }
function migrate(){
  const cp=cs(), base=fresh();
  for(const k in base) if(cp[k]===undefined) cp[k]=base[k];
  if(!cp.khans||typeof cp.khans!=='object') cp.khans={};
  for(const d of CB.khans){
    const st=cp.khans[d.key]=Object.assign({}, base.khans[d.key], cp.khans[d.key]||{});
    // an old save joins the campaign mid-year: windows already open still get their summons at the next
    // dawn, but windows that are gone are marked quietly (no retroactive heralds or "passed" letters)
    if(S.day>=d.start && !st.herald) st.herald=S.day;
    if(S.day>d.end){ if(!st.opened) st.opened=S.day; if(!st.missed && !st.won){ st.missed=S.day; st.lastCall=S.day; } }
  }
  if(cp.vowOffer) cp.vowOffer.shown=false;
  if(cp.inviteSent) cp.invited=true;
  cp.active=null;
  if(!cp.trophyDay||typeof cp.trophyDay!=='object') cp.trophyDay={};
}
HOOKS.newGame.push(()=>{ S.campaign=fresh(); });
HOOKS.load.push(()=>{ migrate(); });

/* ---------------- small helpers ---------------- */
const alive=()=>S.roster.filter(f=>!f.dead);
const hung=k=>(S.blessings||[]).includes(k);
const anyP=(p,fn)=>p.some(fn);
const allP=(p,fn)=>p.length>0&&p.every(fn);
const HP90=f=>f.hp>=maxHp(f)*0.9;
const hasShield=f=>B.classes[f.cls]&&B.classes[f.cls].shield&&f.gear.shield>=2;
function rankIdx(f){ try{ const r=Prog.rankOf(f); return (r&&r.idx)||0; }catch(e){ return 0; } }
function rankName(i){ return ['Nowcheh','Nowkhasteh','Pishkesvat','Miandar','Saheb-e Taj'][i]||''; }
function houseRank(){ try{ const r=Econ.houseRank(); return r&&typeof r.idx==='number'? r : {idx:0,name:'Unknown'}; }catch(e){ return {idx:0,name:'Unknown'}; } }
function farman(o){ try{ Alerts.farman(o); }catch(e){ console.error('campaign farman:', e); } }
function journal(t,tier){ try{ Alerts.journal(t,tier||'info'); }catch(e){ console.error('campaign journal:', e); } }
function sfx(n){ try{ AU.sfx(n); }catch(e){} }
function cleared(){ const cp=cs(); return cp? CB.khans.filter(d=>cp.khans[d.key]&&cp.khans[d.key].won).length : 0; }
// the invitation is a promise: once the house has earned it (and the heralds have said so), a later
// fall in Farr does not take it back. cp.invited latches the moment the condition is met; cp.inviteSent
// marks that the gold-sealed letter has gone out (at the next dawn).
function invited(){
  if(!S) return false;
  const cp=cs();
  if(cp && (cp.invited||cp.inviteSent)) return true;
  const ok=S.farr>=CB.inviteFarr || cleared()>=CB.inviteKhans;
  if(ok && cp) cp.invited=true;
  return ok;
}
function khanKeyOf(cfg){
  if(!cfg) return null;
  for(const k of [cfg.khan, cfg.khanKey, cfg.key, cfg.boss, cfg.bossKey]) if(typeof k==='string'&&DEF[k]) return k;
  const cp=cs(); return cp&&cp.active&&DEF[cp.active.key]? cp.active.key : null;
}
function statusOf(key){
  const d=DEF[key], st=cs().khans[key], day=S.day;
  if(st.won) return 'won';
  if(day>d.end) return 'missed';
  if(day>=d.start) return (st.last && day<st.last+CB.retryGap)? 'rest' : 'open';
  if(day>=d.start-CB.heraldLead) return 'soon';
  return 'sealed';
}
function statusLabel(key){
  const d=DEF[key], st=cs().khans[key], s=statusOf(key);
  if(s==='won') return 'cleared, day '+st.won;
  if(s==='missed') return 'the road passed by';
  if(s==='open'){ const left=d.end-S.day; return left? 'OPEN · '+left+' day'+(left>1?'s':'')+' left' : 'OPEN · last day'; }
  if(s==='rest') return 'men resting · again day '+(st.last+CB.retryGap);
  if(s==='soon') return 'opens on day '+d.start;
  return 'sealed until day '+d.start;
}
function avail(key){
  const d=DEF[key], st=cs().khans[key], day=S.day;
  if(st.won) return {ok:false, why:'The '+d.ord+' Khan was cleared on day '+st.won+'.'};
  if(day<d.start) return {ok:false, why:'The road opens on day '+d.start+'. Read on and prepare.'};
  if(day>d.end) return {ok:false, why:'The window closed after day '+d.end+'.'};
  if(st.last && day<st.last+CB.retryGap) return {ok:false, why:'Your men are still mending from the last attempt: go again from day '+(st.last+CB.retryGap)+'.'};
  return {ok:true, why:''};
}
function relicOf(key){
  const T=TXT[key]; if(key==='owlad'){ const o=cs().owlad; return o==='head'? T.relicHead : T.relic; }
  return T.relic;
}
function hasRelic(id){
  const cp=cs(); if(!cp) return false;
  if(id==='guide'||id==='owlad') return cp.owlad==='guide';
  if(id==='pennant') return cp.owlad==='head';
  return !!(cp.khans[id]&&cp.khans[id].won);
}
function relicsOwned(){
  const cp=cs(), out=[];
  for(const d of CB.khans){ if(!cp.khans[d.key].won) continue;
    if(d.key==='owlad'){ if(cp.owlad) out.push(Object.assign({khan:d.key, art:'pennant', v:cp.owlad}, relicOf('owlad')));
      else out.push({khan:'owlad', art:'pennant', v:'guide', id:'owlad-pending', n:'Owlad awaits your judgement', d:'He kneels in your yard. Decide his fate.'}); }
    else out.push(Object.assign({khan:d.key, art:d.key}, TXT[d.key].relic));
  }
  return out;
}

/* ---------------- the readiness checklist (live) ---------------- */
const CHECKS = {
  lion:(p)=>[
    {l:'Charkh 10 or more: he can read the pounce', ok:anyP(p,f=>f.stats.charkh>=10)},
    {l:'A separ of bronze or better: braces the pounce', ok:anyP(p,hasShield)},
    {l:'Rested: nine-tenths health or more', ok:allP(p,HP90)} ],
  thirst:(p,sk)=>[
    {l:'Water skins packed ('+sk+' of '+CB.skins.max+')', ok: sk>=2? true : sk===1? null : false},
    {l:'Tab 10 or more for every man: endurance slows the thirst', ok:allP(p,f=>f.stats.tab>=10)},
    {l:'A second man to share the road', ok:p.length>=2} ],
  azhdaha:(p)=>[
    {l:'A weapon of iron or better: pierces the scale', ok:anyP(p,f=>f.gear.weapon>=3)},
    {l:'Flame of Atar hung: torchlight for the dark pass', ok:hung('atar')},
    {l:'A Kamandgir in the party: ropes it out of the dark', ok:anyP(p,f=>f.cls==='kamandgir')} ],
  peri:(p)=>[
    {l:'A Kamandgir in the party: the lasso tears the veil', ok:anyP(p,f=>f.cls==='kamandgir')},
    {l:'Del 12 or more for every man: hearts that resist her song', ok:allP(p,f=>f.stats.del>=12)},
    {l:'The Morshed at level 3: a third call in the fight', ok:!!(S.staff.morshed&&S.staff.morshed.hired&&S.staff.morshed.lvl>=3)} ],
  owlad:(p)=>[
    {l:'A separ of bronze or better: braces the riders\' charge', ok:anyP(p,hasShield)},
    {l:'A jowshan of bronze or better on every man', ok:allP(p,f=>f.gear.chest>=2)},
    {l:'Rested: nine-tenths health or more', ok:allP(p,HP90)} ],
  arzhang:(p)=>[
    {l:'Every man fearless: Del 12+ or a Lion-Heart', ok:allP(p,f=>f.stats.del>=12||f.traits.includes('lionheart'))},
    {l:'A Do-Tigh or Kamandgir to cut down the div-lings', ok:anyP(p,f=>f.cls!=='pahlevan')},
    {l:'Three men at nine-tenths health', ok:p.length>=3&&allP(p,HP90)} ],
  whitediv:(p)=>[
    {l:'Owlad rides as your guide: the Div is found asleep', ok:cs().owlad==='guide'},
    {l:'Flame of Atar or Mithra\'s Eye hung: sight in the storm', ok:hung('atar')||hung('mithra')},
    {l:'Two or more tilism hanging in the house', ok:(S.blessings||[]).length>=2},
    {l:'Three men at nine-tenths health', ok:p.length>=3&&allP(p,HP90)} ],
};
function reckon(key, party, skins){
  const d=DEF[key]; const checks=CHECKS[key](party, skins||0);
  if(!checks.some(c=>/health/.test(c.l))) checks.push({l:'Rested: nine-tenths health or more', ok:allP(party,HP90)});   // every trial: rest first
  // a hurt man is worth less on the road: the reckoning weighs health, not just strength
  const pow=Math.round(party.reduce((s,f)=>s+fpow(f)*(0.55+0.45*clamp(f.hp/maxHp(f),0,1)),0));
  const counters=checks.filter(c=>c.ok===true).length;
  const ratio=d.rec? pow/d.rec + counters*CB.reckon.perCounter : 0;
  const verdict = !party.length? {k:'none', t:'No party chosen'} : ratio<CB.reckon.grim? {k:'grim', t:'Grim'} : ratio<CB.reckon.favoured? {k:'even', t:'Even'} : {k:'fav', t:'Favoured'};
  return {checks, pow, rec:d.rec, ratio, verdict};
}

/* ---------------- party picking ---------------- */
function candidates(){ return S.roster.filter(fit).sort((a,b)=>fpow(b)-fpow(a)); }
function maxSkins(){ return Math.min(CB.skins.max, Math.floor((S.water||0)/CB.skins.water)); }
function initPick(key){
  const d=DEF[key]; let pk=RT.campPick;
  if(!pk||pk.key!==key){ pk=RT.campPick={key, ids:candidates().slice(0,d.party[1]).map(f=>f.id), skins:key==='thirst'?Math.min(2,maxSkins()):0}; }
  pk.ids=pk.ids.filter(id=>{ const f=S.roster.find(x=>x.id===id); return f&&fit(f); });
  pk.skins=clamp(pk.skins||0,0,maxSkins());
  return pk;
}
function pickParty(pk){ return pk.ids.map(id=>S.roster.find(f=>f.id===id)).filter(Boolean); }

/* ---------------- the khan scroll (modal) ---------------- */
function scrollHTML(key){
  const d=DEF[key], T=TXT[key], pk=initPick(key), party=pickParty(pk);
  const a=avail(key), rk=reckon(key, party, pk.skins), st=statusOf(key);
  const need=d.party[0]===d.party[1]? String(d.party[0]) : d.party[0]+'–'+d.party[1];
  const sizeOk=party.length>=d.party[0]&&party.length<=d.party[1];
  const relic=relicOf(key);
  const pct=clamp(Math.round(rk.ratio/1.4*100),0,100);
  const cands=S.roster.filter(f=>!f.dead);
  const partyBtns=cands.map(f=>{ const ok=fit(f), on=pk.ids.includes(f.id);
    const why=!ok? (f.wound>0?'wounded '+f.wound+'d':(f.benched>S.day?'resting':'too hurt')) : '';
    return `<button class="pixbtn small ${on?'gold':''}" data-a="camppick" data-fid="${f.id}" ${ok?'':'disabled'} title="${esc(B.classes[f.cls].n)} · power ${Math.round(fpow(f))}">${esc(f.name)} <span class="muted">${B.classes[f.cls].n} · ${Math.round(fpow(f))}${why?' · '+why:''}</span></button>`; }).join('')
    || '<span class="muted">No men in the house.</span>';
  const canGo=a.ok&&sizeOk&&party.length>0;
  const blocker=!a.ok? a.why : !party.length? 'Choose who walks the road.' : !sizeOk? 'This trial takes a party of '+need+'.' : '';
  // .choices comes first in the DOM (autopilots and keyboard users reach the decision first) but the
  // stylesheet orders it last on screen, under the party picker
  return `<div class="khanscroll" data-k="${key}">
  <h2>The ${d.ord} Khan — ${esc(T.name)}</h2>
  <div class="choices ks-go">
    <button class="pixbtn gold" data-a="campgo" ${canGo?'':'disabled'}>Attempt the trial${canGo?' with '+party.map(f=>esc(f.name)).join(' & '):''}</button>
    <button class="pixbtn" data-a="camplater">${st==='open'?'Not yet — the window stays open until day '+d.end:'Close the scroll'}</button>
  </div>
  <div class="ks-head">
    <div class="ks-port st-${st}"><canvas data-camp="port" data-k="${key}" width="96" height="80"></canvas></div>
    <div class="ks-leg">
      <div class="ks-legend">“${esc(T.legend)}”</div>
      <div class="muted">Days ${d.start}–${d.end} · party of ${need} · purse ${d.purse}d · Farr +${d.farr} · +${CB.xpWin} xp each</div>
      <div class="muted">Yadegar: <b>${esc(relic.n)}</b> — ${esc(relic.d)}</div>
      <div class="ks-status st-${st}">${esc(statusLabel(key))}</div>
    </div>
  </div>
  <h3>What it does</h3>
  <ul class="ks-tells">${T.tells.map(t=>`<li>${t}</li>`).join('')}</ul>
  <h3>Readiness</h3>
  <ul class="ks-check">${rk.checks.map(c=>`<li class="${c.ok===true?'ok':c.ok===false?'no':'na'}"><b>${c.ok===true?'✓':c.ok===false?'✗':'–'}</b> ${esc(c.l)}</li>`).join('')}</ul>
  <div class="ks-reck v-${rk.verdict.k}"><span>Morshed's reckoning: your party <b>${rk.pow}</b> · the road asks <b>${rk.rec}</b></span>
    <span class="ks-bar"><i style="width:${pct}%"></i><em style="left:${Math.round(100/1.4)}%"></em></span><b class="ks-verdict">${rk.verdict.t}</b></div>
  <h3>The party <span class="muted">${party.length} chosen · takes ${need}</span></h3>
  <div class="ks-party">${partyBtns}</div>
  ${key==='thirst'?`<div class="ks-skins">Water skins:
    <button class="pixbtn small" data-a="campskin" data-v="-1" ${pk.skins<=0?'disabled':''}>−</button>
    <b>${pk.skins}</b>
    <button class="pixbtn small" data-a="campskin" data-v="1" ${pk.skins>=maxSkins()?'disabled':''}>+</button>
    <span class="muted">${pk.skins*CB.skins.water} water from your ${Math.floor(S.water)} · each skin keeps thirst off 15 s longer</span></div>`:''}
  ${blocker?`<div class="ks-block">${esc(blocker)}</div>`:''}
  </div>`;
}
function scrollShowing(){ const m=$('modal'); return !$('modalwrap').hidden && m && m.querySelector('.khanscroll'); }
function openScroll(key){
  if(!S||!DEF[key]) return;
  if(RT.mode!=='ludus'||RT.fight){ RT.campScrollWant=key; return; }
  if(RT.modal){ if(scrollShowing()) return renderScroll(key); RT.campScrollWant=key; return; }
  sfx('parchment');
  openModal(scrollHTML(key));
  wire($('modal'));
  firstTipSafe('khanscroll','This is a khan scroll. "What it does" names each warning sign the beast gives before it strikes. Tick off the readiness list, pick the party, then Attempt, or come back any day while the window is open.');
}
function renderScroll(key){
  const el=scrollShowing(); if(!el) return;
  key=key||el.dataset.k; const m=$('modal'); const top=m.scrollTop;
  m.innerHTML=scrollHTML(key); m.scrollTop=top; wire(m);
}
function firstTipSafe(k,msg,target){ try{ if(typeof firstTip==='function') firstTip(k,msg,target); }catch(e){} }

/* ---------------- attempting a khan ---------------- */
function attempt(key, party, skins, force){
  const d=DEF[key]; if(!d||!S) return false;
  party=(party||[]).filter(f=>f&&!f.dead);
  if(!force){
    if(!avail(key).ok) return false;
    if(party.length<d.party[0]||party.length>d.party[1]||!party.every(fit)) return false;
  }
  if(!party.length) return false;
  skins = key==='thirst'? clamp(skins|0,0,maxSkins()) : 0;
  const cp=cs();
  const opts={ purse:d.purse, difficulty:S.diff, lethal:S.diff==='legend', waterSkins:skins,
    khan:key, num:d.num, guide:cp.owlad==='guide', relics:relicsOwned().map(r=>r.id).filter(id=>!/-pending$/.test(id)) };
  if(RT.modal) closeModal();
  if(RT.panel) closePanel();
  let ok=false;
  try{ ok=!!Bosses.start(key, party, opts); }catch(e){ console.error('Bosses.start('+key+'):', e&&e.stack||e); ok=false; }
  if(!ok){
    farman({tier:'warn', title:'The trial cannot begin yet', body:'The road to the '+d.ord+' Khan is not ready to be walked. The Morshed says to wait for better word from the road.'});
    return false;
  }
  const st=cp.khans[key]; st.tries++; st.last=S.day;
  cp.active={key, ids:party.map(f=>f.id), day:S.day, skins};
  if(skins) S.water=Math.max(0,S.water-skins*CB.skins.water);
  journal(`The ${d.ord} Khan: ${party.map(f=>f.name).join(' & ')} set out against ${TXT[key].name}${skins?' with '+skins+' water skin'+(skins>1?'s':''):''}.`,'info');
  return true;
}
function startBossFight(key){
  if(!S||!DEF[key]) return false;
  const d=DEF[key];
  let party=candidates().slice(0,d.party[1]);
  if(party.length<d.party[0]) party=alive().sort((a,b)=>fpow(b)-fpow(a)).slice(0,d.party[1]);
  if(!party.length) return false;
  return attempt(key, party, key==='thirst'?maxSkins():0, true);
}

/* ---------------- fight hooks: fallen men, rewards, relic effects ---------------- */
HOOKS.fightStart.push(F=>{ if(F&&F.cfg&&F.cfg.kind==='finale'&&!F.music) F.music='boss'; });
HOOKS.combatantInit.push((c,f,side)=>{
  if(side!=='L'||!S||!S.campaign) return;
  // the pelt is extra hide for the bout only: remembered on the combatant and taken off again when the
  // fight ends (below), so it is never written back to the man as free healing
  if(hasRelic('lion')){ const add=Math.round(c.maxhp*0.05); c.maxhp+=add; c.hp=Math.min(c.maxhp, c.hp+add); c.campPelt=add; }
  if(hasRelic('arzhang')) c.fearless=true;
});
HOOKS.fightEnd.push(F=>{
  if(!F||!Array.isArray(F.all)) return;
  for(const c of F.all){
    const add=c.campPelt; if(!add) continue;
    c.campPelt=0; c.maxhp=Math.max(1,c.maxhp-add);
    if(c.hp>0) c.hp=Math.max(1,c.hp-add);     // a man still standing keeps at least 1; a fallen man stays fallen
  }
});
HOOKS.modifyHit.push(hc=>{
  if(!S||!S.campaign||!hc||!hc.t||!hc.a) return;
  if(hc.t.side==='L' && hasRelic('azhdaha')) hc.armor=(hc.armor||0)+1;
  if(hc.a.side==='L' && hasRelic('arzhang') && hc.F&&hc.F.cfg&&hc.F.cfg.kind==='finale') hc.dmg*=1.15;
});
HOOKS.fightEnd.push((F, won)=>{
  if(!S||!F||!F.cfg||F.cfg.kind!=='khan') return;
  const key=khanKeyOf(F.cfg); if(!key) return;
  F.campKhan=key;
  // men who fell on the road are carried out wounded (deaths only on Legend, where the fight is lethal).
  // A fallen man leaves the fight as one who yielded — never as a corpse, and never as a victor even when
  // the rest of the party wins — so the core books him as it books any man who yielded (a loss, −1 Del)
  // and khanResult gives him the road's own wound in place of the core's.
  const lethal = F.cfg.lethal!=null? !!F.cfg.lethal : S.diff==='legend';
  let fell=false;
  for(const c of F.all){
    if(c.side!=='L') continue;
    if(c.dead && lethal) continue;
    if(c.dead||c.yielded||c.hp<=0){ c.campFell=true; c.dead=false; c.yielded=true; c.kneel=true; c.hp=Math.max(0,c.hp); fell=true; }
  }
  if(fell) F.cfg.woundChance=0;     // no second, random wound from the core: the road's 5–8 days are the wound
});
// the core's "X yielded…" line for a man the road carried off (khanResult writes his own line instead)
function dropYieldLine(lines, f){
  const head=`<b>${esc(f.name)}</b> yielded`;
  for(let i=lines.length-1;i>=0;i--) if(typeof lines[i]==='string' && lines[i].startsWith(head)) lines.splice(i,1);
}
HOOKS.fightResult.push((F, lines, won)=>{
  if(!S||!F||!F.cfg) return;
  if(!Array.isArray(lines)) lines=[];
  const cp=cs(), kind=F.cfg.kind;
  for(const c of F.all){ if(c.side==='L'&&c.f&&!c.f.dead&&c.f.hp>maxHp(c.f)) c.f.hp=maxHp(c.f); }
  if(won&&kind==='pit') cp.pitWins++;
  if(won&&kind==='games') cp.gamesWins++;
  if(won&&kind==='finale'&&F.cfg.round===1) cp.finaleR1=true;
  if(won&&kind!=='khan'){
    if(hasRelic('whitediv') && F.gold>0){ const extra=Math.max(1,Math.round(F.gold*0.10));
      try{ Econ.earn(kind==='games'?'games':kind==='pit'?'pit':kind==='exhibition'?'exhibition':'events', extra, 'Horns of the White Div'); }catch(e){ console.error(e); }
      F.gold+=extra; lines.push(`The White Div's horns: +${extra} darics.`); }
    if(hasRelic('pennant') && kind==='games'){ S.farr+=1; lines.push('Owlad\'s banner stirs the stands: Farr +1.'); }
  }
  if(kind==='khan' && !F.campDone){ F.campDone=true; try{ khanResult(F, lines, won); }catch(e){ console.error('campaign khanResult:', e&&e.stack||e); } }
  vowCheck();
});
function khanResult(F, lines, won){
  const key=F.campKhan||khanKeyOf(F.cfg); const d=DEF[key]; if(!d) return;
  const cp=cs(), st=cp.khans[key], T=TXT[key];
  cp.active=null;
  const mine=F.all.filter(c=>c.side==='L'&&c.f);
  let fell=0;
  for(const c of mine){ const f=c.f; if(f.dead||!c.campFell) continue;
    fell++;
    // the core already booked him as one who yielded (a loss, −1 Del); the road adds its wound and its words
    f.wound=Math.max(f.wound||0, RI(CB.lossWound[0],CB.lossWound[1]));
    f.hp=clamp(Math.round(f.hp),6,maxHp(f));
    dropYieldLine(lines, f);
    lines.push(`<b>${esc(f.name)}</b> is carried off the road (${f.wound} days to mend).`);
  }
  for(const c of mine){ if(!c.f.dead){ try{ Prog.awardXP(c.f, won&&!c.campFell?CB.xpWin:CB.xpLoss, 'khan'); }catch(e){ console.error(e); } } }
  if(won){
    st.won=S.day; cp.khanWins++; S.farr+=d.farr; cp.trophyDay[key]=S.day;
    for(const c of mine){ const f=c.f; if(f.dead) continue; if(!Array.isArray(f.khans)) f.khans=[]; if(!f.khans.includes(key)) f.khans.push(key); }
    lines.push(`<b>The ${d.ord} Khan is won!</b> Farr +${d.farr} · +${CB.xpWin} xp for each man ${fell?`still standing, +${CB.xpLoss} for the fallen`:'of the party'}.`);
    if(key==='owlad'){ cp.owladPending=true; lines.push('Owlad kneels in the dust of his own road. His fate waits for you at home.'); }
    else lines.push(`Yadegar: <b>${esc(T.relic.n)}</b> — ${esc(T.relic.d)}`);
    lines.push(`A trophy for the hall: ${esc(T.trophy)}.`);
    const rel=key==='owlad'? null : T.relic;
    farman({tier:'info', title:`The ${d.ord} Khan is won`, body:`${T.name} is beaten. ${rel?'Yadegar: '+rel.n+' — '+rel.d:'Owlad awaits your judgement.'}`, jump:()=>openTumar()});
    sfx('fanfare');
  } else {
    const retry=S.day+CB.retryGap;
    lines.push(retry<=d.end? `The trial is lost, but the road stays open until day ${d.end}: the party may try again from day ${retry}.`
      : `The trial is lost, and the window closes after day ${d.end}, too soon for another attempt.`);
    journal(`The ${d.ord} Khan: the party was beaten back by ${T.name}.`,'warn');
  }
}

/* ---------------- the Owlad judgement ---------------- */
function openOwladChoice(){
  const cp=cs(); if(!cp.owladPending) return;
  openModal(`<h2>Owlad on his knees</h2>
  <div class="story">The Marchlord of Mazandaran kneels in your yard with his hands bound and his green banner furled across his knees. He knows every pass between here and the White Div's cave, and he knows that you know it. The whole quarter has come to the gate to watch.</div>
  <div class="choices">
    <button class="pixbtn gold" data-a="campowlad" data-v="guide">Spare him, and make him your guide <span class="muted">(+${CB.owlad.guideFarr} Farr · javanmardi · at the Seventh Khan the White Div is found asleep)</span></button>
    <button class="pixbtn red" data-a="campowlad" data-v="head">Take his head <span class="muted">(+${CB.owlad.headFarr} Farr · the crowd roars · the city will remember the blade, not the mercy)</span></button>
  </div>`);
}
function judgeOwlad(v){
  const cp=cs(); if(!cp.owladPending) return;
  cp.owladPending=false; closeModal();
  if(v==='head'){
    cp.owlad='head'; S.farr+=CB.owlad.headFarr; S.killsOrdered=(S.killsOrdered||0)+1; sfx('boom');
    farman({tier:'info', title:'Owlad\'s head on a lance', body:'The crowd at the gate howls its approval. Owlad\'s banner hangs by your door now: +1 Farr for every Games won. The old men in the square say nothing, which is its own kind of saying.', jump:()=>openTumar()});
  } else {
    cp.owlad='guide'; S.farr+=CB.owlad.guideFarr; S.mercies=(S.mercies||0)+1; sfx('zang');
    farman({tier:'info', title:'Owlad rides with the house', body:'Unbound, Owlad swears on salt and bread to guide your men by the hidden paths. At the Seventh Khan, he promises, they will find the White Div asleep.', jump:()=>openTumar()});
  }
  if(typeof syncBars==='function') syncBars();
  save();
}

/* ---------------- Nazr vows ---------------- */
function countHelm(t){ return alive().filter(f=>f.gear.helmet>=t).length; }
function statSum(f){ return f.stats.zur+f.stats.tab+f.stats.charkh+f.stats.fan; }
function mapBy(fn){ const m={}; for(const f of alive()) m[f.id]=fn(f); return m; }
function buildSum(){ const b=S.build; if(!b||typeof b!=='object') return 0; let s=0;
  for(const k in b){ const v=b[k]; if(typeof v==='number') s+=v; else if(v&&typeof v==='object') s+=(+v.tier||+v.lvl||+v.level||0); } return s; }
function progReal(){ return S.roster.some(f=>typeof f.xp==='number'||typeof f.lvl==='number'||typeof f.level==='number'); }
function khanNear(){ return CB.khans.find(d=>!cs().khans[d.key].won && S.day<=d.end && d.start<=S.day+CB.vowEvery-2); }
const VOWS = {
  pit3:{ t:'Win three pit fights', d:'Three wins in the pit before the next vow.', need:3, w:3,
    base:()=>({n:cs().pitWins}), prog:v=>cs().pitWins-v.base.n },
  games:{ t:'Win the coming Games', d:'Take the purse at the next Games.', need:1, w:2,
    avail:()=>!!S.nextGamesDay && S.nextGamesDay-S.day<=6, base:()=>({n:cs().gamesWins}), prog:v=>cs().gamesWins-v.base.n },
  helm3:{ t:'Forge a helm of iron', d:'Raise any man\'s kolah-khud to iron or better.', need:1, w:2,
    avail:()=>alive().some(f=>f.gear.helmet<3), base:()=>({n:countHelm(3)}), prog:v=>countHelm(3)-v.base.n },
  gild:{ t:'Gild a helm', d:'Have Ahangar Kaveh gild one helm.', need:1, w:2,
    avail:()=>S.day>=20 && alive().some(f=>f.gear.helmet===3), base:()=>({n:countHelm(4)}), prog:v=>countHelm(4)-v.base.n },
  rank:{ t:'Raise a man one rank', d:'Lift any man a rung on the zurkhaneh ladder.', need:1, w:2,
    avail:()=>progReal(), base:()=>({m:mapBy(rankIdx)}), prog:v=>alive().filter(f=>v.base.m[f.id]!=null&&rankIdx(f)>v.base.m[f.id]).length },
  hakim:{ t:'Bring the Hakim into the house', d:'Hire Hakim Borzuyeh at his tent.', need:1, w:3,
    avail:()=>!S.staff.hakim.hired, base:()=>({}), prog:()=>S.staff.hakim.hired?1:0 },
  kaveh:{ t:'Bring Ahangar Kaveh to the forge', d:'Hire the smith who can gild steel.', need:1, w:2,
    avail:()=>!S.staff.kaveh.hired && S.day>=9, base:()=>({}), prog:()=>S.staff.kaveh.hired?1:0 },
  ashpaz:{ t:'Bring the Ashpaz to the kitchen', d:'Hire Ashpaz Golbahar.', need:1, w:1,
    avail:()=>!S.staff.ashpaz.hired, base:()=>({}), prog:()=>S.staff.ashpaz.hired?1:0 },
  mercy2:{ t:'Show mercy twice', d:'Spare two beaten men who beg for aman.', need:2, w:1,
    avail:()=>S.day>=10, base:()=>({n:S.mercies||0}), prog:v=>(S.mercies||0)-v.base.n },
  build:{ t:'Finish a building', d:'Complete a new tier of any building of the house.', need:1, w:2,
    avail:()=>!!S.build&&typeof S.build==='object', base:()=>({n:buildSum()}), prog:v=>buildSum()-v.base.n },
  tilism:{ t:'Buy a new tilism', d:'Carry a new tilism home from the fire temple.', need:1, w:1,
    avail:()=>(S.owned||[]).length<Object.keys(C.blessings).length, base:()=>({n:(S.owned||[]).length}), prog:v=>(S.owned||[]).length-v.base.n },
  recruit:{ t:'Welcome a new man', d:'Sign a new fighter to the house.', need:1, w:2,
    avail:()=>alive().length<B.rosterCap, base:()=>({ids:S.roster.map(f=>f.id)}), prog:v=>S.roster.filter(f=>!f.dead&&!v.base.ids.includes(f.id)).length },
  drill:{ t:'Drill a man two points higher', d:'Any one man gains two points across Zur, Tab, Charkh and Fan.', need:2, w:2,
    base:()=>({m:mapBy(statSum)}), prog:v=>Math.floor(Math.max(0,...alive().map(f=>v.base.m[f.id]!=null? statSum(f)-v.base.m[f.id] : 0))) },
  khan:{ t:'Clear the Khan on the road', d:'Win the trial of the Haft Khan that is open or opening.', need:1, w:4,
    avail:()=>!!khanNear(), base:()=>({n:cs().khanWins}), prog:v=>cs().khanWins-v.base.n },
  stores:{ t:'Keep the jars full', d:'At six dawns in a row, 10 or more food and 10 or more water in store.', need:6, w:2, kind:'keep',
    test:()=>S.food>=10&&S.water>=10 },
};
function pickVows(){
  const pool=[]; for(const id in VOWS){ const v=VOWS[id]; let ok=true; try{ ok=!v.avail||v.avail(); }catch(e){ ok=false; } if(ok) pool.push(id); }
  const out=[];
  while(out.length<3 && pool.length){
    const tot=pool.reduce((s,id)=>s+(VOWS[id].w||1),0); let r=R()*tot, i=0;
    for(;i<pool.length;i++){ r-=(VOWS[pool[i]].w||1); if(r<=0) break; }
    i=Math.min(i,pool.length-1); out.push(pool[i]); pool.splice(i,1);
  }
  return out;
}
function vowInfo(){
  const cp=cs(); const v=cp&&cp.vow; if(!v) return null; const def=VOWS[v.id]; if(!def) return null;
  let p=v.prog||0; if(def.kind!=='keep'){ try{ p=clamp(def.prog(v),0,def.need); }catch(e){ p=0; } }
  return {id:v.id, t:def.t, d:def.d, prog:p, need:def.need, until:v.until, last:vowLastDay(v.until), day:v.day};
}
// a vow sworn on day d breaks at the dawn of d+8 (the next offer), so the last day to keep it is d+7:
// eight full days counting the day it is sworn. Player text always names that last day.
function vowLastDay(until){ return until-1; }
function openVowOffer(){
  const cp=cs(), off=cp.vowOffer; if(!off) return;
  off.shown=true;
  const ids=off.ids.filter(id=>VOWS[id]);
  if(!ids.length){ cp.vowOffer=null; return; }
  openModal(`<h2>A Nazr — the house makes a vow</h2>
  <div class="story">When the zang has rung, the Morshed asks what the house will promise before the fire. Keep the vow by the end of day ${vowLastDay(off.day+CB.vowEvery)} and the city hears of it: <b>+${CB.vowFarr} Farr</b>, a purse of <b>${CB.vowDarics[0]}–${CB.vowDarics[1]} darics</b>, and <b>+1 Del</b> for every man. Break it, and only the men's hearts suffer (−1 Del).</div>
  <div class="choices">${ids.map(id=>`<button class="pixbtn" data-a="campvow" data-v="${id}"><b>${esc(VOWS[id].t)}</b> <span class="muted">— ${esc(VOWS[id].d)}</span></button>`).join('')}
    <button class="pixbtn dark" data-a="campvow" data-v="">Swear nothing this time</button></div>`);
}
function swearVow(id){
  const cp=cs(), off=cp.vowOffer; cp.vowOffer=null; closeModal();
  if(!id||!VOWS[id]){ journal('No Nazr sworn this time.','info'); return; }
  const def=VOWS[id], day=off?off.day:S.day;
  let base={}; try{ base=def.base? def.base() : {}; }catch(e){ base={}; }
  cp.vow={id, day, until:day+CB.vowEvery, base, prog:0};
  journal(`Nazr sworn before the fire: ${def.t} (by the end of day ${vowLastDay(cp.vow.until)}).`,'info');
  sfx('zang');
  vowCheck();
  if(typeof syncBars==='function') syncBars();
}
function vowKept(){
  const cp=cs(), v=cp.vow, def=VOWS[v.id]; cp.vow=null; cp.vowsKept++;
  const amt=RI(CB.vowDarics[0],CB.vowDarics[1]);
  S.farr+=CB.vowFarr;
  try{ Econ.earn('vows', amt, 'Nazr kept: '+def.t); }catch(e){ console.error(e); }
  alive().forEach(f=>f.stats.del=Math.min(20,f.stats.del+1));
  sfx('good');
  farman({tier:'info', title:'Nazr kept: '+def.t, body:`The vow is kept and the fire burns brighter. +${CB.vowFarr} Farr, +${amt} darics from the grateful quarter, and +1 Del for every man.`, jump:()=>openTumar('nazr')});
}
function vowBroken(why){
  const cp=cs(), v=cp.vow, def=VOWS[v.id]; cp.vow=null; cp.vowsBroken++;
  alive().forEach(f=>f.stats.del=Math.max(1,f.stats.del-1));
  sfx('warn');
  farman({tier:'warn', title:'Nazr broken: '+def.t, body:(why?why+' ':'')+'The men lower their eyes at the zang (−1 Del). The Morshed says nothing and drums on.', jump:()=>openTumar('nazr')});
}
function vowCheck(){
  const cp=cs(); if(!cp||!cp.vow) return;
  const def=VOWS[cp.vow.id]; if(!def){ cp.vow=null; return; }
  if(def.kind==='keep') return;
  let p=0; try{ p=def.prog(cp.vow); }catch(e){ p=0; }
  cp.vow.prog=clamp(p,0,def.need);
  if(p>=def.need) vowKept();
}
function vowDawn(){
  const cp=cs(); if(!cp.vow) return;
  const def=VOWS[cp.vow.id]; if(!def){ cp.vow=null; return; }
  if(def.kind==='keep'){
    if(def.test()){ cp.vow.prog=(cp.vow.prog||0)+1; if(cp.vow.prog>=def.need) return vowKept(); }
    else return vowBroken('The jars ran low at dawn.');
  } else vowCheck();
  if(cp.vow && S.day>=cp.vow.until) vowBroken('The day of the vow came and went.');
}

/* ---------------- the calendar (runs at every dawn) ---------------- */
function gamesShift(){
  if(!S.nextGamesDay||!S.gamesInfo) return;
  const firsts=CB.khans.map(d=>d.start);
  const bad=x=>firsts.includes(x)||x===S.taxDue;
  const g=S.nextGamesDay; if(!bad(g)) return;
  for(const c of [g+1,g-1,g+2,g-2]){ if(c>S.day && c<B.YEAR_DAYS-2 && !bad(c)){ S.nextGamesDay=c; S.gamesInfo.day=c; return; } }
}
HOOKS.dayEnd.push(()=>{
  if(!S||S.ending) return;
  const cp=cs(), day=S.day;
  // the seven windows
  for(const d of CB.khans){
    const st=cp.khans[d.key], T=TXT[d.key]; if(st.won) continue;
    if(!st.herald && day>=d.start-CB.heraldLead && day<d.start){
      st.herald=day;
      farman({tier:'info', title:`A herald from the road: the ${d.ord} Khan`, body:`${T.herald} The trial of ${T.name} opens on day ${d.start} and stays open until day ${d.end}. It takes a party of ${d.party[0]===d.party[1]?d.party[0]:d.party[0]+'–'+d.party[1]}. Read its scroll in the Haft Khan to prepare.`, jump:()=>openScroll(d.key)});
      if(d.num===1) firstTipSafe('haftkhan','A herald! The Haft Khan — seven trials of the old road — gives the year its spine. Each trial opens for a few days; beat it for a purse, Farr and a permanent relic. Open the Haft Khan (or press K) to read what waits and how to prepare.', {dom:'.camp-btn'});
    }
    if(!st.opened && day>=d.start && day<=d.end){
      st.opened=day;
      journal(`The ${d.ord} Khan is open: ${T.name}, until day ${d.end}.`,'warn');
      try{ Alerts.mustAnswer(`The ${d.ord} Khan awaits`, ()=>openScroll(d.key)); }catch(e){ console.error('campaign mustAnswer:', e); }
    }
    if(!st.lastCall && st.opened && day===d.end && d.end>d.start){
      st.lastCall=day;
      farman({tier:'warn', title:`Last day for the ${d.ord} Khan`, body:`The road to ${T.name} closes after today.${avail(d.key).ok?' Your men can still set out.':''}`, jump:()=>openScroll(d.key)});
    }
    if(!st.missed && day>d.end){
      st.missed=day; st.lastCall=st.lastCall||day;
      farman({tier:'warn', title:`The ${d.ord} Khan has passed`, body:`The window closed and ${T.name} was left to the road. No harm to the house, only the reward that might have been.`, jump:()=>openTumar()});
    }
  }
  gamesShift();
  // relics that work every day
  if(hasRelic('thirst')) S.water+=1;
  if(hasRelic('peri') && day%5===0) alive().forEach(f=>f.stats.del=Math.min(20,f.stats.del+1));
  // vows: progress at dawn, then a new offer every eighth day
  vowDawn();
  if(day>=CB.vowFirst && (day-CB.vowFirst)%CB.vowEvery===0 && cp.vowOfferDay!==day && day<B.YEAR_DAYS-2){
    if(cp.vow) vowBroken('The day of the vow came and went.');
    cp.vowOfferDay=day; const ids=pickVows();
    cp.vowOffer=ids.length? {day, ids, shown:false} : null;
  }
  // the road to Nowruz
  if(!cp.inviteSent && invited()){
    cp.inviteSent=true; sfx('fanfare');
    farman({tier:'info', title:'An invitation sealed in gold', body:`The heralds of the Grand Tournament have written your house into the Nowruz lists${cleared()>=CB.inviteKhans?' — the road of the Haft Khan speaks for you':' — your Farr speaks for you'}. On day ${B.YEAR_DAYS} your champion will stand before the Satrap of Satraps.`, jump:()=>openTumar()});
  }
  if(!invited()){
    const msg=`Nowruz is ${B.YEAR_DAYS-day} days away and the house is not yet invited: Farr ${Math.floor(S.farr)} of ${CB.inviteFarr}, or ${cleared()} of ${CB.inviteKhans} khans cleared.`;
    if(day>=60&&!cp.warn60){ cp.warn60=true; farman({tier:'warn', title:'The road to Nowruz', body:msg, jump:()=>openTumar()}); }
    if(day>=80&&!cp.warn80){ cp.warn80=true; farman({tier:'crit', title:'Nowruz draws near', body:msg+' Only the last trials and the Games can change that now.', jump:()=>openTumar()}); }
  }
});

/* ---------------- deferred UI: open things when the hall is free ---------------- */
HOOKS.frame.push(()=>{
  if(!S||S.ending||RT.mode!=='ludus') return;
  if(RT.modal||RT.panel) wire(document.getElementById('game')||document);
  if(RT.modal||RT.fight) return;
  const cp=cs();
  if(S.day>=B.YEAR_DAYS){                       // safety net: Nowruz must always happen
    if(S.finaleStage===3) return finishFinale();
    if(S.finaleStage===2) return openFinaleRound2();
    return openFinale();
  }
  if(cp.owladPending) return openOwladChoice();
  if(RT.campScrollWant){ const k=RT.campScrollWant; RT.campScrollWant=null; if(statusOf(k)==='open'||statusOf(k)==='rest') return openScroll(k); }
  if(cp.vowOffer && !cp.vowOffer.shown) return openVowOffer();
});

/* ---------------- the Tumar panel ---------------- */
function tumarHTML(){
  const cp=cs(), L=lamps(), inv=invited(), vi=vowInfo();
  const nodes=CB.khans.map((d,i)=>{ const st=statusOf(d.key), T=TXT[d.key];
    return `<button class="camp-node st-${st}" data-a="campscroll" data-v="${d.key}" title="${esc(T.name)} · days ${d.start}–${d.end} · click to read its scroll">
      <span class="cn-ord">${ORD[i]} Khan</span>
      <span class="camp-med"><canvas data-camp="emb" data-k="${d.key}" width="24" height="24"></canvas>${st==='won'?'<b class="cn-seal">✓</b>':''}</span>
      <span class="cn-name">${esc(T.short)}</span>
      <span class="cn-when">days ${d.start}–${d.end}</span>
      <span class="cn-st">${esc(statusLabel(d.key))}</span></button>`; }).join('<span class="camp-link" aria-hidden="true"></span>');
  const rel=relicsOwned();
  const nextOffer=(()=>{ const f=CB.vowFirst, e=CB.vowEvery; if(S.day<f) return f; return f+Math.ceil((S.day-f+1)/e)*e; })();
  return `<div class="camp-tumar">
  <h2>Tumar-e Haft Khan <span class="muted">— the scroll of the seven trials</span></h2>
  <p class="muted">Seven roads open one after another through the year. Each stays open for a few days: clear it for a purse, Farr, experience and a <b>Yadegar</b> — a relic that serves the house for good. A lost trial costs only wounds; you may try again after ${CB.retryGap} days while its window lasts. Click a medallion to read its scroll.</p>
  <div class="camp-scroll"><div class="camp-road">${nodes}</div></div>
  <h3>Nowruz <span class="muted">day ${B.YEAR_DAYS}</span></h3>
  <div class="camp-invite ${inv?'ok':''}">${inv?'<b>The invitation is yours.</b> The Grand Tournament will call your house on Nowruz.'
    :`Invitation: Farr <b>${Math.floor(S.farr)}</b>/${CB.inviteFarr} <i>or</i> khans cleared <b>${cleared()}</b>/${CB.inviteKhans}.`}</div>
  <div class="camp-lampsrow"><canvas data-camp="lamps" data-n="${L.lamps}" width="160" height="56"></canvas>
    <div><b>Lamps so far: ${L.lamps} of 4</b> <span class="muted">(${L.points} of 21 points)</span>
    <div class="camp-tally">${L.parts.map(p=>`<span>${esc(p.l)} <b>${p.p}/${p.max}</b></span>`).join('')}</div></div></div>
  <h3>Yadegar <span class="muted">relics of the road</span></h3>
  <div class="camp-relics">${rel.length? rel.map(r=>`<div class="camp-relic"><canvas data-camp="relic" data-k="${r.art}" data-v="${r.v||''}" width="28" height="30"></canvas><div><b>${esc(r.n)}</b><br><span class="muted">${esc(r.d)}</span></div></div>`).join('')
    : '<p class="muted">No relics yet. Every Khan cleared leaves one, and a trophy on the hall wall.</p>'}</div>
  <h3>Nazr <span class="muted">the vow</span></h3>
  <div class="camp-vowbox">${vi? `<b>${esc(vi.t)}</b> — ${esc(vi.d)}
      <div class="camp-prog"><i style="width:${Math.round(vi.prog/vi.need*100)}%"></i></div>
      <span class="muted">${vi.prog}/${vi.need} · keep it by the end of day ${vi.last}</span>`
    : `<span class="muted">No vow sworn. The Morshed asks again on day ${nextOffer}.</span>`}
    <div class="muted">Vows kept ${cp.vowsKept} · broken ${cp.vowsBroken}</div></div>
  </div>`;
}
function openTumar(sub){
  if(!S||RT.mode!=='ludus') return;
  if(RT.modal) closeModal();
  openPanel(tumarHTML());
  wire($('panel'));
  if(sub==='nazr'){ const el=$('panel').querySelector('.camp-vowbox'); if(el&&typeof el.scrollIntoView==='function') el.scrollIntoView(); }
}
function tumarShowing(){ return !$('panelwrap').hidden && $('panel').querySelector('.camp-tumar'); }

/* ---------------- bars ---------------- */
HOOKS.topbar.push(()=>{
  if(!S||!S.campaign) return '';
  const vi=vowInfo();
  const pips=CB.khans.map(d=>`<i class="p-${statusOf(d.key)}"></i>`).join('');
  const open=CB.khans.find(d=>statusOf(d.key)==='open');
  const tip=`Haft Khan: ${cleared()} of 7 cleared${open?' · the '+DEF[open.key].ord+' Khan is OPEN until day '+open.end:''}${vi?' · Nazr: '+vi.t+' '+vi.prog+'/'+vi.need:''} (K)`;
  return `<span class="res camp-top" data-a="camppanel" title="${esc(tip)}"><span class="camp-pips">${pips}</span>${vi?`<span class="camp-vowtag">Nazr ${vi.prog}/${vi.need}</span>`:''}</span>`;
});
HOOKS.actionBar.push(()=>{
  if(!S||!S.campaign) return '';
  if(typeof Guide!=='undefined'&&Guide.unlocked&&!Guide.unlocked('haftkhan')) return '';   // progressive disclosure: js/16-guide.js
  const open=CB.khans.some(d=>statusOf(d.key)==='open');
  return `<div class="row"><button class="pixbtn small camp-btn${open?' gold camp-pulse':''}" data-a="camppanel" title="Tumar-e Haft Khan — the seven trials, relics, Nazr and Nowruz (K)">Haft Khan${open?' ▸':''}</button></div>`;
});
HOOKS.fighterPanel.push(f=>{
  if(!f||!Array.isArray(f.khans)||!f.khans.length) return '';
  return `<div class="muted camp-fk">Walked the Haft Khan: ${f.khans.filter(k=>TXT[k]).map(k=>esc(TXT[k].name)).join(' · ')}</div>`;
});

/* ---------------- actions ---------------- */
ACTIONS.camppanel=(el,ds)=>{ if(tumarShowing()&&!ds.v) closePanel(); else openTumar(ds.v); };
ACTIONS.campscroll=(el,ds)=>{ openScroll(ds.v); };
ACTIONS.camppick=(el,ds)=>{
  const sc=scrollShowing(); if(!sc) return; const key=sc.dataset.k, d=DEF[key], pk=initPick(key);
  const f=S.roster.find(x=>x.id===ds.fid); if(!f||!fit(f)) return;
  if(pk.ids.includes(f.id)) pk.ids=pk.ids.filter(x=>x!==f.id);
  else { pk.ids.push(f.id); while(pk.ids.length>d.party[1]) pk.ids.shift(); }
  renderScroll(key);
};
ACTIONS.campskin=(el,ds)=>{ const sc=scrollShowing(); if(!sc) return; const pk=initPick(sc.dataset.k); pk.skins=clamp(pk.skins+(+ds.v||0),0,maxSkins()); renderScroll(sc.dataset.k); };
ACTIONS.campgo=()=>{ const sc=scrollShowing(); if(!sc) return; const key=sc.dataset.k, pk=initPick(key); attempt(key, pickParty(pk), pk.skins, false); };
ACTIONS.camplater=()=>{ closeModal(); };
ACTIONS.campowlad=(el,ds)=>{ judgeOwlad(ds.v); };
ACTIONS.campvow=(el,ds)=>{ swearVow(ds.v); };
document.addEventListener('keydown',e=>{
  if(!S||RT.mode!=='ludus'||RT.modal||e.ctrlKey||e.metaKey||e.altKey) return;
  const tg=e.target&&e.target.tagName; if(tg==='INPUT'||tg==='TEXTAREA'||tg==='SELECT') return;
  if(e.key==='k'||e.key==='K'){ if(tumarShowing()) closePanel(); else openTumar(); }
});

/* ---------------- the graded ending: Nowruz lamps ---------------- */
function lamps(){
  if(!S) return {points:0, lamps:1, parts:[]};
  const cp=cs(), hr=houseRank(), c=cleared();
  const miandar=Math.min(3, alive().filter(f=>rankIdx(f)>=3).length);
  const gold=Math.floor(S.darics||0), treas=gold>=1000?2:gold>=500?1:0;
  const inv=invited();
  const fin = S.finaleWon? 3 : cp.finaleR1? 2 : inv? 1 : 0;
  const finL = S.finaleWon? 'Nowruz · champion' : cp.finaleR1? 'Nowruz · won a bout' : inv? 'Nowruz · invited' : 'Nowruz · no invitation';
  const m=S.mercies||0; let jav=m>=5?2:m>=2?1:0; if(cp.owlad==='head') jav=Math.max(0,jav-1);
  const parts=[
    {l:'House rank · '+(hr.name||'Unknown'), p:clamp(hr.idx|0,0,4), max:4},
    {l:'Khans cleared', p:c, max:7},
    {l:'Men of '+rankName(3)+' or higher', p:miandar, max:3},
    {l:'Treasury '+gold+'d', p:treas, max:2},
    {l:finL, p:fin, max:3},
    {l:'Javanmardi · '+m+' mercies'+(cp.owlad==='head'?', Owlad beheaded':''), p:jav, max:2},
  ];
  const points=parts.reduce((s,x)=>s+x.p,0);
  const cut=CB.lampCuts; const n= points>=cut[2]?4 : points>=cut[1]?3 : points>=cut[0]?2 : 1;
  return {points, lamps:n, parts};
}
const LAMP_PROSE = [ null,
  h=>`One lamp burns on the haft-sin cloth this Nowruz. The year asked a great deal of the ${h}, and the house gave what it could: a few purses, a few bruised men, a name the bazaar still has to be reminded of. It is not nothing. Every house the city remembers was once a single lamp and a drum that would not stop.`,
  h=>`Two lamps burn in the window as the year turns. The ${h} is spoken of in the bazaar now, and nobody has to explain which house is meant. At dawn the Morshed counts the men, finds them all, and allows himself one extra beat on the drum. Next year, he says, they will need more oil.`,
  h=>`Three lamps burn, and the neighbours come out to look at them. The ${h} walked roads the old stories walk and came home with more than it carried out. Boys from the quarter hang on the gate to watch the meels swing, and the Satrap's clerks, for once, bow first. This is how a name begins to outlive the men who carry it.`,
  h=>`Four lamps burn through the last night of the year, bright enough to read the Shahnameh by. The ${h} has become the kind of house that songs are written about in advance. The drum at dawn is answered from rooftops across Ray. Whatever the tournament decided, the city has decided too, and the city does not forget.`,
];
function endYear(key, note){
  if(!S) return;
  const L=lamps(), cp=cs();
  let full=note||'';
  if(key==='lamps') full=(full?full+' ':'')+LAMP_PROSE[L.lamps](S.house||'house');
  if(cp.owlad==='guide') full+=' And in Mazandaran they still tell how the house spared Owlad on his own road.';
  else if(cp.owlad==='head') full+=' In Mazandaran they tell of Owlad\'s head on your gate, and they tell it quietly.';
  S.ending={key, note:full, lamps:L.lamps, points:L.points, parts:L.parts};
  save(); showEnding();
}
function drawLamps(cv, n, t){
  const g=cv&&cv.getContext&&cv.getContext('2d'); if(!g) return;
  const W=cv.width, H=cv.height; t=t||0; g.imageSmoothingEnabled=false;
  const r=(x,y,w,h,c)=>{ g.fillStyle=c; g.fillRect(Math.round(x),Math.round(y),w,h); };
  r(0,0,W,H,'#1B1730'); r(0,0,W,10,'#161226');
  for(let i=0;i<9;i++) r((i*37+11)%W,(i*13)%18+2,1,1,'#8a86a8');
  // the sofreh (cloth) with a gold border
  r(0,38,W,H-38,'#7A3060'); r(0,39,W,1,'#E3B93C'); r(0,H-3,W,1,'#E3B93C');
  for(let x=3;x<W;x+=6) r(x,42,2,1,'#B85A8C');
  // haft-sin between the lamps: sprouts, apple, coin, garlic, senjed
  const xs=[8,44,80,116,152];
  const items=[
    x=>{ r(x-4,48,9,3,'#E8DDB8'); for(let i=0;i<7;i++) r(x-4+i+(i%2),43-(i%3),1,5,i%2?'#6FA065':'#4D7C3A'); },
    x=>{ r(x-2,45,5,5,'#C0392B'); r(x-1,44,3,1,'#C0392B'); r(x,43,1,2,'#5E3818'); r(x-1,46,1,2,'#E86A5A'); },
    x=>{ r(x-3,47,5,3,'#E3B93C'); r(x-1,45,5,3,'#F6D26A'); r(x,46,2,1,'#B7842B'); },
    x=>{ r(x-2,45,5,5,'#F2EEE2'); r(x-1,44,3,1,'#F2EEE2'); r(x,43,1,1,'#C8C0A8'); r(x,46,1,3,'#D8D0BC'); },
    x=>{ r(x-3,47,7,3,'#8F6238'); r(x-2,45,2,2,'#A0632C'); r(x+1,45,2,2,'#A0632C'); r(x-1,44,2,2,'#B87B42'); },
  ];
  xs.forEach((x,i)=>{ if(x<W-2) items[i](x); });
  for(let i=0;i<4;i++){
    const cx=26+i*36, by=40, lit=i<n;
    const wx=cx+10, wy=by-8;
    if(lit){
      const fl=Math.sin(t*0.013+i*1.9)+Math.sin(t*0.029+i);
      const gr=g.createRadialGradient? g.createRadialGradient(wx,wy-3,1,wx,wy-3,16) : null;
      if(gr){ gr.addColorStop(0,'rgba(255,184,101,'+(0.42+fl*0.04)+')'); gr.addColorStop(1,'rgba(255,184,101,0)'); g.fillStyle=gr; g.fillRect(wx-18,wy-21,36,36); }
    }
    // clay cheragh: body, rim, spout, handle, foot
    r(cx-7,by-5,14,4,'#9A6232'); r(cx-6,by-6,12,1,'#B87B42'); r(cx-5,by-1,10,1,'#7A4A22'); r(cx-2,by,5,2,'#6E4526');
    r(cx+6,by-7,4,3,'#9A6232'); r(cx+9,by-8,2,1,'#B87B42'); r(cx-10,by-6,3,1,'#7A4A22'); r(cx-10,by-5,1,2,'#7A4A22');
    r(cx-2,by-6,3,1,'#3A2415'); r(cx-5,by-4,4,1,'#B87B42');
    if(lit){
      const h=5+Math.round(Math.sin(t*0.017+i*2.3)*1.2);
      const sway=Math.round(Math.sin(t*0.011+i)*0.7);
      r(wx-1+sway,wy-h,3,h,'#E3742C'); r(wx+sway,wy-h-1,1,h-1,'#F6C24A'); r(wx+sway,wy-h-2,1,1,'#FFF3B0'); r(wx,wy,1,1,'#2A1A10');
    } else {
      r(wx,wy-1,1,2,'#2A1A10');
      for(let k=0;k<3;k++) r(wx+((Math.floor(t/400)+k)%2),wy-4-k*3,1,2,'rgba(190,180,170,'+(0.22-k*0.06)+')');
    }
  }
}

/* ---------------- pixel art: khan emblems (24x24), portraits, relics & hall trophies ---------------- */
const EMB = {
  lion:r=>{ r(4,3,16,17,'#8A4B1C'); r(3,6,18,11,'#8A4B1C'); r(5,4,3,3,'#B8692A'); r(16,4,3,3,'#B8692A'); r(4,12,2,4,'#B8692A'); r(18,12,2,4,'#B8692A');
    r(7,7,10,10,'#D9A45B'); r(8,6,8,1,'#D9A45B'); r(9,13,6,4,'#EBC98A'); r(11,13,2,2,'#3A2415'); r(9,10,2,1,'#1E1410'); r(13,10,2,1,'#1E1410');
    r(11,16,2,1,'#7A1F1F'); r(8,17,8,1,'#B8692A'); r(6,19,12,2,'#8A4B1C'); },
  thirst:r=>{ r(16,2,6,6,'#F6C24A'); r(17,1,4,8,'#F6C24A'); r(15,3,8,4,'#F6C24A'); r(18,4,2,2,'#FFF3B0');
    r(0,15,24,9,'#B5552E'); r(0,13,11,3,'#C8683A'); r(12,12,12,4,'#C8683A'); r(4,12,5,1,'#D8834A'); r(15,11,6,1,'#D8834A'); r(2,18,6,1,'#9A4424'); r(13,20,8,1,'#9A4424');
    // the white ram that finds the spring, standing on the dune
    r(3,8,8,4,'#F2EEE2'); r(4,7,6,1,'#F2EEE2'); r(4,8,1,1,'#DAD4C4'); r(6,9,1,1,'#DAD4C4'); r(8,8,1,1,'#DAD4C4'); r(4,11,6,1,'#DAD4C4');
    r(10,6,3,4,'#F2EEE2'); r(12,8,1,2,'#E8E0CC'); r(11,7,1,1,'#1E1410');
    r(9,5,3,1,'#B8A878'); r(9,6,1,2,'#B8A878'); r(10,8,1,1,'#B8A878');
    r(4,12,1,2,'#6E5A48'); r(6,12,1,1,'#6E5A48'); r(8,12,1,1,'#6E5A48'); r(10,12,1,1,'#6E5A48'); r(2,8,1,2,'#DAD4C4');
    r(20,19,3,1,'#2FA7A0'); r(19,20,5,1,'#2FA7A0'); },
  azhdaha:r=>{ r(3,15,18,6,'#2E5A2E'); r(5,16,14,4,'#3F7A3A'); r(2,17,3,3,'#2E5A2E'); r(14,6,5,11,'#3F7A3A'); r(10,3,11,6,'#3F7A3A'); r(9,5,2,3,'#3F7A3A');
    r(10,9,7,2,'#2E5A2E'); r(17,4,2,2,'#E3B93C'); r(11,8,1,1,'#FFFFFF'); r(13,8,1,1,'#FFFFFF'); r(15,8,1,1,'#FFFFFF'); r(15,10,2,7,'#A8B04A'); r(9,11,1,2,'#7CFC4A'); r(8,13,1,1,'#7CFC4A');
    r(19,2,2,2,'#2E5A2E'); r(6,17,2,1,'#6FA065'); r(11,17,2,1,'#6FA065'); },
  peri:r=>{ r(4,14,7,7,'#A0632C'); r(5,13,5,9,'#A0632C'); r(5,15,1,4,'#C08040'); r(7,16,2,2,'#3A2415');
    for(let i=0;i<10;i++) r(10+i,12-i,2,2,'#7A4A22'); r(19,1,3,3,'#5E3818'); r(21,1,1,1,'#E3B93C');
    r(16,14,2,6,'#F6ECC9'); r(17,13,3,1,'#F6ECC9'); r(17,20,3,1,'#F6ECC9'); r(15,15,1,4,'#F6ECC9');
    r(19,8,2,2,'#E3B93C'); r(21,6,1,3,'#E3B93C'); r(3,6,2,2,'#E3B93C'); r(5,4,1,3,'#E3B93C'); },
  owlad:r=>{ r(6,2,1,21,'#7A5230'); r(5,1,3,2,'#cdd6e0'); r(6,0,1,1,'#cdd6e0');
    r(7,3,10,2,'#3F7044'); r(7,5,8,2,'#3F7044'); r(7,7,5,2,'#3F7044'); r(7,9,2,1,'#3F7044'); r(9,4,2,2,'#E3B93C');
    r(12,14,9,7,'#A8B0BC'); r(13,12,7,2,'#A8B0BC'); r(16,10,1,2,'#A8B0BC'); r(16,15,1,5,'#6e7682'); r(15,8,3,2,'#A93A3A'); r(12,20,9,1,'#6e7682'); r(13,13,2,3,'#cdd6e0'); },
  arzhang:r=>{ r(3,2,3,6,'#E8DDB8'); r(4,0,2,2,'#D4C79E'); r(18,2,3,6,'#E8DDB8'); r(18,0,2,2,'#D4C79E');
    r(6,6,12,13,'#8A3A2A'); r(5,9,14,8,'#8A3A2A'); r(6,6,12,2,'#6e7682'); r(6,9,12,2,'#5E2418');
    r(8,11,3,2,'#F6C24A'); r(13,11,3,2,'#F6C24A'); r(9,16,6,2,'#2A0E0A'); r(9,15,1,3,'#FFFFFF'); r(14,15,1,3,'#FFFFFF'); r(11,13,2,2,'#6E2A1E'); r(8,19,8,1,'#5E2418'); },
  whitediv:r=>{ r(2,5,3,2,'#3A3A44'); r(1,2,2,4,'#3A3A44'); r(19,5,3,2,'#3A3A44'); r(21,2,2,4,'#3A3A44');
    r(5,5,14,15,'#E6E8EE'); r(4,8,16,9,'#E6E8EE'); r(5,17,14,3,'#C4C8D2'); r(7,10,4,3,'#2A2A38'); r(13,10,4,3,'#2A2A38');
    r(8,11,1,1,'#E34A4A'); r(15,11,1,1,'#E34A4A'); r(9,16,6,1,'#2A2A38'); r(9,17,1,2,'#FFFFFF'); r(14,17,1,2,'#FFFFFF'); r(6,7,2,1,'#C4C8D2'); r(15,6,3,1,'#C4C8D2'); },
};
const BACKDROP = {
  lion:(r,W,H)=>{ r(0,0,W,H,'#E8B070'); r(0,H*0.55,W,H,'#6E8A3A'); for(let x=2;x<W;x+=5) r(x,H*0.35+(x%3)*3,1,H,'#4D6A2A'); },
  thirst:(r,W,H)=>{ r(0,0,W,H,'#F0C080'); r(0,H*0.6,W,H,'#B5552E'); r(0,H*0.55,W*0.5,6,'#C8683A'); },
  azhdaha:(r,W,H)=>{ r(0,0,W,H,'#141B2E'); r(0,H*0.7,W,H,'#2A2238'); r(8,H*0.3,3,10,'#E3742C'); r(W-11,H*0.3,3,10,'#E3742C'); },
  peri:(r,W,H)=>{ r(0,0,W,H,'#2F5A3A'); r(0,H*0.7,W,H,'#4D7C3A'); for(let i=0;i<8;i++) r((i*23)%W,(i*11)%(H*0.6),2,2,i%2?'#F6ECC9':'#E88AA8'); },
  owlad:(r,W,H)=>{ r(0,0,W,H,'#C9A46A'); r(0,H*0.5,W,H,'#9A7B4F'); r(0,H*0.45,W,4,'#7A6240'); },
  arzhang:(r,W,H)=>{ r(0,0,W,H,'#6E6A72'); for(let y=0;y<H;y+=8) for(let x=(y/8)%2*6;x<W;x+=12) r(x,y,11,7,'#7E7A84'); r(0,H*0.75,W,H,'#4A4650'); },
  whitediv:(r,W,H)=>{ r(0,0,W,H,'#1A1A22'); r(0,H*0.75,W,H,'#2A2A34'); for(let x=4;x<W;x+=14) r(x,0,4,6+(x%5)*2,'#2E2E3A'); },
};
function drawEmblem(g, key, ox, oy, s){
  const f=EMB[key]; if(!f) return;
  f((x,y,w,h,c)=>{ g.fillStyle=c; g.fillRect(ox+x*s, oy+y*s, w*s, h*s); });
}
function drawPortrait(cv, key){
  const g=cv.getContext('2d'); if(!g) return; g.imageSmoothingEnabled=false;
  const W=cv.width, H=cv.height;
  const r=(x,y,w,h,c)=>{ g.fillStyle=c; g.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h)); };
  (BACKDROP[key]||BACKDROP.owlad)(r,W,H);
  let drawn=false;
  const spr=SPRITES['boss:'+key];
  if(typeof spr==='function'&&typeof setCtx==='function'){
    const old=CTX;
    try{ setCtx(g); spr(W/2, H-6, {portrait:true, pose:'idle', frame:0, dir:-1, t:0, phase:0, hp:1}); drawn=true; }
    catch(e){ drawn=false; }
    finally{ setCtx(old); }
  }
  if(!drawn){ r(0,H-8,W,8,'rgba(0,0,0,.25)'); drawEmblem(g, key, Math.round(W/2-36), Math.round(H/2-38), 3); }
}
function drawEmbCanvas(cv, key){ const g=cv.getContext('2d'); if(!g) return; g.imageSmoothingEnabled=false; g.clearRect(0,0,cv.width,cv.height); drawEmblem(g,key,0,0,1); }
// trophies: drawn relative to an anchor (top-centre), through a rect-painter P(x,y,w,h,col)
const ART = {
  lion:(P)=>{ // a flayed pelt pinned flat: broad hide, four paw-flaps, the maned head on top, tail below
    P(-1,-2,2,2,'#3A2415');
    P(-8,6,16,9,'#6E3A16'); P(-9,8,18,5,'#6E3A16');                 // dark edge of the hide
    P(-7,7,14,7,'#B8742E'); P(-8,9,16,3,'#B8742E'); P(-1,7,2,8,'#9A5E24'); P(-5,8,2,5,'#C98A44'); P(3,8,2,5,'#C98A44');
    P(-12,5,5,3,'#B8742E'); P(-13,4,2,2,'#6E3A16'); P(7,5,5,3,'#B8742E'); P(11,4,2,2,'#6E3A16');     // fore paws
    P(-12,13,5,3,'#B8742E'); P(-13,15,2,2,'#6E3A16'); P(7,13,5,3,'#B8742E'); P(11,15,2,2,'#6E3A16'); // hind paws
    P(-5,-1,10,8,'#7A3F18'); P(-6,1,12,5,'#7A3F18'); P(-4,0,8,1,'#9A5424');                          // mane
    P(-3,1,6,5,'#D9A45B'); P(-2,2,1,1,'#1E1410'); P(1,2,1,1,'#1E1410'); P(-1,4,2,1,'#3A2415'); P(-2,5,4,1,'#EBC98A');
    P(0,15,1,4,'#9A5E24'); P(-1,19,3,2,'#7A3F18'); },
  thirst:(P)=>{ // the ram's horn on a small wooden plaque
    P(2,-2,1,2,'#3A2415'); P(0,0,6,8,'#5E3818'); P(1,1,4,6,'#8F6238'); P(2,3,2,1,'#E3B93C');
    P(-3,1,5,5,'#8A7A58'); P(-2,2,4,3,'#EDE3C4');                                                   // base of the horn
    P(-7,0,5,5,'#8A7A58'); P(-6,1,4,3,'#E6DAB6'); P(-10,2,4,6,'#8A7A58'); P(-9,3,3,4,'#DDD0A8');
    P(-10,8,4,3,'#8A7A58'); P(-9,8,3,2,'#D2C498'); P(-7,10,3,2,'#8A7A58'); P(-6,10,2,1,'#C4B585'); P(-5,9,1,1,'#8A7A58');
    P(-1,2,1,3,'#B8A878'); P(-4,1,1,3,'#B8A878'); P(-7,2,1,2,'#B8A878'); P(-9,5,2,1,'#B8A878'); },
  azhdaha:(P)=>{ P(0,-2,1,2,'#3A2415'); P(-6,1,13,8,'#1E3A1E'); P(-5,-1,11,12,'#1E3A1E'); P(-3,11,7,3,'#1E3A1E'); P(-5,0,11,10,'#2E5A2E'); P(-6,2,13,6,'#2E5A2E'); P(-4,10,9,2,'#2E5A2E'); P(-2,12,5,2,'#2E5A2E');
    P(-4,1,9,9,'#3F7A3A'); P(-5,3,11,4,'#3F7A3A'); P(-3,10,7,1,'#3F7A3A'); P(-1,12,3,1,'#3F7A3A'); P(-3,2,2,6,'#6FA065'); P(-2,1,3,1,'#8BC07A'); P(-4,6,9,1,'#2E5A2E'); P(2,3,1,1,'#A8D890'); },
  peri:(P)=>{ P(0,0,2,20,'#7A4A22'); P(0,4,2,1,'#E3B93C'); P(0,8,2,1,'#E3B93C'); P(0,12,2,1,'#E3B93C'); P(-1,-3,4,3,'#5E3818'); P(-2,-2,1,1,'#E3B93C'); P(3,-1,1,1,'#E3B93C');
    P(-2,20,6,8,'#A0632C'); P(-3,22,8,5,'#A0632C'); P(-1,28,4,2,'#8A5424'); P(-2,21,1,5,'#C08040'); P(0,23,2,1,'#3A2415'); P(1,25,1,1,'#3A2415'); P(1,1,1,21,'#C8B890'); },
  pennant:(P,t,v)=>{ const col=v==='head'?'#7A1F1F':'#3F7044', dk=v==='head'?'#4E1212':'#2E5A2E', wv=Math.round(Math.sin((t||0)*0.004));
    P(-1,-3,3,2,'#E3B93C'); P(0,-4,1,1,'#E3B93C'); P(-7,-1,15,1,'#5E3818'); P(-6,0,13,13,col); P(-6,0,13,1,dk); P(-6,12,13,1,dk);
    P(-6,13,5,3+wv,col); P(2,13,5,3-wv,col); P(-6,16+wv,3,1,col); P(4,16-wv,3,1,col);
    P(0,7,1,4,'#E3B93C'); P(-2,3,5,4,'#E3B93C'); P(-1,2,3,1,'#E3B93C'); if(v==='head') P(-6,5,13,1,'#1E1410'); },
  arzhang:(P)=>{ P(0,-3,1,2,'#3A2415'); P(-9,-3,2,3,'#E8DDB8'); P(-8,0,2,3,'#E8DDB8'); P(-7,2,2,2,'#D8CA9E'); P(-9,-5,1,2,'#C4B585'); P(8,-3,2,3,'#E8DDB8'); P(7,0,2,3,'#E8DDB8'); P(6,2,2,2,'#D8CA9E'); P(9,-5,1,2,'#C4B585');
    P(-5,0,11,4,'#6e7682'); P(-6,2,13,6,'#6e7682'); P(-4,-1,9,1,'#8a929e'); P(-4,1,3,2,'#A8B0BC'); P(-6,6,13,2,'#8A3A2A'); P(-4,6,1,1,'#E3B93C'); P(0,6,1,1,'#E3B93C'); P(4,6,1,1,'#E3B93C');
    P(-4,8,9,4,'#4a4e58'); P(-3,9,2,1,'#1E1410'); P(2,9,2,1,'#1E1410'); P(0,8,1,4,'#6e7682'); },
  whitediv:(P)=>{ P(-4,6,9,6,'#7A5230'); P(-3,7,7,4,'#8F6238'); P(0,8,1,1,'#E3B93C');
    P(-6,4,4,3,'#E6E8EE'); P(-9,1,4,4,'#E6E8EE'); P(-11,-3,3,5,'#DADCE4'); P(-11,-6,2,3,'#C4C8D2'); P(-10,-8,1,2,'#A8ACB8'); P(-8,2,1,3,'#B8BCC8'); P(-10,-1,1,2,'#B8BCC8');
    P(3,4,4,3,'#E6E8EE'); P(6,1,4,4,'#E6E8EE'); P(9,-3,3,5,'#DADCE4'); P(10,-6,2,3,'#C4C8D2'); P(10,-8,1,2,'#A8ACB8'); P(8,2,1,3,'#B8BCC8'); P(10,-1,1,2,'#B8BCC8'); },
};
function drawRelicCanvas(cv, art, v){
  const g=cv.getContext('2d'); if(!g) return; g.imageSmoothingEnabled=false; g.clearRect(0,0,cv.width,cv.height);
  const oy={peri:3, whitediv:9, arzhang:6, pennant:5, lion:3, thirst:5, azhdaha:3}[art]||3;
  const fn=ART[art]; if(!fn) return;
  fn((x,y,w,h,c)=>{ g.fillStyle=c; g.fillRect(14+x,oy+y,w,h); }, 0, v);
}
function wire(root){
  if(!root||!root.querySelectorAll) return;
  const list=root.querySelectorAll('canvas[data-camp]:not([data-drawn])');
  for(const cv of list){
    cv.setAttribute('data-drawn','1');
    const kind=cv.getAttribute('data-camp'), k=cv.getAttribute('data-k');
    try{
      if(kind==='emb') drawEmbCanvas(cv,k);
      else if(kind==='port') drawPortrait(cv,k);
      else if(kind==='lamps') drawLamps(cv, +cv.getAttribute('data-n')||0, 0);
      else if(kind==='relic') drawRelicCanvas(cv,k,cv.getAttribute('data-v'));
    }catch(e){ console.error('campaign canvas '+kind+':', e&&e.stack||e); }
  }
}

/* hall trophies — anchored to the buildings of js/07-yard.js, tinted with the hall's night & season */
let TROFF=null;
function trophySpots(){
  const b=id=>(typeof BUILDINGS!=='undefined'&&BUILDINGS.find(x=>x.id===id))||null;
  const dorm=b('dorm'), sard=b('sardamB'), kit=b('kitchen'), hak=b('hakim'), forge=b('forge'), gate=b('gate');
  return {
    lion:     dorm?  [dorm.x+Math.round(dorm.w*0.74), dorm.y-32] : [91,64],
    thirst:   kit?   [kit.x+12, kit.y-28] : [224,72],
    azhdaha:  forge? [forge.x+Math.round(forge.w/2), forge.y-30] : [363,64],
    peri:     sard?  [sard.x+7, sard.y+12] : [137,104],
    owlad:    gate?  [gate.x+10, gate.y-30] : [414,62],
    arzhang:  hak?   [hak.x+Math.round(hak.w/2), hak.y-24] : [297,76],
    whitediv: sard?  [sard.x+sard.w-14, sard.y-26] : [190,66],
  };
}
HOOKS.drawLudusOverlay.push(()=>{
  if(!S||!S.campaign) return;
  const cp=cs(), won=CB.khans.filter(d=>cp.khans[d.key].won);
  if(!won.length) return;
  if(!TROFF){ TROFF=document.createElement('canvas'); TROFF.width=480; TROFF.height=270; }
  const g=TROFF.getContext('2d'); if(!g) return;
  g.globalCompositeOperation='source-over'; g.clearRect(0,0,480,270); g.imageSmoothingEnabled=false;
  const spots=trophySpots(), now=S.t;
  for(const d of won){
    const sp=spots[d.key]; if(!sp) continue;
    const art=d.key==='owlad'?'pennant':d.key, v=d.key==='owlad'?(cp.owlad||'guide'):null;
    ART[art]((x,y,w,h,c)=>{ g.fillStyle=c; g.fillRect(Math.round(sp[0]+x),Math.round(sp[1]+y),w,h); }, now, v);
    const fresh=cp.trophyDay&&cp.trophyDay[d.key] && S.day-cp.trophyDay[d.key]<3;
    if(fresh){ const ph=Math.floor(Date.now()/260)%4; const gx=sp[0]+[-4,3,5,-2][ph], gy=sp[1]+[2,5,0,8][ph];
      g.fillStyle='#FFF3B0'; g.fillRect(gx,gy,1,1); g.fillRect(gx-1,gy+1,3,1); g.fillRect(gx,gy+2,1,1); }
  }
  const tt=(typeof hallT==='function'?hallT():S.t/B.DAY_MS), dim=(tt<0.08||tt>0.92)?0.34:(tt<0.18||tt>0.82?0.16:0);
  g.globalCompositeOperation='source-atop';
  if(dim>0){ g.fillStyle='rgba(20,18,40,'+dim+')'; g.fillRect(0,0,480,270); }
  try{ if(typeof SEASONTINT!=='undefined'&&typeof seasonIdx==='function'){ g.fillStyle=SEASONTINT[seasonIdx()]; g.fillRect(0,0,480,270); } }catch(e){}
  g.globalCompositeOperation='source-over';
  CTX.drawImage(TROFF,0,0,480,270);
});

/* ---------------- the public face ---------------- */
Object.assign(Campaign, {
  defs: DEF,
  state(){
    if(!S) return null;
    const cp=cs(), day=S.day;
    const khans=CB.khans.map(d=>{ const st=cp.khans[d.key], a=avail(d.key), s=statusOf(d.key);
      return { key:d.key, num:DEF[d.key].num, ord:DEF[d.key].ord, name:TXT[d.key].name, start:d.start, end:d.end,
        status:s, won:!!st.won, wonDay:st.won||0, tries:st.tries, canAttempt:a.ok, why:a.why,
        retryDay: st.last&&!st.won? st.last+CB.retryGap : 0,
        daysLeft: (day>=d.start&&day<=d.end&&!st.won)? d.end-day : null,
        party:{min:d.party[0], max:d.party[1]}, rec:d.rec, purse:d.purse, farr:d.farr, relic:relicOf(d.key) }; });
    return { khans,
      current: khans.find(k=>k.status==='open'||k.status==='rest')||null,
      next: khans.find(k=>k.status==='soon'||k.status==='sealed')||null,
      windows: khans.map(k=>({key:k.key, name:k.name, start:k.start, end:k.end})),
      cleared: cleared(), missed: khans.filter(k=>k.status==='missed').length,
      relics: relicsOwned().map(r=>r.id).filter(id=>!/-pending$/.test(id)), owlad: cp.owlad, owladGuide: cp.owlad==='guide',
      owladPending: !!cp.owladPending,
      vow: vowInfo(), vowOffer: cp.vowOffer? cp.vowOffer.ids.slice() : null,
      invited: invited(), lamps: lamps(), active: cp.active? cp.active.key : null };
  },
  startBossFight, hasRelic, invited, cleared, lamps, endYear, drawLamps,
  openPanel: openTumar, openScroll, attempt,
  khanOn(day){ const d=CB.khans.find(k=>day>=k.start&&day<=k.end); return d? d.key : null; },
});
})();
