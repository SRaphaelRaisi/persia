'use strict';
/* ============================================================
   THE ARENA — automated class-based fights
   ============================================================ */
function openGamesModal(){
  const gi=S.gamesInfo; if(!gi){ S.nextGamesDay=0; return; }
  S.nextGamesDay=0;
  const oppHtml=gi.opps.map(o=>`<div class="between" style="border:2px solid var(--ink);background:#DCC994;padding:3px 6px;margin:3px 0">
    <span><b>${esc(o.name)}</b> — ${B.classes[o.cls].n}, gear ${B.tierNames[Math.round(gearSum(o)/6)||0]}</span>
    <span class="muted">Zur ${Math.floor(o.stats.zur)} · Charkh ${Math.floor(o.stats.charkh)} · Fan ${Math.floor(o.stats.fan)}</span></div>`).join('');
  const rk=Econ.houseRank(), fav=S.favor&&S.favor.satrap>=((B.econ||{}).favorHigh||20);
  const why=[rk.purseMult>1?`${rk.name} ×${rk.purseMult.toFixed(2)}`:'', fav?"the Satrap's favor +15%":''].filter(Boolean).join(', ');
  openModal(`<h2>The games of ${esc(gi.houseName)}</h2>
  <div class="story">${esc(gi.boss)} sends a herald with scented paper: ${gi.n} of theirs against ${gi.n} of yours, before the city. Purse <b>${gi.purse} darics</b> to the winning house${why?` <span class="muted">(${why})</span>`:''}, more if the crowd roars; a tenth of it even in defeat.
  ${gi.type==='blood'?'<br><b style="color:#9E1F1F">A BLOOD MATCH — to the death, unless mercy is begged and granted.</b>':'<br>An honor match — to yield or knockout.'}</div>
  ${oppHtml}
  <div class="story" style="margin-top:6px">Choose ${gi.n===1?'your fighter':'your '+gi.n+' fighters'}:</div>
  <div class="choices" id="gpick"></div>
  <div class="rowflex" style="margin-top:8px">
    <label>Wager on your house: <input type="number" id="gbet" value="0" min="0" max="${Math.max(0,Math.floor(S.darics))}" style="width:80px;font-family:VT323;font-size:19px"> darics (pays ×2)</label>
  </div>
  <div class="rowflex" style="margin-top:8px">
    <button class="pixbtn gold" id="gfight" disabled data-a="gamesgo">To the arena</button>
    <button class="pixbtn red" data-a="gamesdecline">Decline (−5 Farr, −favor)</button>
  </div>`);
  RT.gamesPick=[];
  const pickBox=$('gpick');
  for(const f of Econ.readyOrder(S.roster.filter(fit))){   // readiest men first
    const b=document.createElement('button'); b.className='pixbtn small';
    b.textContent=`${f.name} — ${B.classes[f.cls].n}, hp ${Math.floor(f.hp)}/${maxHp(f)}`;
    b.onclick=()=>{ AU.sfx('click');
      if(RT.gamesPick.includes(f.id)) RT.gamesPick=RT.gamesPick.filter(x=>x!==f.id);
      else { RT.gamesPick.push(f.id); if(RT.gamesPick.length>gi.n) RT.gamesPick.shift(); }
      pickBox.querySelectorAll('button').forEach(x=>x.classList.toggle('gold', RT.gamesPick.includes(x.dataset.fid)));
      $('gfight').disabled = RT.gamesPick.length!==gi.n;
    };
    b.dataset.fid=f.id;
    pickBox.appendChild(b);
  }
  if(!S.roster.filter(fit).length) pickBox.innerHTML='<span class="muted">No one fit to fight. You must decline.</span>';
}
function startGamesFight(){
  const gi=S.gamesInfo; if(!gi) return;
  const mine=RT.gamesPick.map(id=>S.roster.find(f=>f.id===id)).filter(Boolean);
  if(!mine.length) return;
  const bet=clamp(parseInt(($('gbet')||{}).value)||0,0,Math.floor(Math.max(0,S.darics)));
  if(bet) Econ.spend('wagers', bet, `wager on the house vs ${gi.houseName}`);
  closeModal();
  beginFight({ kind:'games', type:gi.type, purse:gi.purse, bet, mine, opps:gi.opps, houseName:gi.houseName });
}
function startPitFight(fid){
  const f=S.roster.find(x=>x.id===fid); if(!f||!fit(f)||S.pitDay===S.day) return;
  const blood=Econ.pitMode()==='blood';
  const o=Econ.pitGear(genOppFighter(Econ.pitTier(f),'A hooded stranger','#2A2A33'), f);
  if(RC(.2)){ o.gear=newGear(); }   // some pit men arrive with nothing but hands
  closePanel();
  openModal(`<h2>The pit — ${blood?'a blood match':'an honor bout'}</h2><div class="story">Torchlight, low ceiling, coins changing hands in the dark. Across the sand: a hooded shape — could be a farm boy, could be a murderer. The broker waves you down; he takes no fee, only a cut of the wagers.</div>
  <div class="story">${blood?`<b style="color:#9E1F1F">This is a blood match. Either man may die on the sand — ${esc(f.name)} included.</b> The purse is richer for it, and the city remembers.`
    :`An honor bout: it ends when a man yields or is knocked senseless. ${esc(f.name)} will come home — perhaps with a limp.`}</div>
  <div class="rowflex"><label>Wager on ${esc(f.name)}: <input type="number" id="gbet" value="0" min="0" max="${Math.max(0,Math.floor(S.darics))}" style="width:80px;font-family:VT323;font-size:19px"> darics (pays ×2)</label></div>
  <div class="rowflex" style="margin-top:8px"><button class="pixbtn ${blood?'red':'gold'}" data-a="pitgo" data-fid="${f.id}">Down the steps</button>
  <button class="pixbtn" data-a="closemodal">Walk away</button></div>`);
  RT.pitOpp=o; RT.pitBlood=blood;
}
function goPitFight(fid){
  const f=S.roster.find(x=>x.id===fid), o=RT.pitOpp;
  if(!f||!o||!fit(f)||S.pitDay===S.day){ closeModal(); return; }
  S.pitDay=S.day;
  const blood=!!RT.pitBlood;
  if(S.flags.fixedPit){ delete S.flags.fixedPit; o.stats.zur=Math.max(2,o.stats.zur-4); o.stats.charkh=Math.max(2,o.stats.charkh-4); }
  const bet=clamp(parseInt(($('gbet')||{}).value)||0,0,Math.floor(Math.max(0,S.darics)));
  if(bet) Econ.spend('wagers', bet, `wager on ${f.name} in the pit`);
  RT.pitOpp=null;
  closeModal();
  RT.econPitMatch=Econ.pitMatch(f);     // the broker pairs a bruised man with a bruised man (js/12-economy.js)
  beginFight({kind:'pit', type:blood?'blood':'honor', purse:Econ.pitPurse(blood), bet, mine:[f], opps:[o], houseName:'the pit',
    woundChance: blood?null:B.econ.pitWound, hpFloor: blood?0:B.econ.honorHpFloor});
  RT.econPitMatch=null;
}
/* ---- the fight's own dice ----
   Every gameplay roll in a bout (who blocks, dodges, crits, kneels, is roped or disarmed) comes from F.rng,
   seeded from the house RNG (S.rng) when the bout begins, so the same save replays the same fight.
   rnd() stays for purely visual randomness (blood spray, crowd, dust). */
function mkFightRng(){
  const seed=Math.floor(R()*4294967296)>>>0; let s=seed;
  const f=()=>{ const r=mulberry(s); s=r.s; return r.v; };
  f.seed=seed; return f;
}
function FR(){ if(RT._frng) return RT._frng(); const F=RT.fight; return F&&F.rng? F.rng() : rnd(); }   // _frng: the bout being built
/* the name on a man's tag: the whole name if it fits, else the first name ("Kohzad", not "Kohzad of t.") */
function arenaTag(name){
  name=String(name||'');
  const fits=s=>{ try{ return FX.measure? FX.measure(s,7)<=44 : s.length<=12; }catch(e){ return s.length<=12; } };
  if(fits(name)) return name;
  const art=/^(a|an|the)\s+/i.test(name);
  let s=name.replace(/^(a|an|the)\s+/i,'').split(/,|\s+(?:of|from|the)\s+/i)[0].trim();
  const w=s.split(/\s+/); s=art? w[w.length-1] : w[0];
  s=s.charAt(0).toUpperCase()+s.slice(1);
  return fits(s)? s : s.slice(0,10)+'.';
}
/* a khan's creature: the boss itself, or one of its adds (riders, div-lings, mirages) — js/15-bosses.js */
function isBossC(c){ return !!(c && (c.boss || c.add || (c.f && (c.f.boss || c.f.bossAdd)))); }
/* ---- combatants ---- */
function mkCombatant(f, side, i, n){
  const tr=f.traits||[], T=B.traits||{};
  const c = {
    f, side, name:f.name, tag:arenaTag(f.name), cls:f.cls,
    x: side==='L'? 130-(i*30) : 350+(i*30), y: 185+(i*30) - (n>1?14:0),
    dir: side==='L'?1:-1,
    hp: side==='L'? f.hp : maxHp(f), maxhp: maxHp(f),
    sta: 100, wTier: f.gear.weapon, wcond: side==='L'? f.wcond : 100, armed:true, temp:null,
    armor: armorRed(f), shield: B.classes[f.cls].shield && true, shieldT: f.gear.shield,
    state:'approach', cool: 700+FR()*700, swingT:0, frame:0, ft:0,
    throwT:0, kneel:false, dead:false, yielded:false, entangled:0, lassoT: 3000+FR()*2500,
    target:null, speed: 0.017+f.stats.charkh*0.0011, staMul:1,
    dmgMul:(side==='L'&&S.blessings.includes('bahram')?1.15:1),
    firstHit: side==='L'&&S.blessings.includes('atar'),
    // traits the fight core honours (C.traits describes each one)
    hot: tr.includes('hotblood'), proud: tr.includes('proud'), gentle: tr.includes('gentle'),
    ironjaw: tr.includes('ironjaw'), lionheart: tr.includes('lionheart'), coward: tr.includes('coward')
  };
  // Old Wound: some days the old pain slows him — rolled once per bout
  if(tr.includes('oldwound') && FR()<(T.oldwoundChance||0.35)){ c.aches=true; const m=T.oldwoundMul||0.85; c.speed*=m; c.staMul*=m; }
  // a seasoned rival's charms: a little more health and bite (genOppFighter sets f.oppEdge)
  if(side==='R' && f.oppEdge && !f.boss){
    const hp=Math.round(c.maxhp*(1+(f.oppEdge.hp||0))); c.hp+=hp-c.maxhp; c.maxhp=hp; c.dmgMul*=1+(f.oppEdge.dmg||0);
    c.guardCh=clamp(f.oppEdge.guard||0,0,0.25); }                 // a warded arm-band: turns aside a share of landing blows
  runHooks('combatantInit', c, f, side);
  return c;
}
function cWdmg(c){
  if(!c.armed) return c.temp? (c.temp==='dagger'?4.5:5.5) : 2.5;
  return (B.classes[c.cls].wdmg + c.wTier*2) * (0.7+0.3*clamp(c.wcond,0,100)/100);
}
function cCd(c){
  if(!c.armed) return c.temp? 520 : 450;
  return B.classes[c.cls].cd;
}
function cReach(c){
  if(!c.armed) return c.temp? 11 : 9;
  return B.classes[c.cls].reach;
}
function beginFight(cfg){
  RT.mode='arena';
  closePanel();
  const rng=mkFightRng();
  let Ls, Rs;
  RT._frng=rng;
  try{
    Ls=cfg.mine.map((f,i)=>mkCombatant(f,'L',i,cfg.mine.length));
    Rs=cfg.opps.map((f,i)=>mkCombatant(f,'R',i,cfg.opps.length));
  } finally { RT._frng=null; }
  RT.fight={
    cfg, all:[...Ls,...Rs], items:[], parts:[], stains:[], floats:[], ropes:[], pending:[],
    t:0, over:false, slowmo:0, crowd:30, shoutT:1500, result:null, endT:0,
    rng, seed:rng.seed, kills:[], paused:false
  };
  for(const c of RT.fight.all) if(c.f && S && S.roster.includes(c.f)) c.f.idle=0;   // a bout is action: the proud stop sulking
  runHooks('fightStart', RT.fight);
  // the duel pace for this bout (never for a khan trial): an even bout should run about B.duelSec of fight clock
  try{ const F=RT.fight, E=!F.bs ? boutEstimate(F) : null;
    if(E){ F.est=E; if(B.duelSec>0) F.pace=clamp((B.duelSec*1000-E.walk)/Math.max(1,E.ttk), 1, B.duelPaceMax||3); }
  }catch(e){ console.error('duel pace:', e); }
  AU.music(RT.fight.music||'fight'); Crowd.ensure(); Crowd.set(.18); AU.sfx('roarup'); Rain.set(0); RT.rainWant=-1;
  syncBars();
}
/* ---- impact effects (particles live on the fight clock, so slow-mo and hitstop apply) ---- */
function fSpawnBlood(x,y,n,big,dir){
  const F=RT.fight; if(!F) return; dir=dir||0; const sp=big?1.45:1;
  for(let i=0;i<n;i++) F.parts.push({k:'blood', x:x+(rnd()*4-2), y:y-12-rnd()*8, vx:(dir*(0.025+rnd()*0.07)+(rnd()*2-1)*0.035)*sp, vy:-(0.02+rnd()*0.08)*sp,
    g:.00042, t:1400, gy:y-2+rnd()*6, col:rndp(['#C0392B','#E0413A','#9E1F1F','#B32424']), s:rnd()<.3?2:1});
}
function fSpawnSpark(x,y){
  const F=RT.fight; if(!F) return;
  for(let i=0;i<7;i++) F.parts.push({k:'spark', x, y:y-18, vx:(rnd()*2-1)*.1, vy:-rnd()*.09, g:.0004, t:180+rnd()*140, col:rndp(['#FFF6C9','#FFFFFF','#F6E27A','#E3B93C'])});
  F.parts.push({k:'ring', x, y:y-18, t:90, life:90});
}
function arenaBurst(x,y,kind){
  const F=RT.fight; if(!F) return;
  if(kind==='blood') return fSpawnBlood(x,y+12,10,true,0);
  if(kind==='spark') return fSpawnSpark(x,y+18);
  if(kind==='star'){ F.parts.push({k:'star',x,y,t:84,life:84}); for(let i=0;i<4;i++) F.parts.push({k:'spark',x,y,vx:(rnd()*2-1)*.12,vy:(rnd()*2-1)*.08,g:0,t:110,col:'#FFF6C9'}); return; }
  if(kind==='dust'){ for(let i=0;i<4;i++) F.parts.push({k:'dust',x:x+(rnd()*8-4),y:y-rnd()*2,vx:(rnd()*2-1)*.02,vy:-.006-rnd()*.01,g:0,t:420+rnd()*260,life:680,col:rndp(['#EBD29A','#DDBF84','#CDAA6C'])}); return; }
  const cols=kind==='gold'?['#FFE27A','#E3B93C','#FFF6C9']:kind==='petal'?['#e05a7a','#f08aa0','#c02a4a']:['#F6ECC9'];
  for(let i=0;i<9;i++) F.parts.push({k:'spark',x,y,vx:(rnd()*2-1)*.07,vy:-rnd()*.1,g:.00025,t:500+rnd()*300,col:rndp(cols)});
}
/* floating combat text. kind: dmg|hurt|crit|heal|info|gold|xp|shout (col overrides the kind colour) */
function fFloat(x,y,txt,col,kind){
  const F=RT.fight; if(!F) return;
  kind=kind||(y<86?'shout':'info');
  const life=kind==='crit'?1300:kind==='shout'?1500:1100;
  F.floats.push({x,y,txt,col:col||FLOATCOL[kind]||'#F6ECC9',t:life,life,kind,vx:(rnd()*2-1)*0.006});
}
// a man on his knees (begging aman) is no longer a target
function enemiesOf(c){ return RT.fight.all.filter(o=>o.side!==c.side && !o.dead && !o.yielded && !o.kneel); }
/* ---- arena speed (1× / 2× / 4×, pause) — the fight clock only; the frame, camera, music and crowd run in real time ---- */
function fightSpeed(){
  if(RT.fightSpeed==null){ const v=+Store.get('persia_fightspeed'); RT.fightSpeed=(B.fightSpeeds||[1,2,4]).includes(v)?v:1; }
  return RT.fightSpeed;
}
function setFightSpeed(v){
  if(!(B.fightSpeeds||[1,2,4]).includes(v)) return;
  RT.fightSpeed=v; Store.set('persia_fightspeed', String(v));
  const F=RT.fight; if(F) F.paused=false;
}
function toggleFightPause(){ const F=RT.fight; if(!F||F.over||RT.modal) return; F.paused=!F.paused; AU.sfx('click'); }
function updateFight(dt){
  const F=RT.fight; if(!F) return;
  if(!F.fx) arenaFxInit(F);
  if(F.paused) return;                                  // everything holds, the frame still draws
  const n=(F.resolving||F.over)?1:fightSpeed();   // the verdict, kill-cam and result keep their own pace
  for(let i=0;i<n;i++){                                 // 2× and 4× run whole extra steps: the same rules, only faster
    fightStep(F,dt);
    if(RT.fight!==F || RT.modal || F.aman || F.resultShown) break;
  }
}
function fightStep(F,dt){
  if(F.stop>0){ F.stop=Math.max(0,F.stop-dt); fxTickFloats(F,dt); return; }   // hitstop: the world holds its breath
  const sim=dt*(F.slowmo>0?0.35:1);
  F.slowmo=Math.max(0,F.slowmo-dt);
  F.t+=sim;
  fxTick(F,dt,sim);
  F.ropes=F.ropes.filter(r=>(r.t-=sim)>0);
  F.shoutT-=dt;
  if(F.shoutT<=0){ F.shoutT=2200+rnd()*2600;
    if(F.crowd>40&&!F.over&&!F.noCrowd) fFloat(60+rnd()*360, 56+rnd()*20, rndp(C.shouts.hit), '#E3B93C'); }
  for(const it of F.items){
    if(it.air){ it.x+=it.vx*sim; it.y+=it.vy*sim; it.vy+=.00045*sim;
      if(it.y>=it.gy){ it.y=it.gy; it.air=false; AU.sfx('thud'); } }
  }
  if(F.over){
    F.endT+=dt;
    if(F.endT>2400 && !F.resultShown){ F.resultShown=true; showFightResult(); }
    return;
  }
  if(F.aman) return;
  // resolve swings that have finished their wind-up (fight-clock time, so slow-mo and pauses apply)
  if(F.pending.length){
    const due=F.pending.filter(h=>h.at<=F.t);
    if(due.length){ F.pending=F.pending.filter(h=>h.at>F.t); for(const h of due){ resolveHit(F,h.a,h.t,h.strikes); if(F.over) break; } }
  }
  const rng=F.rng||rnd, TR=B.traits||{};
  for(const c of F.all){
    if(c.dead) continue;
    c.ft+=sim; if(c.ft>240){ c.ft=0; c.frame++; }
    if(c.kneel||c.yielded) continue;
    // roped or stunned (c.entangled, from a lasso or a boss's blow): an Iron Jaw shakes it off twice as fast
    if(c.entangled>0){ c.entangled=Math.max(0,c.entangled-sim*(c.ironjaw?1/((B.traits&&B.traits.ironjawMul)||0.5):1)); continue; }
    // …and a khan's knockdown (js/15-bosses.js counts it down in c.bfx.kd) holds him half as long: the core drains
    // the extra half here, unless the bosses module says it handles Iron Jaw itself (F.bs.ironjawOwn)
    if(c.ironjaw && c.bfx && c.bfx.kd>0 && !(F.bs&&F.bs.ironjawOwn)) c.bfx.kd=Math.max(0, c.bfx.kd-sim*(1/((B.traits&&B.traits.ironjawMul)||0.5)-1));
    if(firstHook('combatantAI', c, F, sim)) continue;   // e.g. bosses run their own behaviour
    c.sta=clamp(c.sta + sim*0.006*(c.staMul||1)*(S.blessings.includes('rakhsh')&&c.side==='L'?2:1), 0, 100);
    c.cool-=sim;
    // trait tells, once each: the old pain today, hot blood cooling
    if(c.aches && !c._achesSaid && F.t>1900){ c._achesSaid=true; fFloat(c.x,c.y-50,'old wound aches','#FF9B7B','info'); }
    if(c.hot && !c._hotSaid && F.t>(TR.hotWindow||10000)){ c._hotSaid=true; fFloat(c.x,c.y-50,'hot blood cools','#9FD7FF','info'); }
    const foes=enemiesOf(c);
    if(!foes.length) continue;
    c.target=foes.reduce((a,b)=>dist(c,a||b)<dist(c,b)?a:b, c.target&&foes.includes(c.target)?c.target:foes[0]);
    const T=c.target, d=dist(c,T);
    c.dir=T.x>c.x?1:-1;
    // a badly hurt man may kneel and yield (per fight-clock second, so frame rate and arena speed don't change the odds)
    if(c.hp<c.maxhp*(c.coward?.3:.14) && !c.lionheart && c.state!=='flee' && c.state!=='pickup' && !F.aman   // one plea at a time
       && rng()<1-Math.pow(1-clamp((B.kneelPerSec||0.2)/duelPace(c,c.target),0,0.99), sim/1000)){
      c.kneel=true; AU.sfx('scream'); Crowd.burst();
      if(F.cfg.type==='blood'){ queueAman(c); break; } else { c.yielded=true; fFloat(c.x,c.y-44,'yields!'); }
      continue;
    }
    // disarmed: recover his own blade, or flee and beg the crowd — a Lion-Heart never flees: he walks
    // through the foe to his blade, or fights on with his fists
    if(!c.armed && !c.temp){
      const own=F.items.find(it=>it.owner===c&&!it.air);
      const foeNearOwn=own?foes.some(o=>dist(o,own)<36):true;
      if(c.lionheart){ if(own && c.state!=='pickup') c.state='pickup'; }
      else if(own && !foeNearOwn && c.state!=='pickup'){ c.state='pickup'; }
      else if(c.state!=='pickup' || !own) c.state='flee';
      if(c.state!=='pickup'){
        c.throwT+=sim;
        if(c.throwT>3300+(c.crowdAsked?2600:0)){ c.throwT=0; c.crowdAsked=true;
          if(F.crowd>25||rng()<.5){
            const fromX=rng()<.5?20+rng()*80:380+rng()*80;
            const kind=rng()<.35?'dagger':'club';
            F.items.push({x:fromX,y:46,gy:190+rng()*44,vx:(c.x-fromX)*0.00045,vy:-.04,air:true,kind,thrown:true});
            fFloat(fromX,52,rndp(C.shouts.throwin),'#E3B93C'); AU.sfx('whoosh'); Crowd.burst();
          }
        }
      }
      if(c.lionheart && c.state!=='pickup'){   // bare hands: grab a thrown-in club or dagger if he stands on one
        const near=F.items.find(it=>!it.air&&it.kind&&dist(c,it)<12);
        if(near){ c.temp=near.kind; F.items.splice(F.items.indexOf(near),1); fFloat(c.x,c.y-44,'armed again!','#9FE2A0'); Crowd.burst(); }
      }
    }
    if(c.state==='flee'){
      const away=c.x<T.x?-1:1;
      c.x+=away*c.speed*1.25*sim; c.y+=(((c.x*7)%50)+170-c.y)*0.002*sim;
      c.x=clamp(c.x,70,410); c.y=clamp(c.y,150,245);
      c.dir=away>0?1:-1;
      const near=F.items.find(it=>!it.air&&dist(c,it)<12);
      if(near){
        if(near.kind){ c.temp=near.kind; } else { c.armed=true; c.wTier=near.tier; }
        F.items.splice(F.items.indexOf(near),1); c.state='approach';
        fFloat(c.x,c.y-44,'armed again!','#9FE2A0'); Crowd.burst();
      }
      continue;
    }
    if(c.state==='pickup'){
      const own=F.items.find(it=>it.owner===c&&!it.air);
      if(!own){ c.state='approach'; continue; }
      if(dist(c,own)<10){ c.armed=true; c.wTier=own.tier; F.items.splice(F.items.indexOf(own),1); c.state='approach'; fFloat(c.x,c.y-44,'rearmed!','#9FE2A0'); }
      else { c.x+=Math.sign(own.x-c.x)*c.speed*1.15*sim; c.y+=Math.sign(own.y-c.y)*c.speed*.8*sim; }
      continue;
    }
    if(c.swingT>0){ c.swingT-=sim; if(c.swingT<=0) c.state='approach'; continue; }
    // kamandgir: the lasso
    if(c.cls==='kamandgir' && c.armed && !T.entangled){
      c.lassoT-=sim;
      if(c.lassoT<=0 && d<34 && d>12){
        c.lassoT=5200+rng()*2600;
        T.entangled=1100+c.f.stats.fan*25;                 // (an Iron Jaw works free twice as fast — see above)
        F.ropes.push({x1:c.x,y1:c.y-24,x2:T.x,y2:T.y-18,t:700});
        fFloat(T.x,T.y-44,T.ironjaw?'roped — shrugs!':'ROPED!','#E3B93C'); AU.sfx('whoosh'); Crowd.burst();
        F.crowd=clamp(F.crowd+5,0,100);
      }
    }
    const reach=cReach(c);
    if(d>reach+3){
      c.state='approach';
      const spd=c.speed*(c.sta<25?.6:1);
      c.x+=Math.sign(T.x-c.x)*spd*sim;
      c.y+=Math.sign(T.y-c.y)*spd*.7*sim;
      c.x=clamp(c.x,70,410); c.y=clamp(c.y,150,245);
    } else if(c.cool<=0){
      doAttack(c,T);
    } else {
      c.state = (T.swingT>0 && (c.shield||c.armed) && rng()<.55)?'block':'circle';
      if(c.state==='circle'){ c.y+=Math.sin(F.t*.002+c.x)*0.008*sim; }
    }
  }
  knockAndSeparate(F,sim);
  // a man left kneeling without a plea of his own (two fell in the same instant) yields: he must never hold the fight open
  for(const c of F.all) if(c.kneel&&!c.yielded&&!c.dead&&c!==F.aman) c.yielded=true;
  const Lup=F.all.some(c=>c.side==='L'&&!c.dead&&!c.yielded);
  const Rup=F.all.some(c=>c.side==='R'&&!c.dead&&!c.yielded);
  if(!Lup||!Rup){ endFight(Lup); }
}
/* ---- the duel pace: at the bell (beginFight) F.pace is set so an even bout runs about B.duelSec of fight clock
   (see boutEstimate below and B.duelSec). Part of the slowdown comes from longer recoveries between blows
   (B.duelCdShare), the rest from each landed blow taking a smaller bite. Khan trials (F.bs), bosses and their adds
   are never paced — their builder tunes them on their own terms. ---- */
function duelPace(a,t){
  const F=RT.fight; if((F&&F.bs) || isBossC(a) || isBossC(t)) return 1;
  let p=Math.max(1, F&&F.pace>0 ? F.pace : (+B.duelPace||1));
  // a long bout wears both men down: past duelLongMs of fight clock the pace eases back to the raw blow maths
  if(F && B.duelLongMs>0){ const u=(F.t-B.duelLongMs)/Math.max(1,+B.duelEaseMs||1); if(u>0) p=1+(p-1)*Math.max(0,1-u); }
  return p;
}
/* how long the bout would run on the raw blow maths (fight-clock ms): the walk to blade's reach, then the
   quicker side's time to fell the other (health ÷ the blows that land per second, after armour, guard and dodge) */
function boutEstimate(F){
  const up=c=>!c.dead&&!c.yielded&&!c.kneel;
  const L=F.all.filter(c=>c.side==='L'&&up(c)), R=F.all.filter(c=>c.side==='R'&&up(c));
  if(!L.length||!R.length) return null;
  const land=(a,t)=>{ const n=(a.cls==='dotigh'&&a.armed)?2:1, raw=(cWdmg(a)*(a.dmgMul||1)+a.f.stats.zur*0.35+1.5)*(n===2?0.62:0.85);
    const arm=t.armor+(t.shield?(t.shieldT||0)*0.4:0);
    const dodge=clamp((t.f.stats.charkh-a.f.stats.charkh)*0.02+0.08+(t.cls==='dotigh'?.05:0),0.03,0.32);
    return n*Math.max(1,raw-arm)*(1-dodge)*((t.shield||t.armed)?0.6:1); };
  const cyc=a=>Math.max(200, cCd(a)*(1.35-a.f.stats.charkh*0.02));
  const ttk=(A,D)=>{ let dps=0; for(const a of A){ let s=0; for(const t of D) s+=land(a,t); dps+=s/D.length/cyc(a); }
    return D.reduce((s,t)=>s+Math.max(1,t.hp),0)/Math.max(1e-6,dps); };
  const gap=Math.abs(L.reduce((s,c)=>s+c.x,0)/L.length - R.reduce((s,c)=>s+c.x,0)/R.length);
  const walk=Math.max(0,gap-14)/Math.max(0.01, L.reduce((s,c)=>s+c.speed,0)/L.length + R.reduce((s,c)=>s+c.speed,0)/R.length);
  return { walk, ttk:Math.min(ttk(L,R), ttk(R,L)) };
}
function duelCd(a,t){ return Math.pow(duelPace(a,t), clamp(+B.duelCdShare||0,0,1)); }
function duelBite(a,t){ return Math.pow(duelPace(a,t), -(1-clamp(+B.duelCdShare||0,0,1))); }
function doAttack(a,t){
  const F=RT.fight, TR=B.traits||{};
  a.state='attack'; a.swingT=260;
  // Hot-Blooded: after the first rush his wind goes 40% faster
  const hotTire=(a.hot && F.t>(TR.hotWindow||10000)) ? (TR.hotSta||1.4) : 1;
  a.sta=Math.max(0,a.sta-10*hotTire*(S.blessings.includes('rakhsh')&&a.side==='L'?.5:1));
  a.cool=cCd(a)*(1.35-a.f.stats.charkh*0.02)*(a.sta<25?1.5:1)*duelCd(a,t);
  const strikes = (a.cls==='dotigh'&&a.armed)? 2 : 1;
  for(let s=0;s<strikes;s++) F.pending.push({at:F.t+180+s*150, a, t, strikes});
}
function resolveHit(F,a,t,strikes){
      // a blow queued before the target knelt, yielded or was spared never lands — nor one from a man who is down
      if(!RT.fight||RT.fight!==F||F.over||t.dead||t.kneel||t.yielded||a.dead||a.yielded||a.kneel) return;
      if(dist(a,t)>cReach(a)+6){ AU.sfx('whoosh'); return; }
      const rng=F.rng||rnd, TR=B.traits||{}, k=duelBite(a,t);   // k < 1 in paced duels: per-hit wear, crowd & disarm odds shrink with the bite
      const blocking = !t.entangled && (t.state==='block' || (t.guardCh>0 && rng()<t.guardCh));
      const dodge = t.entangled?0:clamp((t.f.stats.charkh-a.f.stats.charkh)*0.02+0.08+(t.cls==='dotigh'?.05:0),0.03,0.32);
      if(rng()<dodge && !blocking){ fFloat(t.x,t.y-44,'dodge!',null,'info'); t.kbv=(t.kbv||0)+a.dir*0.025; arenaBurst(t.x,t.y,'dust'); return; }
      if(blocking){
        AU.sfx('clang'); fSpawnSpark((a.x+t.x)/2,(a.y+t.y)/2);
        FX.hitstop(45); FX.shake(0.1); t.sqx=1.08; t.sqy=0.94; t.kbv=(t.kbv||0)+a.dir*0.015;
        F.crowd=clamp(F.crowd+1*k,0,100);
        const aFan=a.f.stats.fan+((a.f.traits||[]).includes('cunning')?4:0);
        const tFan=t.f.stats.fan+((t.f.traits||[]).includes('cunning')?4:0);
        if(t.armed&&rng()<clamp(.05+(aFan-tFan)*.008 - (t.shield?0.02:0),.015,.18)*k) return disarm(t);
        if(a.armed&&rng()<.025*k) return disarm(a);
        a.wcond=Math.max(20,a.wcond-1*k);
        return;
      }
      let dmg=(cWdmg(a)*a.dmgMul + a.f.stats.zur*0.35 + rng()*3)*(strikes===2?0.62:0.85);
      if(a.hot && F.t<(TR.hotWindow||10000)) dmg*=1+(TR.hotDmg||0.18);         // Hot-Blooded: the first rush
      if(a.proud && F.crowd>(TR.proudCrowd||60)) dmg*=1+(TR.proudDmg||0.15);    // Proud: the crowd roars for him
      if(a.firstHit){ dmg*=1.6; a.firstHit=false; fFloat(t.x,t.y-48,'ATAR BURNS!','#F6A24A','info'); arenaBurst(t.x,t.y-24,'spark'); }
      const helm=t.f.gear?(t.f.gear.helmet|0):0;
      let crit=rng()<clamp(0.05+a.f.stats.fan*0.008 - helm*0.008, 0.01, 0.3);
      if(crit){ dmg*=Math.max(1.3, 1.8-helm*(B.helmCritCut||0)); }               // a good helm takes the edge off a crit
      if(t.entangled){ dmg*=1.3; }
      // hooks may change dmg (pre-armour), armour (e.g. piercing) or crit
      const hc={F, a, t, dmg, crit, armor: t.armor + (t.shield?t.shieldT*0.4:0)};
      runHooks('modifyHit', hc);
      crit=hc.crit; if(crit) AU.sfx('bell');
      const raw=Math.max(0, hc.dmg - hc.armor);                                // what the blow would take unpaced
      dmg=Math.max(hc.dmg>0?1:0, Math.round(raw*k));
      hc.dmg=dmg; hc.raw=raw;
      t.hp-=dmg;
      if(dmg>0 && a.side!==t.side) t.lastHitBy=a;
      runHooks('afterHit', hc);
      // the effects follow the blow's full weight, so a paced duel still hits hard; the number shows what it took
      fxHit(a,t,dmg,crit, dmg>0?Math.max(dmg,Math.round(raw)):0);
      AU.sfx('hit'); if(crit){ Crowd.burst(); F.slowmo=300; }
      F.crowd=clamp(F.crowd+(crit?5:2)*k*(S.blessings.includes('mithra')?1.4:1)*((a.f.traits||[]).includes('darling')?1.5:1),0,100);
      Crowd.set(.15+F.crowd*.004);
      if(a.armed) a.wcond=Math.max(20,a.wcond-(0.8+rng()*0.8)*k);
      if(raw>15&&rng()<.3*k&&t.armed&&!t.ironjaw) disarm(t);                  // an Iron Jaw never loses his blade to a big hit
      if(t.hp<=0){
        t.hp=0;
        if(F.cfg.type==='blood' && !a.gentle){ t.dead=true; recordKill(F,a,t); killFx(t); }
        else { t.yielded=true; t.kneel=true;                                   // honor bouts — and a Gentle Giant never kills
          fFloat(t.x,t.y-46,F.cfg.type==='blood'?'stays his hand!':'knocked out!',F.cfg.type==='blood'?'#9FE2A0':null,'info'); AU.sfx('scream');
          FX.hitstop(150); FX.shake(0.45); if(F.fx) F.fx.wave={t0:F.t,x:t.x}; }
      }
}
/* who killed whom: the killer's record (f.kills, shown in his sheet), c.killedBy and F.kills[] for the result */
function recordKill(F,a,t){
  if(!F||!t) return;
  t.killedBy=a||null;
  if(a && a.f && !a.f.boss) a.f.kills=(a.f.kills|0)+1;
  (F.kills||(F.kills=[])).push({ t:Math.round(F.t), by:a?a.name:null, byId:a&&a.f?a.f.id:null, bySide:a?a.side:null,
    victim:t.name, victimId:t.f?t.f.id:null, side:t.side });
}
function fxHit(a,t,dmg,crit,imp){
  imp=imp==null?dmg:imp;
  t.kbv=(t.kbv||0)+a.dir*clamp(0.018+imp*0.0016,0.018,0.06)*(crit?1.3:1)*(t.ironjaw?((B.traits||{}).ironjawMul||0.5):1);
  t.sqx=crit?1.26:1.18; t.sqy=crit?0.8:0.86; t.flashT=crit?110:80; t.hurtT=220;
  FX.hitstop(clamp(40+imp*4,40,140)+(crit?40:0));
  FX.shake(crit?0.42:clamp(0.12+imp*0.008,0.12,0.3));
  fSpawnBlood(t.x,t.y,Math.min(16,3+imp),crit,a.dir);
  arenaBurst((a.x+t.x)/2+a.dir*3, t.y-22, 'star');
  fFloat(t.x,t.y-46,'-'+dmg+(crit?'!':''), crit?FLOATCOL.crit:(t.side==='L'?FLOATCOL.hurt:FLOATCOL.dmg), crit?'crit':'dmg');
  if(crit) FX.flash('#FFF6DC',90);
}
/* knockback drift and separation steering, so bodies never stack on one another */
function knockAndSeparate(F,sim){
  for(const c of F.all){ if(!c.kbv) continue; if(!c.dead){ c.x+=c.kbv*sim; c.x=clamp(c.x,70,410); } c.kbv*=Math.pow(0.0025,sim/1000); if(Math.abs(c.kbv)<0.002) c.kbv=0; }
  const L=F.all.filter(c=>!c.dead), k=1-Math.pow(0.9,sim/16.7);
  for(let i=0;i<L.length;i++) for(let j=i+1;j<L.length;j++){
    const a=L[i], b=L[j], min=Math.max(a.side===b.side?16:13,(a.rad||0)+(b.rad||0));
    const dx=b.x-a.x, dy=(b.y-a.y)*1.6, d=Math.hypot(dx,dy);
    if(d>=min) continue;
    const push=(min-d)*k*0.5, nx=d>0.01?dx/d:(i%2?1:-1), ny=d>0.01?dy/d:0;
    if(!a.boss&&!a.noPush){ a.x=clamp(a.x-nx*push,70,410); a.y=clamp(a.y-ny*push*0.5,150,245); }
    if(!b.boss&&!b.noPush){ b.x=clamp(b.x+nx*push,70,410); b.y=clamp(b.y+ny*push*0.5,150,245); }
  }
}
function disarm(c){
  const F=RT.fight;
  if(!c.armed||!F) return;
  const rng=F.rng||rnd;                  // where the blade lands decides the scramble for it: the fight's dice
  F.items.push({x:c.x,y:c.y-12,gy:188+rng()*46,vx:(rng()*2-1)*.05,vy:-.06,air:true,owner:c,tier:c.wTier,cls:c.cls});
  c.armed=false; c.temp=null;
  AU.sfx('clang'); AU.sfx('scream'); Crowd.burst();
  fFloat(c.x,c.y-48,'DISARMED!','#FFD23E','crit');
  FX.hitstop(110); FX.shake(0.3); fSpawnSpark(c.x,c.y);
  F.crowd=clamp(F.crowd+6,0,100);
}
function killFx(t){
  const F=RT.fight;
  AU.sfx('scream'); AU.sfx('thud'); Crowd.burst(); F.slowmo=900;
  fSpawnBlood(t.x,t.y,26,true,-(t.dir||1));
  F.crowd=clamp(F.crowd+8,0,100);
  // the kill-cam: a freeze, a hard shake, a close cut in slow motion, the stands rising in a wave
  FX.hitstop(180); FX.shake(0.7); FX.flash('#FFF0E0',120);
  t.deadT=F.t; t.sqx=1.3; t.sqy=0.75;
  if(F.fx){ F.fx.killcam=GFXPREFS.reduce?0:1100; F.fx.kx=t.x; F.fx.ky=t.y; F.fx.wave={t0:F.t,x:t.x}; }
  if(!GFXPREFS.reduce) RT.letterWant=1;
}
/* the man who would strike the kneeling one down: whoever last cut him, else the nearest foe still standing */
function amanExecutioner(F,c){
  const up=o=>o && !o.dead && !o.yielded && !o.kneel && o.side!==c.side;
  if(up(c.lastHitBy)) return c.lastHitBy;
  const foes=F.all.filter(up);
  return foes.length? foes.reduce((a,b)=>dist(a,c)<=dist(b,c)?a:b) : null;
}
function queueAman(c){
  const F=RT.fight;
  F.aman=c;
  const mercyCrowd=F.crowd>55, ex=amanExecutioner(F,c), gentle=!!(ex&&ex.gentle);
  openModal(`<h2>AMAN! — the plea for mercy</h2>
  <div class="story">${esc(c.name)} ${c.side==='L'?'<b>of your house</b>':''} kneels in the bloody sand, one finger raised to the crowd. ${mercyCrowd?'The stands chant <b>"AMAN!"</b> — spare the brave!':'The stands howl <b>"TAMOOM KON!"</b> — finish it!'}</div>
  ${c.side==='R'&&gentle?`<div class="story muted">${esc(ex.name)} lowers his blade. A Gentle Giant does not strike a kneeling man, whatever the stands howl.</div>`:''}
  <div class="choices">
  ${c.side==='R'?`
    <button class="pixbtn gold" data-a="aman" data-v="spare">Spare him <span class="muted">(javanmardi — the city remembers mercy${mercyCrowd?', the crowd approves':''})</span></button>
    ${gentle?'':`<button class="pixbtn red" data-a="aman" data-v="kill">Death <span class="muted">(${mercyCrowd?'the crowd wanted mercy':'the crowd wants blood'})</span></button>`}`
  :`<button class="pixbtn" data-a="aman" data-v="accept">Accept his surrender — better shamed than dead</button>`}
  </div>`);
}
/* the answer to the plea (dispatcher case 'aman' in js/10-main.js) */
function resolveAman(v){
  const F=RT.fight, c=F&&F.aman;
  if(!c){ closeModal(); return; }
  F.aman=null; closeModal();
  const ex=amanExecutioner(F,c);
  if(v==='kill' && ex && ex.gentle) v='spare';                    // he will not do it
  if(v==='spare'){ c.yielded=true; S.mercies++; F.crowd=clamp(F.crowd+(F.crowd>55?10:-6),0,100);
    fFloat(c.x,c.y-46,'SPARED','#9FE2A0'); log('Mercy shown in the arena. The city talks of it warmly.'); }
  else if(v==='kill'){ c.dead=true; c.kneel=false; S.killsOrdered++; recordKill(F,ex,c); killFx(c);
    F.crowd=clamp(F.crowd+(F.crowd>55?-8:9),0,100); log('No mercy. The crowd got its blood.'); }
  else { c.yielded=true; fFloat(c.x,c.y-46,'yields'); }
  // blows already in the air at the kneeling man fall on empty sand (resolveHit checks), so drop them now
  F.pending=F.pending.filter(h=>h.t!==c && h.a!==c);
}
function endFight(playerWon){
  const F=RT.fight;
  F.over=true; F.result=playerWon;
  Crowd.set(.4); Crowd.burst();
  for(const c of F.all){ if(!c.dead&&!c.yielded&&((c.side==='L')===playerWon)){ c.state='celebrate'; } }
  AU.sfx('sting');
  runHooks('fightEnd', F, playerWon);
}
function showFightResult(){
  const F=RT.fight, cfg=F.cfg, won=F.result;
  let lines=[];
  const TR=B.traits||{};
  for(const c of F.all.filter(x=>x.side==='L')){
    const f=c.f;
    f.hp=Math.max(c.dead?0:6, Math.round(c.hp));
    f.wcond=Math.round(clamp(c.wcond-RI(4,10),15,100));
    if(c.dead){ f.dead=true; const by=c.killedBy&&c.killedBy.name;
      lines.push(`<b>${esc(f.name)}</b> died on the sand${by?` at the hands of ${esc(by)}`:''}. The drum will play the long farewell.`); S.roster.filter(x=>!x.dead).forEach(x=>x.stats.del=Math.max(1,x.stats.del-2)); }
    else if(c.yielded){ f.losses++;
      const wc=(cfg.woundChance!=null?cfg.woundChance:.5)*((f.traits||[]).includes('glassbones')?(TR.glassWound||1.3):1);   // Glass Bones: wounds come easier
      if(RC(Math.min(1,wc))){ wound(f,0); lines.push(`<b>${esc(f.name)}</b> yielded, and limps home (${f.wound} days hurt).`); } else lines.push(`<b>${esc(f.name)}</b> yielded with bones intact.`); f.stats.del=Math.max(1,f.stats.del-1); }
    else if(won){ f.wins++; f.fame+=3; f.stats.del=Math.min(20,f.stats.del+1);
      if(f.fame>=8&&!f.epithet){ f.epithet=RP(C.epithets); lines.push(`The crowd names <b>${esc(f.name)}</b>: "${f.epithet}"!`); } }
  }
  // the blood on our blades (progression pays the kill XP; the record lives in f.kills)
  const slain={};
  for(const k of (F.kills||[])) if(k.bySide==='L' && k.by){ (slain[k.byId||k.by]=slain[k.byId||k.by]||{by:k.by, id:k.byId, v:[]}).v.push(k.victim); }
  for(const key in slain){ const s=slain[key], f=S.roster.find(x=>x.id===s.id), n=f?f.kills|0:s.v.length;
    lines.push(`<b>${esc(s.by)}</b> slew ${s.v.map(esc).join(' and ')}${n>s.v.length?` — ${n} men have fallen to his blade`:n>1?'':' — his first kill'}.`); }
  // purses, wagers, Farr, the record and the games "heat" — all through the ledger (js/12-economy.js)
  const pay=Econ.settleFight(F, won, lines);
  let gold=pay.gold; const farr=pay.farr;
  // Greedy: he takes a tenth of every purse he fights for (never of the wager winnings)
  const purse=Math.max(0, gold-(won&&cfg.bet?cfg.bet*2:0));
  if(purse>0) for(const c of F.all){
    const f=c.f; if(!f || c.dead || !(f.traits||[]).includes('greedy') || !S.roster.includes(f)) continue;
    const cut=Math.max(1, Math.round(purse*(TR.greedyShare||0.1)));
    Econ.spend('wages', cut, `${f.name}'s share of the purse`); gold-=cut;
    lines.push(`<b>${esc(f.name)}</b> pockets his share of the purse: ${cut} darics.`);
  }
  F.gold=gold; F.farrGain=farr;
  runHooks('fightResult', F, lines, won);
  log(pay.log);
  openModal(`<h2>${pay.title}</h2>
  <div class="story">${pay.story}</div>
  <div class="story">${lines.join('<br>')||''}</div>
  <button class="pixbtn gold" data-a="fightdone">Back to the house</button>`);
  save();
}
/* ============================================================
   ARENA CONTROLS — speed 1×/2×/4×, pause, and "Resolve" for pit & exhibition bouts.
   Pixel buttons on the HUD layer (top right), hit-tested in logical 480×270 space so they work at
   every canvas scale; keys 1/2/3, Space and R do the same. The chosen speed is remembered (Store).
   ============================================================ */
const ACTRL={ x:401, y:4, w:75, h:19 };
function canResolve(F){ return !!(F && !F.over && !F.aman && !F.resolving && !F.bs && F.cfg && ['pit','exhibition','spar'].includes(F.cfg.kind)); }   // never in a khan trial
function arenaButtons(F){
  const out=[], y=ACTRL.y+3, h=13; let x=ACTRL.x+3;
  out.push({id:'pause', x, y, w:14, h, tip:F&&F.paused?'go on (space)':'pause (space)'}); x+=17;
  (B.fightSpeeds||[1,2,4]).forEach((s,i)=>{ out.push({id:'speed', v:s, x, y, w:16, h, tip:`fight speed ${s}× (key ${i+1})`}); x+=18; });
  if(canResolve(F)) out.push({id:'resolve', x:ACTRL.x, y:ACTRL.y+ACTRL.h+2, w:ACTRL.w, h:14, tip:'tell the bout at once (R)'});
  return out;
}
function arenaCtrlShown(F){ return !!(F && !F.over && RT.letterbox<0.3 && !RT.modal); }
function arenaButtonAt(x,y){
  const F=RT.fight; if(!arenaCtrlShown(F)) return null;
  return arenaButtons(F).find(b=>x>=b.x-1&&x<=b.x+b.w+1&&y>=b.y-1&&y<=b.y+b.h+1)||null;
}
function arenaPress(b){
  if(!b) return;
  if(b.id==='pause') toggleFightPause();
  else if(b.id==='speed'){ setFightSpeed(b.v); AU.sfx('click'); }
  else if(b.id==='resolve') resolveFight();
}
function arenaKey(e){
  const F=RT.fight; if(!F||RT.modal||e.ctrlKey||e.metaKey||e.altKey) return false;
  if(e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName||'')) return false;
  const sp=B.fightSpeeds||[1,2,4];
  if(e.key==='1'||e.key==='2'||e.key==='3'){ setFightSpeed(sp[+e.key-1]); AU.sfx('click'); return true; }
  if(e.key===' '){ if(e.preventDefault) e.preventDefault(); if(!e.repeat) toggleFightPause(); return true; }   // holding Space must not flicker the pause
  if((e.key==='r'||e.key==='R') && canResolve(F)){ if(!e.repeat) resolveFight(); return true; }
  return false;
}
try{ cv.addEventListener('click',e=>{
  if(RT.mode!=='arena'||!RT.fight||RT.modal) return;
  const r=cv.getBoundingClientRect(); if(!r.width||!r.height) return;
  const b=arenaButtonAt((e.clientX-r.left)/r.width*LOGW, (e.clientY-r.top)/r.height*LOGH);
  if(b){ AU.init(); arenaPress(b); }
}); }catch(e){ console.error('arena controls:', e); }
/* Resolve: run the same simulation to its end in one go — fixed fight-clock steps, sound muted, no hitstop or
   slow motion — stopping early if a man begs for aman (the plea still waits for you). The verdict and the
   result then play as usual. */
function resolveFight(){
  const F=RT.fight; if(!canResolve(F)||RT.modal) return false;
  const step=B.resolveStep||33, max=B.resolveMaxSteps||30000;
  const sfx=AU.sfx, burst=Crowd.burst, cset=Crowd.set;
  F.resolving=true; F.paused=false;
  AU.sfx=function(){}; Crowd.burst=function(){}; Crowd.set=function(){};
  let n=0;
  try{
    for(; n<max; n++){
      if(RT.fight!==F || F.over || F.aman || RT.modal) break;
      F.stop=0; F.slowmo=0;
      fightStep(F, step);
    }
  } finally { AU.sfx=sfx; Crowd.burst=burst; Crowd.set=cset; F.resolving=false; }
  F.resolvedSteps=(F.resolvedSteps||0)+n;
  // back to rest: no leftover shake, flash, kill-cam or stale numbers from the told part of the bout
  RT.trauma=0; RT.flash=null; RT.letterWant=0; RT.letterbox=0; F.stop=0; F.slowmo=0;
  if(F.fx){ F.fx.killcam=0; F.fx.intro=0; if(F.fx.cam){ F.fx.cam.z=1; F.fx.cam.hold=0; } }   // the camera cuts wide, no drift
  RT.camView=null;
  F.floats=[];
  if(Array.isArray(F._progFix)) F._progFix.length=0;   // (progression's cosmetic fix-ups point at floats that are gone)
  AU.sfx(F.over?'thud':'whoosh'); Crowd.set(.15+F.crowd*.004); if(F.over) Crowd.burst();
  return true;
}
/* draw the controls (called at the end of drawArena) */
function drawArenaControls(F){
  if(!arenaCtrlShown(F)){ return; }
  const bs=arenaButtons(F), mx=RT.mx, my=RT.my, sp=fightSpeed();
  const hov=(mx!=null&&my!=null)? bs.find(b=>mx>=b.x-1&&mx<=b.x+b.w+1&&my>=b.y-1&&my<=b.y+b.h+1) : null;
  const want=hov?'pointer':'default'; try{ if(cv.style.cursor!==want) cv.style.cursor=want; }catch(e){}
  onHud(()=>{
    px(ACTRL.x,ACTRL.y,ACTRL.w,ACTRL.h,'#1E1410'); px(ACTRL.x+1,ACTRL.y+1,ACTRL.w-2,ACTRL.h-2,'#2a1c12');
    px(ACTRL.x+1,ACTRL.y+1,ACTRL.w-2,1,HPAL.gold[2]); px(ACTRL.x+1,ACTRL.y+ACTRL.h-2,ACTRL.w-2,1,HPAL.gold[1]);
    for(const b of bs){
      const on=(b.id==='speed'&&b.v===sp&&!F.paused)||(b.id==='pause'&&F.paused), h=b===hov;
      if(b.id==='resolve'){
        px(b.x,b.y,b.w,b.h,'#1E1410'); px(b.x+1,b.y+1,b.w-2,b.h-2,h?'#23978d':'#1b6f68');
        px(b.x+1,b.y+1,b.w-2,1,h?'#9ff3ea':'#2fd4c4'); px(b.x+1,b.y+b.h-2,b.w-2,1,'#0f3a38');
        for(let k=0;k<2;k++){ const ax=b.x+b.w-15+k*5, ay=b.y+4; for(let r=0;r<3;r++){ px(ax+r,ay+r,1,6-2*r,'#F6ECC9'); } }   // ▸▸
        continue;
      }
      px(b.x,b.y,b.w,b.h,'#120a08');
      px(b.x+1,b.y+1,b.w-2,b.h-2, on?(b.id==='pause'?'#9E1F1F':HPAL.gold[3]):(h?'#4a3624':'#34261a'));
      px(b.x+1,b.y+1,b.w-2,1, on?(b.id==='pause'?'#e0485a':HPAL.gold[4]):(h?'#6a5038':'#4a3828'));
      if(b.id==='pause'){ const c=on?'#FFF1C0':'#E3CFA0', cx=b.x+Math.floor(b.w/2), cy=b.y+3;
        if(F.paused){ for(let r=0;r<4;r++) px(cx-2+r,cy+r,1,7-2*r,c); }             // ▶ : press to go on
        else { px(cx-3,cy,2,7,c); px(cx+1,cy,2,7,c); } }                           // ❚❚
    }
  });
  for(const b of bs){
    if(b.id==='speed'){ const on=b.v===sp&&!F.paused;
      txt(b.v+'×', b.x+b.w/2, b.y+10, {size:8, align:'center', col:on?'#1E1410':'#E3CFA0', outline:on?false:'#120a08'}); }
    else if(b.id==='resolve') txt('RESOLVE', b.x+5, b.y+10.5, {size:8, col:'#F6ECC9'});
  }
  if(hov) txt(hov.tip, ACTRL.x+ACTRL.w, (bs.some(b=>b.id==='resolve')?ACTRL.y+ACTRL.h+26:ACTRL.y+ACTRL.h+9), {size:7, align:'right', col:'#F6ECC9'});
  if(F.paused){
    onHud(()=>{ CTX.globalAlpha=0.8; px(170,124,140,26,'#120a08'); CTX.globalAlpha=1; px(170,124,140,1,HPAL.gold[3]); px(170,149,140,1,HPAL.gold[1]); });
    txt('PAUSED',240,138,{font:'ps',size:10,col:'#FFE27A',align:'center',ow:1});
    txt('space or the button to go on',240,147,{size:7,col:'#E3CFA0',align:'center'});
  }
}
/* the proud sulk when kept from the sand: −1 Del for every few days without a bout (never below 5) */
HOOKS.dayEnd.push(()=>{
  if(!S||S.ending) return;
  const every=(B.traits&&B.traits.proudIdle)||3;
  for(const f of S.roster){
    if(f.dead) continue;
    if(f.wound>0) continue;                         // a man mending his wounds is not being kept from the sand
    f.idle=(f.idle|0)+1;
    if((f.traits||[]).includes('proud') && f.idle>=every && f.idle%every===0 && f.stats.del>5){
      f.stats.del=Math.max(5,f.stats.del-1);
      log(`${f.name} sulks: ${f.idle} days without a bout. A proud man needs the sand (−1 Del).`);
    }
  }
});
HOOKS.load.push(S=>{ for(const f of (S.roster||[])) if(typeof f.idle!=='number') f.idle=0; });
function leaveArena(){
  RT.fight=null; RT.mode='ludus';
  try{ cv.style.cursor='default'; }catch(e){}
  AU.music('ludus'); Crowd.set(0);
  assignPosts(); RT.sprites=[];
  if(!S.nextGamesDay && S.day<B.YEAR_DAYS-8) scheduleNextGames();
  if(S.finaleStage===1){ S.finaleStage=2; openFinaleRound2(); return; }
  if(S.finaleStage===3){ finishFinale(); return; }
  syncBars();
}
/* ============================================================
   ARENA FX & DRAWING — camera, living crowd, gore, juice
   ============================================================ */
const CAMBAND=60;                       // when zoomed, the top 60 logical rows keep showing the stands
let ARENA_BG=null, ARENA_PIT=null;
const CROWDROBES=['#7a2424','#2B4C8C','#3F7044','#A4502E','#7A3060','#B7842B','#5A4632','#EDE3CB','#2FA7A0','#8a5a9a','#c46a2a'];
const PITROBES=['#3a2e2a','#4a3a30','#2e3440','#503028','#3a3a2a','#5a4632','#443040'];
function arenaFxInit(F){
  const pit=!!(F.cfg && F.cfg.kind==='pit');
  const fx=F.fx={ pit, decal:mkCanvas(LOGW,LOGH), crowd:[], front:[], throws:[], coins:[], cam:{z:1,x:0,y:76,hold:0}, intro:1200, killcam:0, wave:null, thrown:false, showQ:null };
  fx.dctx=ctxOf(fx.decal);
  if(pit){
    for(let row=0;row<2;row++) for(let x=5+row*4;x<LOGW-4;x+=8+Math.floor(rnd()*4)){ if(row===0&&x>208&&x<272) continue;
      fx.crowd.push({x, y:row?90:84, row, skin:rndi(0,5), robe:rndp(PITROBES), cap:rnd()<.65?3:0, capCol:rndp(['#2a2220','#3a2e28','#4a3a30','#30282a']), ph:rnd()*6.28, thr:rnd()}); }
  } else {
    for(let tier=0;tier<4;tier++){ const y=24+tier*14;
      for(let x=4+(tier%2)*3;x<LOGW-3;x+=6+Math.floor(rnd()*3)){ if(tier<2&&x>198&&x<282) continue;
        fx.crowd.push({x, y, row:tier, skin:rndi(0,5), robe:rndp(CROWDROBES), cap:rnd()<.45?1:(rnd()<.5?2:0), capCol:rndp(['#EDE3CB','#7a2424','#2B4C8C','#B7842B','#EDE3CB','#3F7044']), ph:rnd()*6.28, thr:rnd()}); } }
    for(let x=4;x<LOGW;x+=12+Math.floor(rnd()*6)) fx.front.push({x, h:8+Math.floor(rnd()*5), w:8+Math.floor(rnd()*3), ph:rnd()*6.28, cap:rnd()<.5});
  }
  return fx;
}
HOOKS.fightStart.push(F=>{ arenaFxInit(F); RT.letterWant=0; RT.letterbox=0; RT.camView=null; RT.trauma=0; });
function fxTickFloats(F,dt){ for(const fl of F.floats) fl.t-=dt; F.floats=F.floats.filter(f=>f.t>0); }
function stampBlood(fx,p){
  const g=fx.dctx; g.fillStyle=mixHex(p.col,'#5a0a0c',0.35);
  const x=Math.round(p.x), y=Math.round(p.y); g.fillRect(x,y,p.s+(rnd()<.3?1:0),1);
  if(p.s>1 && rnd()<.5){ g.fillStyle=mixHex(p.col,'#3a0608',0.5); g.fillRect(x+(p.vx>0?-1:p.s),y,1,1); }
}
function fxTick(F,dt,sim){
  const fx=F.fx;
  fxTickFloats(F,dt);
  for(const p of F.parts){
    p.t-=sim;
    if(p.k==='star'||p.k==='ring') continue;
    p.x+=p.vx*sim; p.y+=p.vy*sim; p.vy+=(p.g||0)*sim;
    if(p.k==='blood' && p.vy>0 && p.y>=p.gy){ stampBlood(fx,p); p.t=0; }
  }
  F.parts=F.parts.filter(p=>p.t>0);
  const k=1-Math.pow(0.0006,dt/1000);
  for(const c of F.all){
    c.sqx=(c.sqx||1)+(1-(c.sqx||1))*k; c.sqy=(c.sqy||1)+(1-(c.sqy||1))*k;
    if(c.flashT>0) c.flashT-=dt;
    if(c.hurtT>0) c.hurtT-=dt;
    if(c.ghost==null) c.ghost=c.hp;
    if(c.hp<c.ghost){ c.ghostHold=(c.ghostHold||0)+dt; if(c.ghostHold>420) c.ghost=Math.max(c.hp,c.ghost-c.maxhp*0.0009*dt); } else { c.ghost=c.hp; c.ghostHold=0; }
    const mv=Math.abs(c.x-(c._px==null?c.x:c._px))+Math.abs(c.y-(c._py==null?c.y:c._py));
    c.moving=mv>0.004*sim; c._px=c.x; c._py=c.y;
    if(c.state==='attack' && c._st!=='attack'){ c.sqx=0.9; c.sqy=1.1; }                 // gathering for the blow
    if(c.state==='attack' && c.swingT<=150 && !c._rel){ c._rel=true; c.sqx=1.14; c.sqy=0.9; }   // the release
    if(c.state!=='attack') c._rel=false;
    c._st=c.state;
    if(c.moving && (c.state==='flee'||Math.abs(c.kbv||0)>0.025) && rnd()<0.18) arenaBurst(c.x,c.y,'dust');
    else if(c.moving && c.state==='approach' && rnd()<0.035) F.parts.push({k:'dust',x:c.x-c.dir*3,y:c.y,vx:-c.dir*0.01,vy:-0.006,g:0,t:360,life:420,col:fx.pit?'#8a6a48':'#E0C48A'});
  }
  if(fx.wave && F.t-fx.wave.t0>1500) fx.wave=null;
  if(F.over) fxThrows(F);
  for(const th of fx.throws){ if(!th.done && F.t>=th.t0+th.dur){ th.done=true; landThrow(fx,th); } }
  fx.throws=fx.throws.filter(th=>!th.done);
}
/* end of the bout: petals and coins for a good show, rotten fruit for a dull one */
function fxThrows(F){
  const fx=F.fx; if(fx.thrown || F.endT<350) return;
  fx.thrown=true;
  const q=F.crowd>=60?'good':F.crowd<35?'dull':'mid'; fx.showQ=q;
  const win=F.all.filter(c=>!c.dead&&!c.yielded&&((c.side==='L')===!!F.result)), tgt=win.length?win:F.all;
  const n=q==='good'?34:q==='mid'?12:14;
  for(let i=0;i<n;i++){ const w=rndp(tgt), src=fx.crowd.length?rndp(fx.crowd):{x:rnd()*LOGW,y:60};
    const kind=q==='dull'?'fruit':(rnd()<(q==='good'?0.28:0.15)?'coin':'petal');
    fx.throws.push({kind, x0:src.x, y0:src.y-8, x1:clamp(w.x+(rnd()*2-1)*36,74,406), y1:clamp(w.y+(rnd()*2-1)*14,152,250), t0:F.t+i*(1500/n)+rnd()*80, dur:620+rnd()*420, h:28+rnd()*34}); }
  fFloat(240,64,q==='good'?'Glorious! Glorious!':q==='dull'?'Boo! Dull sport!':'Well fought!',q==='dull'?'#FF9B7B':'#FFE27A','shout');
}
function landThrow(fx,th){
  const g=fx.dctx, x=Math.round(th.x1), y=Math.round(th.y1);
  if(th.kind==='petal'){ g.fillStyle=rndp(['#e05a7a','#f08aa0','#c02a4a']); g.fillRect(x,y,2,1); g.fillStyle='#f6b0c0'; g.fillRect(x+1,y-1,1,1); }
  else if(th.kind==='fruit'){ g.fillStyle='#5a6a24'; g.fillRect(x-2,y,5,2); g.fillRect(x-1,y-1,3,1); g.fillStyle='#8a5a2a'; g.fillRect(x+1,y,2,1); g.fillRect(x-3,y+1,1,1); arenaBurst(x,y,'dust'); }
  else { fx.coins.push({x,y,ph:rnd()*6}); arenaBurst(x,y-2,'gold'); }
}
/* ---- the arena camera: frame the action; integer zooms only (snap, never smear) ---- */
function camZooms(){
  if(!GVIEW.int) return [2,1.5];
  const K=Math.round(GVIEW.K), out=[2]; let best=null;
  for(let m=K+1;m<2*K;m++){ const z=m/K; if(!best||Math.abs(z-1.5)<Math.abs(best-1.5)) best=z; }
  if(best) out.push(best); return out;
}
function arenaCam(F,dt){
  const fx=F.fx, cam=fx.cam, zs=camZooms();
  const live=F.all.filter(c=>!c.dead), set=live.length?live:F.all;
  let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
  for(const c of set){ x0=Math.min(x0,c.x); x1=Math.max(x1,c.x); y0=Math.min(y0,c.y); y1=Math.max(y1,c.y); }
  x0-=36; x1+=36; y0-=60; y1+=12;
  let cx=(x0+x1)/2, cy=(y0+y1)/2, want=1;
  for(const z of zs){ if(x1-x0<=LOGW/z && y1-y0<=(LOGH-CAMBAND)/z){ want=z; break; } }
  if(fx.intro>0){ fx.intro-=dt; want=1; }
  if(F.aman){ want=zs[0]; cx=F.aman.x; cy=F.aman.y-20; }
  if(fx.killcam>0){ fx.killcam-=dt; want=zs[0]; cx=fx.kx; cy=fx.ky-18; if(fx.killcam<=0) RT.letterWant=0; }
  else if(F.over && F.endT>450){ want=1; RT.letterWant=0; }
  if(fx.custom) want=1;   // khan trials: every telegraph on the field must stay in view
  let snap=false;
  if(want<cam.z || fx.killcam>0 && want!==cam.z){ cam.z=want; snap=true; cam.hold=0; }
  else if(want>cam.z){ cam.hold+=dt; if(cam.hold>650){ cam.z=want; snap=true; cam.hold=0; } }
  else cam.hold=0;
  const vw=LOGW/cam.z, vh=(LOGH-CAMBAND)/cam.z;
  const tx=clamp(cx-vw/2,0,LOGW-vw), ty=clamp(cy-vh/2,87,LOGH-vh);     // the band already shows the wall: start on the sand
  if(snap||cam.z===1){ cam.x=tx; cam.y=ty; }
  else { const e=Math.min(1,dt*0.006); cam.x+=(tx-cam.x)*e; cam.y+=(ty-cam.y)*e; }
  const K=GVIEW.K*cam.z; cam.x=Math.round(cam.x*K)/K; cam.y=Math.round(cam.y*K)/K;     // whole device pixels
  RT.camView = cam.z===1 ? null : {z:cam.z, x:cam.x, y:cam.y, band:CAMBAND, bandSrc:86-CAMBAND, split:86};
}
/* ---- baked backdrops ---- */
function bakeArenaBG(){
  const c=mkCanvas(LOGW,LOGH), old=CTX; CTX=ctxOf(c);
  try{
    const r=vsrng(17);
    // velarium: a striped awning against the sky
    px(0,0,LOGW,12,'#9cc8e6'); for(let x=0;x<LOGW;x+=12){ px(x,0,6,7,'#A93A3A'); px(x+6,0,6,7,'#EDE3CB'); px(x,7,6,1,'#7a2424'); px(x+6,7,6,1,'#c9bda4'); px(x+1,8,4,1,'#A93A3A'); px(x+7,8,4,1,'#EDE3CB'); }
    // four tiers of stone seating
    for(let k=0;k<4;k++){ const y=12+k*14; px(0,y,LOGW,11,k%2?'#9a8266':'#8e7760'); px(0,y+11,LOGW,3,'#cdb690'); px(0,y+11,LOGW,1,'#e0cca4'); px(0,y+10,LOGW,1,'#6e5a46');
      for(let x=(k*17)%23;x<LOGW;x+=23) px(x,y+1,1,9,'#7e6852'); }
    // the royal box
    px(198,0,84,40,'#3a1a2a'); px(200,2,80,36,'#5a2a44');
    for(let x=198;x<282;x+=8){ px(x,0,4,9,'#7A3060'); px(x+4,0,4,9,'#E3B93C'); } px(198,9,84,2,'#E3B93C');
    for(let x=200;x<280;x+=4) px(x,11,2,2+(x%8?0:1),'#E3B93C');
    px(202,11,3,28,'#EDE3CB'); px(275,11,3,28,'#EDE3CB'); px(202,11,1,28,'#fffaf0'); px(275,11,1,28,'#fffaf0');
    px(206,30,68,8,'#7a2424'); px(206,30,68,1,'#b8403a'); for(let x=208;x<272;x+=6) px(x,33,3,2,'#E3B93C');
    px(198,38,84,3,'#E3B93C'); px(198,41,84,1,'#8C5A12');
    // the podium wall: tile panels, gold rim, two gates
    px(0,68,LOGW,20,'#1B2F66'); px(0,68,LOGW,2,'#E3B93C'); px(0,70,LOGW,1,'#8C5A12'); px(0,86,LOGW,2,'#0f1a3a');
    for(let x=10;x<LOGW;x+=40){ px(x,73,30,10,'#2B4C8C'); px(x,73,30,1,'#4F7BC8'); drawStar8(x+15,78,4,'#2FA7A0','#EDE3CB','#15504c'); }
    for(const gx of [22,420]){ for(let x=0;x<38;x++){ const u=x/37*2-1, ay=Math.round(76-10*archH(u)); px(gx+x,ay,1,88-ay,'#140c10'); }
      for(let x=gx+3;x<gx+36;x+=5) px(x,70,1,18,'#4a4e58'); for(let y=74;y<88;y+=5) px(gx+2,y,34,1,'#3a3e48'); px(gx-1,66,40,2,'#E3B93C'); }
    // sand: dithered tones, the wall's shadow, raked rings, the painted boundary
    const SA=[[230,197,132],[218,182,117],[204,165,102],[184,147,90]];
    CTX.drawImage(bakeCanvas(LOGW,LOGH-88,(x,yy)=>{ const y=yy+88;
      const n=(Math.sin(x*0.07+y*0.11)+Math.sin(x*0.023-y*0.05)*1.4)*0.5, v=0.5+n*0.25+(r()-0.5)*0.35, b=BAYER4[(y&3)*4+(x&3)]/16;
      if(y<100 && b<(100-y)/13) return SA[3];
      return v>0.72?SA[0]:v>0.42?SA[1]:SA[2]; }),0,88);
    for(let k=1;k<6;k++) pxEllipse(240,178,40*k,16*k,k%2?'#d0ac6c':'#e2c388',false);
    pxEllipse(240,178,212,86,'#b8935a',false); pxEllipse(240,178,211,85,'#c9a05c',false); pxEllipse(240,178,204,80,'#EDE3CB',false);
  } finally { CTX=old; }
  return c;
}
function bakePit(){
  const c=mkCanvas(LOGW,LOGH), old=CTX; CTX=ctxOf(c);
  try{
    const r=vsrng(29);
    px(0,0,LOGW,94,'#241c1a');
    for(let y=0;y<92;y+=8){ const off=(y/8%2)*8; for(let x=-off;x<LOGW;x+=16){ const v=r(); px(x,y,15,7,v<.33?'#3a3230':v<.66?'#433a36':'#322a28'); px(x,y,15,1,'#4e4540'); } }
    for(let x=0;x<64;x++){ const u=x/63*2-1, ay=Math.round(40-22*archH(u)); px(208+x,ay,1,94-ay,'#0c0808'); }
    px(206,16,68,2,'#5a4a40');
    for(const tx of [70,160,320,410]){ px(tx-1,40,3,10,'#2e1c0e'); px(tx-3,38,7,3,'#4a3a30'); }
    // the rail
    px(0,90,LOGW,4,'#4a2e18'); px(0,90,LOGW,1,'#6e4a2a'); for(let x=6;x<LOGW;x+=30) px(x,86,3,8,'#3a2415');
    // packed earth floor with straw
    const PF=[[106,78,50],[122,90,58],[115,84,56]];
    CTX.drawImage(bakeCanvas(LOGW,LOGH-94,(x,yy)=>{ const y=yy+94, v=r(), b=BAYER4[(y&3)*4+(x&3)]/16; return v<0.3?PF[0]:(b<0.5?PF[1]:PF[2]); }),0,94);
    for(let i=0;i<260;i++){ const x=Math.floor(r()*LOGW), y=96+Math.floor(r()*170); px(x,y,2,1,r()<.5?'#b8963c':'#9a7a30'); }
    pxEllipse(240,180,190,72,'#5a3e26',false); pxEllipse(240,180,189,71,'#644630',false);
  } finally { CTX=old; }
  return c;
}
/* ---- the living crowd ---- */
function drawSpectator(s,up,arms,dark){
  const x=Math.round(s.x), y=s.y, h=(dark?6:3)+up, top=y-h, sk=SKINS[s.skin];
  const R=s.R||(s.R=colRamp(s.robe)), skD=s.skD||(s.skD=mixHex(sk,'#000000',0.3));
  px(x-2,top,5,h,R[2]); px(x-2,top,1,h,R[3]); px(x+2,top,1,h,R[1]);
  px(x-1,top-3,3,3,sk); px(x+1,top-2,1,1,skD);
  if(s.cap===1){ px(x-2,top-4,5,2,s.capCol); px(x-1,top-5,3,1,s.capCol); }
  else if(s.cap===2){ px(x-1,top-4,3,1,s.capCol); }
  else if(s.cap===3){ px(x-2,top-4,5,3,s.capCol); px(x-2,top-1,1,2,s.capCol); px(x+2,top-1,1,2,s.capCol); px(x-1,top-2,2,1,'#0c0808'); }
  else px(x-1,top-4,3,1,'#1a120b');
  if(arms){ const a=arms===2?5:3; px(x-3,top-a+1,1,a,sk); px(x+3,top-a+1,1,a,sk); }
}
function drawStands(F,now){
  const fx=F.fx, lvl=F.crowd;
  const wd=fx.wave?(F.t-fx.wave.t0)*0.42:0;
  for(const s of fx.crowd){
    let up=0, arms=0;
    if(fx.wave && Math.abs(Math.abs(s.x-fx.wave.x)-wd)<18){ up=2; arms=2; }
    else if(F.over && fx.showQ==='good'){ up=2; arms=(Math.floor(now/190+s.ph*3)%2)+1; }
    else if(F.over && fx.showQ==='dull'){ up=s.thr<0.3?2:0; arms=s.thr<0.15?1:0; }
    else if(lvl>60 && s.thr<(lvl-60)/40){ up=2; arms=(Math.floor(now/260+s.ph*2)%2)?2:1; }
    else if(lvl>30){ up=Math.sin(now*0.0125+s.ph)>0.35?1:0; }
    else if(Math.sin(now*0.002+s.ph*5)>0.97) up=1;
    drawSpectator(s,up,arms,fx.pit);
  }
  if(!fx.pit){ // the Satrap under his canopy, fanned by two attendants
    const fan=Math.floor(now/380)%2;
    px(236,24,9,13,'#5a2a6a'); px(236,24,1,13,'#7a4a8a'); px(235,36,11,2,'#E3B93C');
    px(238,19,5,5,SKINS[1]); px(238,22,5,3,'#1a120b'); px(237,13,7,6,'#E3B93C'); px(237,13,1,2,'#fff1a8'); px(239,12,1,1,'#E3B93C'); px(241,12,1,1,'#E3B93C'); px(243,12,1,1,'#E3B93C'); px(240,15,1,1,'#b8283c');
    for(const ax of [222,256]){ px(ax,26,5,11,'#EDE3CB'); px(ax+1,22,3,4,SKINS[3]); px(ax,21,5,1,'#EDE3CB');
      const fx0=ax+(ax<240?4:-3); px(fx0,14+fan,1,10,'#8E6538'); px(fx0-2,11+fan*2,5,4,'#2FA7A0'); px(fx0-1,11+fan*2,3,1,'#9ff3ea'); }
    // banners of the rival house and of ours along the wall
    const hc=(F.cfg.opps&&F.cfg.opps[0]&&F.cfg.opps[0].houseCol)||'#7a2424';
    for(let i=0;i<6;i++){ const bx=70+i*68, col=i%2?hc:'#1f8f86', R=colRamp(col), sw=Math.round(Math.sin(now*0.002+i)*1);
      px(bx,68,10,1,'#3a2415'); px(bx+sw,69,10,13,R[2]); px(bx+sw,69,1,13,R[3]); px(bx+sw,81,3,2,R[2]); px(bx+7+sw,81,3,2,R[2]); px(bx+3+sw,73,4,4,i%2?'#EDE3CB':'#E3B93C'); }
  } else { // torches on the pit walls
    for(const tx of [70,160,320,410]){ const fl=Math.floor(now/100+tx)%3; px(tx-2,33-fl,5,6+fl,'#E3742C'); px(tx-1,34-fl,3,4,'#F6C24A'); px(tx,32-fl,1,2,'#FFF1C0'); }
  }
}
function drawFrontRow(F,now){
  const lvl=F.crowd;
  for(const s of F.fx.front){ const b=lvl>45&&Math.sin(now*0.011+s.ph)>0?1:0, x=s.x, top=LOGH-s.h-b;
    px(x-Math.floor(s.w/2),top+4,s.w,s.h,'#1c120e'); px(x-2,top,5,5,'#1c120e'); px(x-2,top,5,1,'#3a2618');
    if(s.cap) px(x-3,top-1,7,2,'#2a1c14');
    if(lvl>70 && Math.sin(now*0.009+s.ph*3)>0.4){ px(x-5,top-3+b,1,5,'#1c120e'); px(x+5,top-3,1,5,'#1c120e'); } }
}
/* ---- the pit is lit by torches: a multiply light pass ---- */
function lightPit(now){
  if(!LSPR) bakeLightSprites();
  const L=LIGHTCTX; L.globalCompositeOperation='source-over'; L.globalAlpha=1; L.fillStyle='#6a5c70'; L.fillRect(0,0,LOGW,LOGH);
  L.globalCompositeOperation='lighter';
  for(const tx of [70,160,320,410]){ L.globalAlpha=0.8+0.2*Math.sin(now*0.017+tx); L.drawImage(LSPR.fire,tx-52,36-39); }
  L.globalAlpha=0.9; L.drawImage(LSPR.lamp,240-140,176-56*2,282,226);
  L.globalAlpha=1; L.globalCompositeOperation='source-over';
  CTX.globalCompositeOperation='multiply'; CTX.drawImage(LIGHTCV,0,0); CTX.globalCompositeOperation='source-over';
}
/* ---- arena drawing ---- */
function arenaPose(c,F){
  if(c.dead) return 'dead';
  if(c.kneel||c.yielded) return 'kneel';
  if(c.state==='attack') return c.swingT>150?'windup':'attack';
  if(c.state==='block') return 'block';
  if(c.state==='flee') return 'flee';
  if(c.state==='celebrate') return 'cheer';
  if(c.hurtT>0) return 'hurt';
  if((c.state==='approach'||c.state==='pickup') && c.moving) return 'walk';
  return 'idle';
}
function drawArena(dt){
  const F=RT.fight; if(!F) return;
  if(!F.fx) arenaFxInit(F);
  dt=dt||16;
  const fx=F.fx, now=performance.now();
  arenaCam(F,dt);
  const bg=fx.pit?(ARENA_PIT||(ARENA_PIT=bakePit())):(ARENA_BG||(ARENA_BG=bakeArenaBG()));
  fx.custom=!!firstHook('drawArenaBackdrop', F);   // a khan's wilderness replaces the stands and the sand
  if(!fx.custom){ CTX.drawImage(bg,0,0); drawStands(F,now); }
  CTX.drawImage(fx.decal,0,0);
  for(const c of F.all) if(c.dead){ const age=F.t-(c.deadT||F.t), r=Math.min(13,3+age*0.004);
    pxEllipse(c.x+2,c.y-1,r,Math.max(1,Math.round(r*0.34)),'#5e0c0e'); if(r>4) pxEllipse(c.x+1,c.y-2,r-3,Math.max(1,Math.round(r*0.34)-1),'#861818'); }
  for(const cn of fx.coins){ px(cn.x-1,cn.y-1,3,2,'#c8901e'); px(cn.x,cn.y-1,1,1,'#fff1a8'); if(Math.sin(now*0.006+cn.ph)>0.92) px(cn.x,cn.y-3,1,1,'#ffffff'); }
  // dropped and thrown-in weapons lie on the sand
  for(const it of F.items){ const x=Math.round(it.x), y=Math.round(it.y);
    if(!it.air){ CTX.globalAlpha=0.3; px(x-3,y+1,8,1,'#2a1408'); CTX.globalAlpha=1; }
    if(it.kind==='club'){ px(x-3,y-2,8,3,'#6e4a2a'); px(x+2,y-3,4,4,'#8E6538'); px(x-3,y-2,8,1,'#ab8150'); }
    else if(it.kind==='dagger'){ px(x-2,y-1,6,1,'#c6ccd4'); px(x-3,y-2,1,3,'#E3B93C'); px(x+3,y-1,1,1,'#ffffff'); }
    else { const R=BLADE_RAMP[clamp(it.tier|0,0,4)]; px(x-5,y-1,9,1,R[2]); px(x-5,y-2,8,1,R[3]); px(x+4,y-2,1,1,R[4]); px(x-7,y-3,1,4,'#E3B93C'); px(x-9,y-1,2,1,'#6e4a2a');
      if(Math.sin(now*0.005+x)>0.9) px(x,y-3,1,1,'#ffffff'); } }
  // drop shadows and team rings
  for(const c of F.all){ if(c.dead||c.noRing) continue; const rx=c.rad||10;
    CTX.globalAlpha=0.3; pxEllipse(c.x+2,c.y,rx-1,3,'#2a1406'); CTX.globalAlpha=0.85;
    pxEllipse(c.x,c.y,rx,3,c.side==='L'?'#2fd4c4':'#e0485a',false); CTX.globalAlpha=1; }
  runHooks('drawArenaGround', F);      // ground-level telegraphs, props, markers (under the fighters)
  // the fighters, back to front
  const stopShake=F.stop>0?(Math.floor(now/28)%2?1:-1):0;
  for(const c of F.all.slice().sort((a,b)=>a.y-b.y)){
    const pose=arenaPose(c,F);
    if(firstHook('drawCombatant', c, pose)) continue;
    const ox=(pose==='attack'?c.dir*2:0)+(c.hurtT>0&&F.stop>0?stopShake:0);
    const fr=pose==='walk'||pose==='flee'?c.frame:pose==='cheer'?Math.floor(now/260):Math.floor(F.t/620);
    drawBig(c.x+ox,c.y,{skin:c.f.skin,tunic:c.f.tunic,houseCol:c.side==='R'?c.f.houseCol:null,hair:c.f.hair,beard:c.f.beard,
      cls:c.cls, gear:c.f.gear, pose, frame:fr, dir:c.dir, noWeapon:!c.armed&&!c.temp, temp:c.temp, hideShield:!c.shield, rank:gfxRank(c.f),
      sx:c.sqx||1, sy:c.sqy||1, tint:c.flashT>0?'#FFFFFF':null, tintA:0.85, bandage:c.side==='L'&&c.f.wound>0});
    if(c.entangled>0){ for(let i=0;i<3;i++) pxEllipse(c.x,c.y-14-i*5+((Math.floor(now/90)+i)%2),8,2,i%2?'#c9a664':'#9a7a44',false); }
  }
  // lasso throws: a sagging rope, pixel-stepped
  for(const r of F.ropes){ let px0=r.x1, py0=r.y1;
    for(let i=1;i<=12;i++){ const t=i/12, x=lerp(lerp(r.x1,(r.x1+r.x2)/2,t),lerp((r.x1+r.x2)/2,r.x2,t),t), y=lerp(lerp(r.y1,(r.y1+r.y2)/2-8,t),lerp((r.y1+r.y2)/2-8,r.y2,t),t);
      pxLine(px0,py0,x,y,'#c9a664'); px0=x; py0=y; } }
  // particles
  for(const p of F.parts){
    if(p.k==='star'){ const f=1-p.t/p.life, s=f<0.34?3:f<0.67?2:1, x=Math.round(p.x), y=Math.round(p.y), col=f<0.5?'#FFFFFF':'#FFE27A';
      px(x-s*2,y,s*4+1,1,col); px(x,y-s*2,1,s*4+1,col); if(s>1){ px(x-s,y-s,1,1,col); px(x+s,y-s,1,1,col); px(x-s,y+s,1,1,col); px(x+s,y+s,1,1,col); } continue; }
    if(p.k==='ring'){ pxEllipse(p.x,p.y,4,4,'#FFFFFF',false); continue; }
    if(p.k==='dust'){ CTX.globalAlpha=clamp(p.t/p.life,0,1)*0.7; const s=p.t<p.life*0.5?3:2; px(p.x,p.y,s,s,p.col); CTX.globalAlpha=1; continue; }
    px(p.x,p.y,p.s||1,p.s||1,p.col); if(p.k==='spark'&&p.t>120) px(p.x-p.vx*16,p.y-p.vy*16,1,1,p.col);
  }
  // things thrown from the stands, in flight
  for(const th of fx.throws){ const u=(F.t-th.t0)/th.dur; if(u<0||u>=1) continue;
    const x=lerp(th.x0,th.x1,u), y=lerp(th.y0,th.y1,u)-th.h*4*u*(1-u), sp=Math.floor(u*8)%2;
    if(th.kind==='petal') px(x,y,sp?2:1,sp?1:2,'#f08aa0'); else if(th.kind==='coin') px(x,y,sp?2:1,2,'#E3B93C'); else { px(x-1,y-1,3,3,'#6a7a2a'); px(x,y-1,1,1,'#8a9a3a'); } }
  if(fx.pit) lightPit(now); else if(!fx.custom) drawFrontRow(F,now);
  runHooks('drawArenaOverlay', F);     // above the fighters: storms, vision masks, boss HUD
  /* ---- crisp layer: name tags, HP bars with a ghost drain, floating numbers ---- */
  const verdict=F.over && F.endT>250;
  for(const c of F.all){ if(c.dead||c.noTag||verdict) continue;
    const ours=c.side==='L', hp=clamp(c.hp/c.maxhp,0,1), gh=clamp((c.ghost==null?c.hp:c.ghost)/c.maxhp,0,1), st=clamp(c.sta/100,0,1);
    FX.ui((D,X,Y,K)=>{ const w=Math.round(24*K), h=Math.max(2,Math.round(2.5*K)), x=X-Math.round(w/2), y=Y-Math.round(5*K), u=Math.max(1,Math.round(K/2));
      D.fillStyle='#120a08'; D.fillRect(x-u,y-u,w+2*u,h+2*u+u*2);
      D.fillStyle='#F6ECC9'; D.fillRect(x,y,Math.round(w*gh),h);
      D.fillStyle=ours?'#3fcf8e':'#e0485a'; D.fillRect(x,y,Math.round(w*hp),h);
      D.fillStyle='rgba(255,255,255,.35)'; D.fillRect(x,y,Math.round(w*hp),u);
      D.fillStyle='#2FA7A0'; D.fillRect(x,y+h+u,Math.round(w*st),u);
    }, c.x, c.y-41, true);
    txt(c.tag||arenaTag(c.name), c.x, c.y-41, {size:7, align:'center', col:ours?'#9ff3ea':'#ffb0b8', world:true, dy:-7});
  }
  for(const fl of F.floats){
    const age=clamp(fl.life-fl.t,0,fl.life), a=clamp(fl.t/(fl.life*0.35),0,1);
    // the pop in four fixed steps, so the text-sprite cache holds a handful of sizes instead of one per frame
    let sc=age<60?0.75:age<130?1.125:age<200?1.375:age<260?1.25:1;
    const rise=16*(1-Math.pow(1-clamp(age/800,0,1),2)), size=fl.kind==='crit'?15:fl.kind==='dmg'?12:fl.kind==='shout'?8:9;
    if(fl.kind==='shout'){ sc=1; }
    txt(fl.txt, fl.x+fl.vx*age, fl.y-rise, {size, align:'center', col:fl.col, alpha:a, scale:sc, world:true, ow:fl.kind==='crit'?1:0.5});
  }
  /* ---- HUD: fight plaque, crowd meter, the verdict ---- */
  const kind=F.cfg.kind, label=kind==='pit'?'THE PIT':kind==='finale'?'NOWRUZ — ROUND '+(F.cfg.round||1):(F.cfg.houseName||'THE GAMES').toUpperCase();
  const plaque=RT.letterbox<0.3 && !fx.custom, crowdHud=!fx.custom;   // khan trials carry their own HUD and have no stands
  onHud(()=>{ const w=Math.min(220,Math.round(Math.max(FX.measure(label,8),FX.measure('HONOR MATCH',6)))+16);
    if(plaque){ px(4,4,w,19,'#1E1410'); px(5,5,w-2,17,'#2a1c12'); px(5,5,w-2,1,HPAL.gold[2]); px(5,21,w-2,1,HPAL.gold[1]); }
    if(!crowdHud) return;
    const cw=150, cx=Math.round(240-cw/2), lv=clamp(F.crowd/100,0,1);
    px(cx-2,254,cw+4,12,'#1E1410'); px(cx-1,255,cw+2,10,'#2a1c12'); px(cx+36,258,cw-40,5,'#0e0a08');
    const fillW=Math.round((cw-40)*lv), col=lv>0.6?'#FF9B3B':lv>0.3?'#E3B93C':'#8aa0b8';
    px(cx+36,258,fillW,5,col); px(cx+36,258,fillW,1,lv>0.6?'#FFE27A':'#fff1a8');
    for(let i=1;i<4;i++) px(cx+36+Math.round((cw-40)*i/4),257,1,7,'#5a4028');
    if(lv>0.6) for(let i=0;i<3;i++){ const fxp=cx+36+fillW-2-i*5, h=2+((Math.floor(now/90)+i)%3); px(fxp,257-h,2,h,'#FF9B3B'); } });
  if(plaque){ txt(label,12,15,{size:8,col:'#F6ECC9'});
    txt(F.cfg.type==='blood'?'BLOOD MATCH':'HONOR MATCH',12,21,{size:6,col:F.cfg.type==='blood'?'#FF7B6B':'#7DE0D2'}); }
  if(crowdHud) txt('CROWD',240-75+4,264,{size:8,col:'#F6ECC9'});
  // the opening card: who stands on the sand, then the signal to begin
  if(!F.over && F.t<1700){
    const L=F.all.filter(c=>c.side==='L').map(c=>(c.tag||arenaTag(c.name)).toUpperCase()).join(' & '), R=F.all.filter(c=>c.side==='R').map(c=>(c.tag||arenaTag(c.name)).toUpperCase()).join(' & ');
    const a=F.t<1150?clamp(F.t/200,0,1):clamp(1-(F.t-1150)/300,0,1);
    if(a>0 && F.t<1150){ onHud(()=>{ CTX.globalAlpha=a*0.85; px(90,100,300,22,'#120a08'); px(90,100,300,1,HPAL.gold[3]); px(90,121,300,1,HPAL.gold[1]); CTX.globalAlpha=1; });
      txt(L,232,115,{size:10,col:'#9ff3ea',align:'right',alpha:a}); txt('vs',240,115,{size:8,col:'#E3B93C',align:'center',alpha:a}); txt(R,248,115,{size:10,col:'#ffb0b8',alpha:a}); }
    if(F.t>=1150){ const u=(F.t-1150)/550, sc=u<0.075?1.375:u<0.15?1.25:u<0.225?1.125:1;   // three pop steps (text cache)
      txt(F.cfg.type==='blood'?'TO THE DEATH!':'BEGIN!',240,120,{font:'ps',size:12,col:'#FFE27A',align:'center',alpha:clamp(1.4-u*1.4,0,1),scale:sc,ow:1}); }
  }
  if(verdict){
    const u=clamp((F.endT-250)/260,0,1), w=Math.round(220*u), t=F.result?'VICTORY!':'DEFEAT', y0=98;
    onHud(()=>{ px(240-w/2,y0,w,30,'#1E1410'); px(240-w/2,y0+2,w,26,F.result?'#5a3a08':'#3a0a10'); px(240-w/2,y0+2,w,1,F.result?'#E3B93C':'#b8283c'); px(240-w/2,y0+27,w,1,F.result?'#8C5A12':'#6a1018');
      if(u>=1){ for(const s of [-1,1]){ const ex=240+s*(w/2+2); px(ex-(s<0?6:0),y0+4,6,22,'#1E1410'); px(ex-(s<0?5:1),y0+6,4,18,F.result?'#8C5A12':'#6a1018'); } } });
    if(u>0.6) txt(t,240,y0+22,{font:'ps',size:16,col:F.result?'#FFD86A':'#FF6B6B',align:'center',ow:1,shadow:'#05030a',sd:1.5});
  }
  drawArenaControls(F);
}
