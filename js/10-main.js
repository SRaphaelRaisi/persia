'use strict';
/* ============================================================
   EVENTS, FINALE, ENDINGS, TITLE, LOOP
   ============================================================ */
function fireEvent(){
  const pool=[];
  for(const e of C.events){
    if(e.when&&!e.when(S)) continue;
    const alive=S.roster.filter(f=>!f.dead);
    if(e.need&&alive.length<e.need) continue;
    for(let i=0;i<(e.w||1);i++) pool.push(e);
  }
  if(!pool.length) return;
  const e=RP(pool);
  const alive=S.roster.filter(f=>!f.dead);
  const ctx={ a:alive[0]||null, b:alive[1]||null };
  if(alive.length) ctx.a=RP(alive);
  if(e.need>=2){ ctx.a=alive[0]; ctx.b=alive[1]; }
  RT.evCtx={e,ctx};
  const text=typeof e.t==='function'?e.t(ctx):e.t;
  openModal(`<h2>A matter at the gate</h2><div class="story">${text}</div>
  <div class="choices">${e.ch.map((c,i)=>`<button class="pixbtn" data-a="ev" data-i="${i}">${c.l}</button>`).join('')}</div>`);
}
function resolveEvent(i){
  const {e,ctx}=RT.evCtx; const ch=e.ch[i];
  if(ch.eff){ for(const k in ch.eff){
    if(k==='darics')S.darics+=ch.eff[k]; if(k==='food')S.food=Math.max(0,S.food+ch.eff[k]);
    if(k==='water')S.water=Math.max(0,S.water+ch.eff[k]); if(k==='farr')S.farr=Math.max(0,S.farr+ch.eff[k]);
    if(k==='satrap')S.favor.satrap=clamp(S.favor.satrap+ch.eff[k],-100,100); } }
  if(ch.run) ch.run(ctx);
  const r=typeof ch.r==='function'?ch.r(ctx):ch.r;
  log(`Event: ${ch.l.replace(/\(.*?\)/g,'').trim()}`);
  openModal(`<h2>So it goes</h2><div class="story">${r}</div><button class="pixbtn gold" data-a="closemodal">Continue</button>`);
  RT.evCtx=null; syncBars();
}
/* ---- Nowruz: the invitation, two blood bouts, and the year's ending (campaign-owned) ---- */
function openFinale(){
  if(!S||S.ending) return;
  const endYear=(typeof Campaign.endYear==='function')? Campaign.endYear : doEnding;
  const khans=(typeof Campaign.cleared==='function')? Campaign.cleared() : 0;
  const khanNeed=(B.campaign&&B.campaign.inviteKhans)||4;
  const invited=(typeof Campaign.invited==='function')? Campaign.invited() : S.farr>=B.finaleFameNeed;
  if(!invited){
    return endYear('lamps',`Nowruz came, and the heralds of the Grand Tournament rode past your gate. The invitation went to houses of greater name: you stood at ${Math.floor(S.farr)} Farr of ${B.finaleFameNeed}, with ${khans} of the ${khanNeed} khans that would have opened the lists.`);
  }
  const fitters=S.roster.filter(fit);
  if(!fitters.length) return endYear('lamps','Nowruz came with your invitation gilded and ready, and not one man fit to stand. The herald moved down his list without pausing.');
  S.finaleStage=1;
  AU.music('nowruz'); AU.sfx('fanfare');
  openModal(`<h2>NOWRUZ — THE GRAND TOURNAMENT</h2>
  <div class="story">The haft-sin is laid in every house in the city, the naqqareh sounds from the gatehouse, and the summons is gilded and real: your house is called to the great arena before the Satrap of Satraps. Two bouts stand between your champion and the title <b>JAHAN-PAHLEVAN — Champion of the World</b>: first <b>Puladvand, champion of the Black Lion</b>, then <b>Tahmtan of Turan, champion of champions</b>. Both are blood matches. The whole city is on the stands.</div>
  ${khans?`<div class="story muted">The heralds read out the road your house walked this year: ${khans} of the seven khans. The stands answer each one.</div>`:''}
  <div class="story">Choose your champion:</div>
  <div class="choices">${fitters.map(f=>`<button class="pixbtn" data-a="finalepick" data-fid="${f.id}">${esc(f.name)}${f.epithet?' "'+esc(f.epithet)+'"':''} — ${B.classes[f.cls].n}, hp ${Math.floor(f.hp)}/${maxHp(f)}</button>`).join('')}</div>`);
}
function startFinaleRound(fid, round){
  const f=S.roster.find(x=>x.id===fid); if(!f) return;
  S.finaleChampion=fid;
  const tier=5.4+round*1.1+(S.diff==='legend'?.8:0)-(S.diff==='story'?.9:0);
  const name=round===1?'Puladvand, champion of the Black Lion':'Tahmtan of Turan, champion of champions';
  const o=genOppFighter(tier,name,'#3A2B22');
  closeModal();
  beginFight({kind:'finale', type:'blood', purse:round===1?180:400, bet:0, mine:[f], opps:[o], houseName:round===1?'Nowruz — the first bout':'Nowruz — the final', round});
}
function openFinaleRound2(){
  const f=S.roster.find(x=>x.id===S.finaleChampion);
  if(!f||f.dead||S.lastFinaleLost){ return finishFinale(); }
  S.finaleStage=2;
  AU.music('nowruz');
  const healed=(typeof Campaign.hasRelic==='function') && Campaign.hasRelic('whitediv');
  if(healed){ f.hp=maxHp(f); f.wound=0; }
  openModal(`<h2>THE FINAL</h2>
  <div class="story">${esc(f.name)} stands bloodied but standing. Across the sand waits the last name on the list: Tahmtan of Turan, champion of champions, who has never once knelt. The Satrap of Satraps himself leans forward.</div>
  ${healed?`<div class="story">The Shah's own physicians attend a hero of the Seventh Khan between the bouts: ${esc(f.name)} walks out whole.</div>`:''}
  <div class="choices"><button class="pixbtn gold" data-a="finalego2">Send ${esc(f.name)} out one last time</button>
  <button class="pixbtn red" data-a="finaleforfeit">Forfeit — keep your champion alive</button></div>`);
}
function finishFinale(){
  S.finaleStage=0;
  const endYear=(typeof Campaign.endYear==='function')? Campaign.endYear : doEnding;
  const champ=S.roster.find(x=>x.id===S.finaleChampion);
  if(S.finaleWon){
    endYear('jahan',`${champ?champ.name+(champ.epithet?' "'+champ.epithet+'"':''):'Your champion'} kneels before the Satrap of Satraps and rises JAHAN-PAHLEVAN — Champion of the World. The arm-ring is bound on. The word goes out from the city to every road in the world: the ${S.house} has raised the champion of the age. ${S.mercies>S.killsOrdered?'And they tell, too, of a house that spared the beaten: javanmardi, the old code, kept whole.':'They speak of your house with awe, and a little fear.'}`);
  } else {
    endYear('lamps',`The Grand Tournament went to another house this year. ${champ&&champ.dead?'Your champion did not leave the sand, and the drum plays the long farewell.':'Your champion lives, and that is its own victory.'}`);
  }
}
const ENDINGS={
  jahan:{t:'JAHAN-PAHLEVAN', col:'#E3B93C'},
  lamps:{t:['','ONE LAMP BURNS','TWO LAMPS BURN','THREE LAMPS BURN','FOUR LAMPS BURN'], col:['','#C9A46A','#2FA7A0','#E3742C','#E3B93C']},
  quiet:{t:'THE YEAR TURNS', col:'#2FA7A0'},
  fallen:{t:'THE DRUM FALLS SILENT', col:'#C0392B'}
};
function showEnding(){
  RT.mode='ending';
  const key=S.ending.key, E=ENDINGS[key]||ENDINGS.quiet;
  let n=S.ending.lamps|0;
  if((key==='lamps'||key==='jahan') && !n && typeof Campaign.lamps==='function'){ const L=Campaign.lamps(); n=L.lamps; S.ending.points=L.points; S.ending.parts=L.parts; }
  if(key==='lamps') n=clamp(n||1,1,4);
  const title=Array.isArray(E.t)? E.t[n] : E.t, col=Array.isArray(E.col)? E.col[n] : E.col;
  const showLamps=(key==='lamps'||key==='jahan') && n>0;
  AU.music(key==='fallen'?'doom':(key==='jahan'||n>=3)?'nowruz':'title'); Rain.set(0); RT.rainWant=-1;
  if(key==='jahan') AU.sfx('fanfare'); else if(key==='lamps') AU.sfx('zang');
  closePanel();
  $('topbar').hidden=true; $('bottombar').hidden=true;
  if(RT.modal){ RT.modal=null; $('modalwrap').hidden=true; }
  const parts=Array.isArray(S.ending.parts)? S.ending.parts : [];
  openModal(`<h2 style="color:${col}">${title}</h2>
  ${showLamps?`<div class="camp-lamps"><canvas id="endlamps" width="160" height="56"></canvas><div class="muted">${n} of 4 lamps · ${S.ending.points|0} of 21 points</div></div>`:''}
  <div class="story">${esc(S.ending.note)}</div>
  ${showLamps&&parts.length?`<div class="camp-tally">${parts.map(p=>`<span>${esc(p.l)} <b>${p.p}/${p.max}</b></span>`).join('')}</div>`:''}
  <div class="story muted">Day ${S.day} · ${S.stats.wins} wins, ${S.stats.losses} losses · ${S.mercies} mercies shown · Farr ${Math.floor(S.farr)}</div>
  <button class="pixbtn gold" data-a="newrun">Begin a new year</button>`);
  const cvL=$('endlamps');
  if(cvL && typeof Campaign.drawLamps==='function'){
    const loop=ts=>{ if(RT.mode!=='ending'||!cvL.isConnected||$('modalwrap').hidden) return;
      try{ Campaign.drawLamps(cvL, n, ts||0); }catch(e){ console.error('lamps:', e); return; }
      requestAnimationFrame(loop); };
    loop(0);
  }
}
function showTitle(){
  RT.mode='title'; S=null; Rain.set(0); RT.rainWant=-1;
  $('title').hidden=false; $('topbar').hidden=true; $('bottombar').hidden=true;
  const has=!!Store.get('persia_rt3');
  $('titlemenu').innerHTML=`
    ${has?'<button class="pixbtn gold" data-a="continue">CONTINUE</button>':''}
    <button class="pixbtn" data-a="new" data-v="story">NEW — STORY (gentler)</button>
    <button class="pixbtn" data-a="new" data-v="pahlevan">NEW — PAHLEVAN</button>
    <button class="pixbtn" data-a="new" data-v="legend">NEW — LEGEND (cruel)</button>
    <button class="pixbtn dark" data-a="renamehouse">HOUSE: <span id="hname">${esc(RT.houseName||'House of Piruz')}</span></button>`;
  AU.music('title');
}
function startRun(diff){
  $('title').hidden=true;
  newGame(RT.houseName||'House of Piruz', diff);
  RT.mode='ludus'; RT.sprites=[]; RT.ludusFx=[];
  AU.music('ludus'); AU.sfx('sting');
  syncBars();
  if(S.flags.humbleName) toast('"A humble name," the Morshed says, smiling. The best banner is none.');
  setTimeout(()=>startTutorial(false), 500);
}
/* ---- settings panel ---- */
function openSettingsPanel(){
  openPanel(`<h2>Settings</h2>
  <h3>Sound</h3>
  <div class="rowflex">
    <label>Master <input type="range" min="0" max="1" step=".05" value="${AU.vols.master}" data-vol="master"></label>
    <label>Music <input type="range" min="0" max="1" step=".05" value="${AU.vols.music}" data-vol="music"></label>
    <label>Effects <input type="range" min="0" max="1" step=".05" value="${AU.vols.sfx}" data-vol="sfx"></label>
    <label><input type="checkbox" ${AU.vols.mute?'checked':''} data-a="mutetog"> mute all</label>
  </div>
  <h3>Display</h3>
  <div class="rowflex"><label><input type="checkbox" ${shakeOn()?'checked':''} ${GFXPREFS.reduce?'disabled':''} data-a="shaketog"> screen shake &amp; flashes in fights</label>
    ${GFXPREFS.reduce?'<span class="muted">(off — your system asks for reduced motion)</span>':''}</div>
  <h3>Help</h3>
  <div class="rowflex"><button class="pixbtn gold" data-a="tutstart">Replay the tutorial</button>
    <button class="pixbtn small" data-a="guidetips" title="The Morshed points out each new thing again, the first time you meet it">Show first-time tips again</button></div>
  <div class="muted" style="margin-top:6px">Quick reminders:
    <ul style="margin:4px 0 0 18px;line-height:1.4">
      <li>1 day ≈ 24 seconds at 1×. Use Pause / 1× / 2× / 3× top-right (Spacebar pauses).</li>
      <li>Click a fighter for his sheet; drag him between posts.</li>
      <li>In the sheet, <b>right-click his body</b> (press and hold, on a touch screen) to upgrade armour &amp; weapon, piece by piece.</li>
      <li>Earn darics from the <b>Games</b> (scheduled — see the strip under the top bar), the <b>Pit</b> (free, once a day; honor bouts end in a knockout, not a death) and <b>exhibitions</b> (spar two of your own men for the crowd).</li>
      <li>Bouts and drills bring levels: his two most-drilled skills and their ceilings rise, a perk every second level, a new sash every two. The <b>Builders</b> and the Morshed's <b>Teachings</b> (from day 6) strengthen the whole house.</li>
      <li>The <b>Daftar</b> (L) shows where every daric went and how many days your coin, bread and water will last. The <b>Journal</b> (J) keeps every letter.</li>
      <li>An unpaid tax becomes arrears. Leave arrears unpaid through the next tax and the Satrap gives three days before he takes the deed. The Sarraf lends in a pinch.</li>
      <li>The <b>Haft Khan</b> (K): seven trials open through the year. Clear 4 of them, or reach ${B.finaleFameNeed} Farr, to be invited to Nowruz.</li>
    </ul></div>
  <h3>Keys</h3>
  ${typeof Guide!=='undefined'&&Guide.keysHTML?Guide.keysHTML():''}
  ${runHooks('settingsPanel').filter(Boolean).join('')}
  <h3>Run</h3>
  <div class="rowflex"><button class="pixbtn red small" data-a="abandon">Abandon this run</button></div>`);
}
/* ---- tutorial ---- */
/* ---- guided, demonstrative tutorial: point at a thing, wait for the player to do it, say a word about it.
   Only the core loop (drills at the posts, the sheet, the gear doll, the Market, the Pit); everything else is
   explained the first time the player meets it (first-time tips — js/16-guide.js decides when).
   A step: {msg (text or fn), target, ev (wait for Coach.notify(ev)), test (ev only counts when true; a step whose
   test already holds is passed over), skipIf, run, pos ('left'|'bottom': where the bubble sits)}. ---- */
function touchScreen(){ try{ return !!(window.matchMedia&&window.matchMedia('(pointer:coarse)').matches); }catch(e){ return false; } }
const INTRO=[
 {msg:"Welcome, master of the house. Let me show you the few things that matter on the first day. Time is paused until we are done.", run:()=>{ if(S){ S.speed=0; syncBars(); } }},
 {msg:"These are your pahlevans, each at his training post. Click one to open his sheet.", target:{canvasFighter:true}, ev:'openFighter'},
 {msg:()=>`Give him a drill: ${touchScreen()?'tap':'click'} any one. He works it at his post every day, and that skill climbs.`, target:{el:()=>{ const b=document.querySelector('#panel [data-a="train"]'); return b&&b.parentElement; }}, ev:'train'},
 {msg:()=>`Now his kit: ${touchScreen()?'press and hold':'RIGHT-CLICK'} a piece of him to forge it one tier stronger. Try the helm or the blade.`, target:{dom:'#doll'}, ev:'upgear', skipIf:()=>!S||S.darics<B.gearCost[0]},
 {msg:"Good. Close his sheet with the X.", target:{dom:'#panel .closex'}, ev:'closePanel'},
 {msg:"Coin, bread and water all come in through the Gate, the arch on the right. Open it (the Market button below works too).", target:{canvas:[404,92,66,58]}, ev:'gate'},
 {msg:"Click the Market tab.", target:{dom:'#panel [data-a="gatetab"][data-v="market"]'}, ev:'gate', test:()=>RT.gateTab==='market'},
 {msg:"The Market: every man eats one bread and drinks one water a day, so buy before the jars run dry. Now the Pit tab.", target:{dom:'#panel [data-a="gatetab"][data-v="pit"]'}, ev:'gate', test:()=>RT.gateTab==='pit', pos:'bottom'},
 {msg:"The Pit is free, one bout a day, and an honor bout never kills: your steady purse. Below it, an exhibition lets your men spar for the crowd. Close the Gate when you are ready.", target:{dom:'#panel .pitmode'}, ev:'closePanel', pos:'bottom'},
 {msg:"This strip foretells the next seven days: the tax, the Games, the trials, the rain. Hover a day to read it.", target:{dom:'#omenstrip .al-omens'}, skipIf:()=>!document.querySelector('#omenstrip .al-omens')},
 {msg:"That is the heart of it. Trouble shows up at the top right of the hall; the Ledger (L), the Journal (J) and the Haft Khan (K) I will show you when you first need them. Press Play!", target:{dom:'#topbar [data-a="speed"][data-v="1"]'}, ev:'resume', pos:'left'}
];
function startTutorial(force){ if(!force && Store.get('persia_tutdone')) return; closePanel(); Coach.start(INTRO); }
function canvasRect(x,y,w,h){ const r=cv.getBoundingClientRect(), sx=r.width/480, sy=r.height/270; return {x:r.left+x*sx, y:r.top+y*sy, w:w*sx, h:h*sy}; }
/* The Coach draws both the tutorial and the first-time tips ("a word from the Morshed").
   tipShow(msg, target, {ctx, key, pos, need}) — ctx 'hall'|'bar'|'panel'|'modal'|'arena': the tip goes away by itself
   when its context does (the panel closes, the fight ends...); need() returns the element it explains (gone → tip gone).
   A tip pauses time while it is up: the day clock in the hall, the fight clock in the arena (a held breath). */
const Coach={
  active:false, mode:null, steps:[], i:0, tip:null, box:null, bub:null, paused:false, prevSpeed:1, shownAt:0,
  dom(){ if(this.box) return; this.box=document.createElement('div'); this.box.id='coachbox';
    this.bub=document.createElement('div'); this.bub.id='coachbubble';
    this.bub.setAttribute('role','dialog'); this.bub.setAttribute('aria-live','polite'); this.bub.setAttribute('aria-label','A word from the Morshed');
    // a click on the bubble must not fall through to the hall's building hit-test (a window mouseup) underneath it
    this.bub.addEventListener('mouseup',e=>{ if(!RT.drag&&!RT.press) e.stopPropagation(); });
    document.body.appendChild(this.box); document.body.appendChild(this.bub); },
  safe(fn){ if(typeof fn!=='function') return false; try{ return !!fn(); }catch(e){ return false; } },
  start(steps){ if(this.active&&this.mode==='tip') this.got(); this.dom(); this.mode='guide'; this.steps=steps; this.i=0; this.active=true; this.showStep(); },
  showStep(){
    let s=this.steps[this.i];
    while(s && (this.safe(s.skipIf) || (s.ev && s.test && this.safe(s.test)))){ this.i++; s=this.steps[this.i]; }   // already done, or not possible
    if(!s){ this.end(); return; }
    if(s.run) try{ s.run(); }catch(e){}
    this.build(s,false); },
  tipShow(msg,target,opts){
    if(this.active||!msg) return false;
    this.dom(); this.mode='tip'; this.active=true; this.tip={msg,target,opts:opts||{}}; this.shownAt=performance.now();
    this.pause(); this.build(this.tip,true); return true; },
  pause(){ this.paused=false; const o=(this.tip&&this.tip.opts)||{};
    if(!S||o.ctx==='arena'||RT.mode!=='ludus'||!(S.speed>0)) return;
    this.prevSpeed=S.speed; S.speed=0; this.paused=true; syncBars(); },
  unpause(){
    if(this.paused&&S&&S.speed===0){                                 // (also when the tip left because a fight began)
      let crit=false; try{ crit=(Alerts.active?Alerts.active():[]).some(a=>a.tier==='crit'); }catch(e){}
      if(!crit){ S.speed=this.prevSpeed||1; syncBars(); } }        // danger arrived under the tip: stay paused
    this.paused=false; },
  build(s,isTip){
    const gated=!isTip && !!s.ev;
    let msg=s.msg; if(typeof msg==='function'){ try{ msg=msg(); }catch(e){ msg=''; } }
    const step=isTip?'':`<span class="cbstep">${this.i+1} / ${this.steps.length}</span>`;
    this.bub.innerHTML=`<div class="cb">${isTip?'<div class="cbk">A word from the Morshed</div>':''}${msg}<div class="cbrow">${
      isTip? `<span class="cbhint">${s.opts&&s.opts.ctx==='arena'?'the fight waits':'time waits'}</span><button class="pixbtn small gold" data-a="coachgot">Got it</button>`
      : gated? `<span class="cbhint">▲ try it to go on ${step}</span><button class="cbskip" data-a="coachskip">skip tour</button>`
      : `<button class="cbskip" data-a="coachskip">skip</button>${step}<button class="pixbtn small gold" data-a="coachnext">${this.i>=this.steps.length-1?'Done':'Next ▶'}</button>`
    }</div></div>`;
    this.bub.classList.add('on'); this.bub.classList.toggle('tip',!!isTip); this.box.classList.add('on'); this._seen=null; this.render();
  },
  targetEl(s){ const t=s&&s.target; if(!t) return null; let el=null;
    if(t.dom) el=document.querySelector(t.dom); else if(typeof t.el==='function'){ try{ el=t.el(); }catch(e){ el=null; } }
    return el&&el.isConnected? el : null; },
  notify(ev){ if(!this.active||this.mode!=='guide') return; const s=this.steps[this.i]; if(s&&s.ev===ev&&(!s.test||this.safe(s.test))) this.next(); },
  next(){ this.i++; if(this.i>=this.steps.length) this.end(); else this.showStep(); },
  got(){ if(!this.active) return; const wasTip=this.mode==='tip'; this.active=false; this.mode=null; this.tip=null; this.hide();
    if(wasTip){ this.unpause(); if(typeof Guide!=='undefined'&&Guide.closed) Guide.closed(); } },
  skip(){ this.end(); },
  end(){ const wasGuide=this.mode==='guide'; this.active=false; this.mode=null; this.tip=null;
    if(S){ Store.set('persia_tutdone','1'); if(S.speed===0){ S.speed=1; syncBars(); } if(wasGuide&&typeof Guide!=='undefined'&&Guide.introDone) Guide.introDone(); }
    this.hide(); },
  hide(){ if(this.box){ this.box.classList.remove('on'); this.box.style.display='none'; } if(this.bub) this.bub.classList.remove('on','tip'); },
  // a tip whose context has gone (the panel closed, the fight ended, the thing it points at vanished) goes too
  tipAlive(){ const o=(this.tip&&this.tip.opts)||{};
    const has=()=>{ if(!o.need) return true; try{ const el=o.need(); return !!(el&&el.isConnected); }catch(e){ return false; } };
    switch(o.ctx){
      case 'arena': return RT.mode==='arena'&&!!RT.fight&&!RT.fight.over&&performance.now()-this.shownAt<20000;
      case 'modal': return RT.mode==='ludus'&&!!RT.modal&&has();
      case 'panel': return RT.mode==='ludus'&&!!RT.panel&&!RT.modal&&has();
      default: return RT.mode==='ludus'&&has();   // a bar or hall tip goes once the thing it points at is gone
    } },
  rectFor(s){ if(!s||!s.target) return null; const t=s.target;
    if(t.canvasFighter){ const sp=RT.sprites&&RT.sprites[0]; return sp? canvasRect(sp.x-14,sp.y-46,28,48):null; }
    if(t.canvas){ return canvasRect(t.canvas[0],t.canvas[1],t.canvas[2],t.canvas[3]); }
    const el=this.targetEl(s); if(!el) return null;
    const r=el.getBoundingClientRect(); if(r.width||r.height) return {x:r.left,y:r.top,w:r.width,h:r.height};
    // a box with no box of its own (display:contents — an action-bar row such as the Morshed's calls): frame its children
    let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
    for(const ch of el.children||[]){ const q=ch.getBoundingClientRect(); if(!(q.width||q.height)) continue;
      x0=Math.min(x0,q.left); y0=Math.min(y0,q.top); x1=Math.max(x1,q.right); y1=Math.max(y1,q.bottom); }
    return x1>x0? {x:x0,y:y0,w:x1-x0,h:y1-y0} : null; },
  render(){ if(!this.active||!this.box) return;
    if(!S){ this.active=false; this.mode=null; this.tip=null; this.hide(); return; }
    if(this.mode==='tip'&&!this.tipAlive()){ this.got(); return; }
    const s = this.mode==='tip'? this.tip : this.steps[this.i];
    const el=this.targetEl(s);          // a target below the fold of a scrolling panel is brought into view (once per element)
    if(el&&el!==this._seen){ this._seen=el; if(el.scrollIntoView){ try{ el.scrollIntoView({block:'nearest', inline:'nearest'}); }catch(e){} } }
    const rect=this.rectFor(s);
    if(rect){ this.box.style.display='block'; this.box.style.left=(rect.x-5)+'px'; this.box.style.top=(rect.y-5)+'px'; this.box.style.width=(rect.w+10)+'px'; this.box.style.height=(rect.h+10)+'px'; }
    else this.box.style.display='none';
    const W=window.innerWidth, H=window.innerHeight, bw=Math.min(300, W-16), bh=this.bub.offsetHeight||130;
    this.bub.style.width=bw+'px';
    let bx,by;
    // pos (a step's own, or a tip's opts.pos): 'left' of the target, or down at the 'bottom' edge of the screen so the
    // bubble does not cover what it explains (the Market's jars, the Pit's terms, the alert stack)
    let pos=s&&(s.pos||(s.opts&&s.opts.pos));
    if(pos==='left'&&rect&&rect.x-bw-12<8) pos='bottom';           // no room on the left (a phone): the bottom edge instead
    if(pos==='left'&&!rect) pos='top';
    if(rect&&pos==='left'){ bx=rect.x-bw-12; by=rect.y; }
    else if(rect&&pos==='bottom'&&H-bh-8>rect.y+rect.h+4){ bx=clamp(rect.x+rect.w/2-bw/2,8,W-bw-8); by=H-bh-8; }
    else if(rect){ bx=clamp(rect.x+rect.w/2-bw/2,8,W-bw-8); by=rect.y+rect.h+12; if(by+bh>H-8) by=Math.max(8,rect.y-bh-12); }
    else if(pos==='top'){ const st=$('stage'), r=st?st.getBoundingClientRect():{top:0}; bx=clamp(W/2-bw/2,8,W-bw-8); by=Math.max(8,r.top+10); }
    else { bx=clamp(W/2-bw/2,8,W-bw-8); by=Math.min(H*0.5, H-bh-8); }
    by=clamp(by, 8, Math.max(8, H-bh-8));        // never off the edge of the screen
    this.bub.style.left=bx+'px'; this.bub.style.top=by+'px';
    if(this.mode==='tip'&&this.tip.opts.ctx==='arena'&&RT.fight) RT.fight.stop=Math.max(RT.fight.stop||0,48);   // the fight holds its breath
  }
};
/* a first-time tip from any module: the guide (js/16-guide.js) decides when it may be shown and may say it better */
function firstTip(key,msg,target){ if(!S) return; if(!S.tipsSeen) S.tipsSeen={};
  if(typeof Guide!=='undefined'&&Guide.push){ Guide.push(key,msg,target); return; }
  if(S.tipsSeen[key]||Coach.active) return; if(Coach.tipShow(msg,target,{ctx:'hall'})) S.tipsSeen[key]=true; }
/* ---- dispatcher ---- */
document.body.addEventListener('click',e=>{
  const el=e.target.closest('[data-a]'); if(!el||el.disabled) return;
  const a=el.dataset.a, v=el.dataset.v, fid=el.dataset.fid;
  AU.init(); if(a!=='ev') AU.sfx('click');
  const F=fid?S&&S.roster.find(x=>x.id===fid):null;
  switch(a){
    case 'continue': if(load()){ $('title').hidden=true; RT.mode='ludus'; RT.sprites=[]; assignPosts(); AU.music('ludus'); if(S.ending){showEnding();} syncBars(); } break;
    case 'new': startRun(v); break;
    case 'renamehouse': { const n=prompt('Name your house:', RT.houseName||'House of Piruz'); if(n){ RT.houseName=n.slice(0,28); const h=$('hname'); if(h)h.textContent=RT.houseName; } } break;
    case 'newrun': closeModal(); Store.del('persia_rt3'); showTitle(); break;
    case 'abandon': Guide.confirm({ title:'Abandon this run?', body:`The save of the ${esc(S?S.house:'house')} is erased and this year ends here. There is no undo.`,
        yes:'Abandon the run', no:'Keep playing', onYes:()=>{
          ModalQueue.clear(); if(RT.modal) closeModal();
          if(Coach.active){ Coach.active=false; Coach.mode=null; Coach.tip=null; Coach.hide(); }
          closePanel(); Store.del('persia_rt3'); showTitle(); } }); break;
    case 'speed': S.speed=+v; syncBars(); Coach.notify(+v===0?'pause':'resume'); break;
    case 'settings': openSettingsPanel(); break;
    case 'tutstart': closePanel(); startTutorial(true); break;
    case 'coachnext': Coach.next(); break;
    case 'coachskip': Coach.skip(); break;
    case 'coachgot': Coach.got(); break;
    case 'closepanel': closePanel(); break;
    case 'closemodal': closeModal(); break;
    case 'openfighter': closePanel(); openFighterPanel(fid); break;
    case 'train': if(F){ F.training=v; Coach.notify('train'); openFighterPanel(fid); } break;
    case 'setcls': if(F){ F.cls=v; if(!B.classes[v].shield) F.gear.shield=Math.min(F.gear.shield,0); openFighterPanel(fid); } break;
    case 'upgear': if(F){ upgradePiece(F, el.dataset.p); drawDoll(F); refreshPieceList(F); } break;
    case 'treat': if(F&&F.treatedDay!==S.day&&Econ.trySpend('healing',B.treatCost,`treated ${F.name}`)){ F.treatedDay=S.day;
        F.hp=Math.min(maxHp(F),F.hp+30*(S.blessings.includes('anahita')?2:1)); if(F.wound>0)F.wound=Math.max(0,F.wound-1);
        AU.sfx('coin'); openFighterPanel(fid); } break;
    case 'repair': if(F&&F.wcond<100&&Econ.trySpend('gear',B.repairCost,`${F.name}'s weapon mended`)){ F.wcond=100; AU.sfx('hammer'); openFighterPanel(fid); } break;
    case 'repairall': { if(Econ.trySpend('gear',B.repairCost*2,'every weapon mended')){ S.roster.forEach(f=>{if(!f.dead)f.wcond=100;}); AU.sfx('hammer'); openStaffPanel('kaveh'); } } break;
    case 'release': if(F){
        if(el.dataset.ok==='1'){ RT.guideConfirm=null; closeModal(); S.roster=S.roster.filter(x=>x.id!==fid); assignPosts(); log(`${F.name} left with a fair share and a long look back.`); closePanel(); }
        else Guide.confirm({ title:`Release ${esc(F.name)}?`, body:`He leaves the house with a fair share of the purse and will not come back. His gear goes with him${F.wins?`, and so do his ${F.wins} win${F.wins===1?'':'s'}`:''}.`,
          yes:'Release him', no:'Keep him', yesA:'release', yesData:{fid, ok:'1'}, onNo:()=>Guide.unrelease(fid) }); } break;
    case 'hire': { if(Econ.hire(v)) openStaffPanel(v); } break;
    case 'upstaff': { if(Econ.raiseStaff(v)) openStaffPanel(v); } break;
    case 'gatetab': openGatePanel(v); break;
    case 'gate': openGatePanel(v); break;
    case 'buyfood': { if(Econ.buy('food', +v)) openGatePanel('market'); } break;
    case 'buywater': { if(Econ.buy('water', +v)) openGatePanel('market'); } break;
    case 'bless': { if(!S.owned)S.owned=S.blessings.slice(); if(!S.owned.includes(v)&&Econ.trySpend('blessings',B.blessPrice,C.blessings[v].n)){ S.owned.push(v); if(S.blessings.length<tilismSlots()) S.blessings.push(v); AU.sfx('bell'); log(`${C.blessings[v].n} bought${S.blessings.includes(v)?' and hung':''}.`); openGatePanel('bless'); } } break;
    case 'hang': { if(S.owned.includes(v)&&!S.blessings.includes(v)&&S.blessings.length<tilismSlots()){ S.blessings.push(v); AU.sfx('bell'); log(`${C.blessings[v].n} hangs in the house.`); openGatePanel('bless'); } } break;
    case 'unhang': { const i=S.blessings.indexOf(v); if(i>=0){ S.blessings.splice(i,1); AU.sfx('click'); openGatePanel('bless'); } } break;
    case 'recruit': { const i=+el.dataset.i, cd=S.candidates[i]; if(!cd) break;
      const keep=v==='keep';
      const price=keep?Math.round(cd.price*.7):cd.price;
      if(S.roster.filter(f=>!f.dead).length>=B.rosterCap) break;
      if(!Econ.trySpend('recruits', price, cd.f.name)) break;
      AU.sfx('coin');
      const f=cd.f;
      if(cd.kind==='captive'){
        if(keep){ f.indentured=true; f.stats.del=Math.min(f.stats.del,5); S.farr=Math.max(0,S.farr-2);
          log(`${f.name} ransomed and kept indentured. The Morshed drums a little flatter that evening.`); }
        else { f.freedman=true; f.stats.del=Math.min(20,f.stats.del+3); S.farr+=2;
          log(`${f.name}, ransomed and freed, chose to stay. Gratitude makes strong mortar.`); }
      } else log(`${f.name} signed to the house for ${price} darics.`);
      S.roster.push(f); assignPosts();
      S.candidates.splice(i,1); openGatePanel('serai'); syncBars(); } break;
    case 'pitpick': startPitFight(fid); break;
    case 'pitgo': goPitFight(fid); break;            // honor bout by default; blood only when chosen (js/09-arena.js)
    case 'gamesgo': startGamesFight(); break;
    case 'gamesdecline': Econ.declineGames(); break;
    case 'paytax': Econ.payTax(); break;             // tax, arrears, the Sarraf's note — js/12-economy.js
    case 'defaulttax': Econ.deferTax(); break;       // arrears at 110%; unpaid next tax → a 3-day ultimatum
    case 'ev': closeModal(); resolveEvent(+el.dataset.i); break;
    case 'aman': { const Ft=RT.fight; const c=Ft.aman; Ft.aman=null; closeModal();
      if(v==='spare'){ c.yielded=true; S.mercies++; Ft.crowd=clamp(Ft.crowd+(Ft.crowd>55?10:-6),0,100);
        fFloat(c.x,c.y-46,'SPARED','#9FE2A0'); log('Mercy shown in the arena. The city talks of it warmly.'); }
      else if(v==='kill'){ c.dead=true; c.kneel=false; S.killsOrdered++; killFx(c);
        Ft.crowd=clamp(Ft.crowd+(Ft.crowd>55?-8:9),0,100); log('No mercy. The crowd got its blood.'); }
      else { c.yielded=true; fFloat(c.x,c.y-46,'yields'); } } break;
    case 'fightdone': closeModal();
      if(RT.fight&&RT.fight.cfg.kind==='finale'){
        const Ft=RT.fight;
        if(Ft.cfg.round===1){ if(Ft.result){ S.finaleStage=1; RT.fight=null; RT.mode='ludus'; openFinaleRound2(); }
          else { S.lastFinaleLost=true; S.finaleWon=false; RT.fight=null; RT.mode='ludus'; finishFinale(); } }
        else { S.finaleWon=!!Ft.result; S.finaleStage=3; leaveArena(); }
        syncBars(); break;
      }
      leaveArena(); break;
    case 'finalepick': closeModal(); startFinaleRound(fid,1); break;
    case 'finalego2': closeModal(); startFinaleRound(S.finaleChampion,2); break;
    case 'finaleforfeit': closeModal(); S.finaleWon=false; finishFinale(); break;
    case 'mutetog': AU.vols.mute=el.checked; AU.apply(); break;
    default:
      if(ACTIONS[a]){ try{ ACTIONS[a](el, el.dataset); }catch(err){ console.error('action '+a+':', err); } }
  }
});
document.body.addEventListener('input',e=>{
  const el=e.target;
  if(el.dataset&&el.dataset.vol){ AU.vols[el.dataset.vol]=parseFloat(el.value); AU.apply(); }
});
/* ---- keys (listed in Settings ▸ Help). J, K, L and Enter-answers-a-summons live with their own modules
   (js/11-alerts.js, 14-campaign.js, 12-economy.js); this handler owns Space, 1/2/3 (day speed, in the hall) and Esc.
   No key fires while the player types in a box. ---- */
function typingIn(el){ if(!el||!el.tagName) return false; const t=el.tagName; return t==='INPUT'||t==='TEXTAREA'||t==='SELECT'||!!el.isContentEditable; }
function keyboardFocused(el){ try{ return el.matches(':focus-visible'); }catch(e){ return false; } }
// Esc presses only a "not now / close" button — never a choice that must be made, nor a result that pays out
const ESC_SAFE='[data-a="closemodal"],[data-a="guideno"],[data-a="camplater"],[data-a="proglater"],[data-a="proglvlok"]';
window.addEventListener('keydown',e=>{      // capture phase: runs before every module's own key handler
  if(e.ctrlKey||e.metaKey||e.altKey||typingIn(e.target)) return;
  const k=e.key;
  if(Coach.active&&Coach.mode==='tip'&&(k==='Escape'||k==='Enter'||k===' ')){           // a tip on screen: put it away first
    const through=k==='Enter'&&Coach.tip&&Coach.tip.opts&&Coach.tip.opts.key==='summons';  // ...the summons tip says "press Enter": it answers too
    Coach.got(); if(!through){ e.preventDefault(); e.stopPropagation(); } return; }
  if(Coach.active&&Coach.mode==='guide'&&k==='Enter'){ const s=Coach.steps[Coach.i]; if(s&&!s.ev){ e.preventDefault(); e.stopPropagation(); Coach.next(); return; } }
  if(k!==' '&&k!=='Enter') return;
  const a=document.activeElement;
  if(!a||a===document.body||a===document.documentElement) return;
  // a pixel "button" that is really a div or span (roster chip, alert row, letter, omen day): Enter/Space presses it
  if(a.tagName!=='BUTTON'&&a.getAttribute&&a.getAttribute('role')==='button'&&a.dataset&&a.dataset.a){
    if(keyboardFocused(a)){ e.preventDefault(); e.stopPropagation(); a.click(); return; }
    a.blur(); return;   // focused by a mouse click: Space/Enter belong to the game (pause, answer), not to the row clicked earlier
  }
  // a button the MOUSE left focused must not swallow Space/Enter (a keyboard-focused one keeps them)
  if(a.tagName==='BUTTON'&&!keyboardFocused(a)) a.blur();
},true);
function setDaySpeed(v){ if(S.speed>0) RT.lastSpeed=S.speed; S.speed=v; syncBars(); Coach.notify(v===0?'pause':'resume'); }
function escapeKey(){
  if(RT.modal){ const m=$('modal'), b=m&&m.querySelector(ESC_SAFE); if(b&&!b.disabled) b.click(); return; }
  if(RT.panel) closePanel();
}
document.addEventListener('keydown',e=>{
  if(!S||e.ctrlKey||e.metaKey||e.altKey||typingIn(e.target)) return;
  if(RT.mode!=='ludus') return;                  // in the arena the keys belong to the fight
  const k=e.key;
  if(k==='Escape'){ escapeKey(); return; }
  if(RT.modal) return;                           // time is held under a modal anyway
  // the tutorial holds the clock until its last step asks for Play
  const held=Coach.active&&Coach.mode==='guide'&&!(Coach.steps[Coach.i]&&Coach.steps[Coach.i].ev==='resume');
  if(k===' '){
    const a=document.activeElement;
    if(a&&a!==document.body&&(a.tagName==='BUTTON'||a.tagName==='A')) return;   // Space presses a keyboard-focused button
    e.preventDefault(); if(!held) setDaySpeed(S.speed===0?(RT.lastSpeed||1):0); return; }
  if(k==='1'||k==='2'||k==='3'){ if(!held) setDaySpeed(+k); }
});
/* ---- main loop ---- */
let frameErrs=0;
function frame(ts){
  const dt=clamp(ts-(RT.lastTs||ts),0,50); RT.lastTs=ts;          // never negative (clock hiccups), never huge (tab switches)
  try{
    setCtx(WORLDCTX); RT.camView=null;
    if(RT.mode==='ludus'&&S&&!S.ending){
      gameTick(dt);
      updateSprites(dt);
      updateLudusFx(dt);
      runHooks('frame', dt);
      drawLudus();
      drawSpritesLudus();
      lightHall();
      drawMotes();
      drawLudusFx();
      runHooks('drawLudusOverlay');
      const rainy=isRainy();
      const want = rainy ? (seasonIdx()===3?0.85:0.6) : 0;
      if(AU.ctx && RT.rainWant!==want){ RT.rainWant=want; Rain.set(want); }
      if(rainy && seasonIdx()===3){ RT.thunderT=(RT.thunderT||9000)-dt; if(RT.thunderT<=0){ RT.thunderT=11000+Math.random()*16000; if(AU.ctx) Rain.thunder(); RT.lightning=1; } }
      drawWarnRibbon();
      if(RT.dayFlash>0){ RT.dayFlash-=dt*0.002; CTX.fillStyle=`rgba(246,236,201,${clamp(RT.dayFlash*.25,0,.25)})`; CTX.fillRect(0,0,480,270); }
      drawDayHud();
    } else if(RT.mode==='arena'&&RT.fight){
      if(!RT.modal) updateFight(dt);
      drawArena(dt);
    } else if(RT.mode==='title'){
      drawTitleScene(ts);
    }
    presentFrame(dt);
  }catch(e){ if(frameErrs++<5) console.error('frame:', e && e.stack || e); setCtx(WORLDCTX); }
  if(Coach.active) Coach.render();
  requestAnimationFrame(frame);
}
/* the day plaque: a sun/moon dial, the day, the season, and the day's progress */
function drawDayHud(){
  const t=hallT(), night=hallDaylight(t)<0.3, paused=RT.modal||S.speed===0;
  onHud(()=>{
    px(4,4,76,24,'#1E1410'); px(5,5,74,22,'#2a1c12'); px(5,5,74,1,HPAL.gold[2]); px(5,26,74,1,HPAL.gold[1]);
    px(6,6,20,20,'#141a33'); px(7,7,18,18,night?'#1b2350':'#3d6fa8');
    const a=t*Math.PI*2-Math.PI/2, sx=16+Math.round(Math.cos(a+Math.PI)*6), sy=16+Math.round(Math.sin(a+Math.PI)*6);
    if(night){ pxEllipse(sx,sy,3,3,'#EDE3CB'); pxEllipse(sx+1,sy-1,2,2,'#1b2350'); }
    else { pxEllipse(sx,sy,3,3,'#F6C24A'); px(sx-1,sy-1,1,1,'#FFF1A8'); }
    px(7,19,18,6,'#3a2a1a'); px(7,19,18,1,'#5a4028');
    px(29,21,48,3,'#0e0a08'); px(29,21,Math.round(48*t),3,HPAL.gold[3]); px(29,21,Math.round(48*t),1,HPAL.gold[4]);
  });
  txt('DAY '+S.day,29,16,{size:10,col:'#F6ECC9'});
  txt(seasonName(),77,16,{size:7,col:['#9FE2A0','#FFD86A','#F0A060','#BFD8FF'][seasonIdx()],align:'right'});
  if(paused) txt('· paused ·',42,38,{size:8,col:'#F6ECC9',align:'center'});
}
/* ---- title: a night scene — the zurkhaneh dome, lion-and-bull reliefs, torchlit pahlevans ---- */
let TITLEBG=null;
/* a glazed-brick panel with a striding lion (after the old frieze style of Susa, drawn fresh) */
function lionPanel(x0,y0,flip){
  const W=112, H=88, X=v=>flip?x0+W-1-v:x0+v, Y=v=>y0+v;
  px(x0-4,y0-4,W+8,H+8,'#120c10'); px(x0-3,y0-3,W+6,H+6,HPAL.gold[1]); px(x0-2,y0-2,W+4,H+4,'#0f3a38');
  for(let y=0;y<H;y+=6) for(let x=-((y/6)%2)*6;x<W;x+=12){ const c=((x+y)/6)%3; px(x0+Math.max(0,x),y0+y,Math.min(11,W-Math.max(0,x)),5,c<1?'#1f8f86':c<2?'#23978d':'#1b8279'); }
  for(let y=5;y<H;y+=6) px(x0,y0+y,W,1,'#15504c');
  // a border of rosettes along the foot
  px(x0,y0+H-12,W,12,'#1B2F66'); px(x0,y0+H-12,W,1,HPAL.gold[3]);
  for(let x=x0+7;x<x0+W;x+=14){ pxEllipse(x,y0+H-6,3,3,'#EDE3CB'); px(x-1,y0+H-7,3,3,HPAL.gold[3]); px(x,y0+H-6,1,1,'#c8481e'); }
  const P=pts=>pts.map(p=>[X(p[0])+(flip?1:0),Y(p[1])]);
  const shape=(pts,c)=>{ const q=P(pts); for(const d of [[-1,0],[1,0],[0,-1],[0,1]]) pxPoly(q.map(p=>[p[0]+d[0],p[1]+d[1]]),'#2a160c'); pxPoly(q,c); };
  const OCH='#dca24a', OCHD='#b0762c', OCHL='#f2c86a', MANE='#9a5a2a', MANEL='#c07a38';
  // far legs (in shade)
  shape([[64,44],[70,44],[68,64],[62,64]],OCHD); shape([[26,42],[33,44],[24,64],[18,64]],OCHD);
  // tail, curling up
  pxLine(X(22),Y(32),X(12),Y(26),'#2a160c',2); pxLine(X(12),Y(26),X(8),Y(16),'#2a160c',2); pxLine(X(22),Y(31),X(12),Y(25),OCH); pxLine(X(12),Y(25),X(9),Y(16),OCH);
  shape([[5,10],[11,10],[11,16],[5,16]],MANE);
  // body
  shape([[20,28],[40,24],[66,22],[80,28],[80,40],[66,46],[34,46],[20,42]],OCH);
  pxPoly(P([[24,40],[66,42],[64,45],[34,45]]),OCHD);
  for(let i=0;i<4;i++) pxLine(X(44+i*6),Y(30),X(42+i*6),Y(40),OCHD);                          // ribs
  // near legs, striding
  shape([[70,40],[78,40],[82,60],[86,62],[86,66],[74,66],[74,60]],OCH);
  shape([[28,40],[38,42],[40,60],[44,62],[44,66],[32,66],[32,60]],OCH);
  pxLine(X(76),Y(46),X(79),Y(58),OCHL); pxLine(X(33),Y(46),X(35),Y(58),OCHL);
  // mane and head
  shape([[64,14],[74,6],[86,8],[92,18],[90,32],[80,38],[68,34],[62,24]],MANE);
  for(let i=0;i<7;i++){ const a=-1.2+i*0.45; px(X(78+Math.cos(a)*10),Y(22+Math.sin(a)*12),2,2,MANEL); px(X(76+Math.cos(a)*6),Y(22+Math.sin(a)*7),1,2,'#6a3a18'); }
  shape([[84,12],[96,12],[104,18],[104,24],[98,26],[92,28],[86,24]],OCH);
  shape([[92,26],[103,27],[100,31],[93,31]],OCHD);                                             // the roaring jaw
  px(X(95)-(flip?1:0),Y(15),2,2,'#2a160c'); px(X(101)-(flip?1:0),Y(27),2,2,'#EDE3CB');
  pxLine(X(86),Y(13),X(97),Y(13),OCHL); shape([[84,8],[88,8],[88,12],[84,12]],MANE);
}
function bakeTitle(){
  const c=mkCanvas(LOGW,LOGH), old=CTX; CTX=ctxOf(c);
  try{
    // sky: dithered bands from deep indigo to a dying ember horizon
    const bands=[[0,'#0f1230'],[40,'#1a1a44'],[80,'#2a2352'],[112,'#4a2a52'],[136,'#7a3a48'],[152,'#b0583e']].map(b=>[b[0],hexRGB(b[1])]);
    CTX.drawImage(bakeCanvas(LOGW,160,(x,y)=>{ let i=0; while(i<bands.length-2&&y>=bands[i+1][0]) i++; const a=bands[i], b=bands[i+1], f=clamp((y-a[0])/(b[0]-a[0]),0,1);
      return BAYER4[(y&3)*4+(x&3)]/16<f?b[1]:a[1]; }),0,0);
    // the city of Ray on the horizon: terraces, columns, fire temples
    const r=vsrng(5);
    for(let x=0;x<LOGW;){ const w=10+Math.floor(r()*26), h=6+Math.floor(r()*18); px(x,150-h,w,h+10,'#231a36'); if(r()<.35){ pxEllipse(x+w/2,150-h,Math.floor(w/3),Math.floor(w/4),'#231a36'); } if(r()<.3){ for(let k=0;k<3;k++) px(x+2+k*4,150-h-8,2,8,'#231a36'); } x+=w+Math.floor(r()*6); }
    px(0,156,LOGW,4,'#1a1428');
    // sand floor, lit by the brazier fires
    const FL=[[58,42,34],[74,54,40],[66,48,36]], fr=vsrng(3);
    CTX.drawImage(bakeCanvas(LOGW,LOGH-156,(x,yy)=>{ const y=yy+156, f=yy/114; return fr()<0.08?FL[2]:(BAYER4[(y&3)*4+(x&3)]/16<f*0.8?FL[0]:FL[1]); }),0,156);
    // the zurkhaneh: a great tiled dome over an arcaded drum, moonlight on its right shoulder
    const cx=240;
    const halfDome=(rx,ry,col)=>{ for(let dy=-ry;dy<=0;dy++){ const w=ellW(rx,ry,dy); px(cx-w,134+dy,w*2+1,1,col); } };
    halfDome(88,72,'#1c1420'); px(cx-88,134,177,40,'#1c1420');
    halfDome(86,70,'#3a2a36'); px(cx-86,134,173,38,'#3a2a36');
    for(let y=64;y<134;y++){ const dy=(y-134)/70, w=Math.round(86*Math.sqrt(Math.max(0,1-dy*dy))); for(let k=0;k<3;k++) px(cx+w-6+k*2,y,1,1,k===2?'#6a5a7a':'#54445e'); }
    for(let k=1;k<6;k++){ const rx=86-k*14, ry=70-k*11; for(let dy=-ry;dy<=0;dy++){ const w=ellW(rx,ry,dy), wo=ellW(rx,ry,Math.abs(dy)+1); const a=Math.min(w,wo+1); px(cx-w,134+dy,w-a+1,1,'#46343f'); px(cx+a,134+dy,w-a+1,1,'#46343f'); } }
    for(let i=-4;i<=4;i++) pxLine(cx+i*19,134,cx+i*6,68,'#46343f');
    px(cx-86,126,173,4,'#1B2F66'); for(let x=cx-84;x<cx+86;x+=6) px(x,127,3,2,x%12?'#2FA7A0':HPAL.gold[2]);
    px(cx-6,56,12,10,'#3a2a36'); pxEllipse(cx,56,7,4,'#46343f'); px(cx-1,48,2,8,'#46343f');
    for(let i=0;i<9;i++){ const ax=cx-80+i*20; for(let x=0;x<12;x++){ const u=x/11*2-1, ay=Math.round(152-7*archH(u)); px(ax+x,ay,1,172-ay,'#150e16'); } }
    px(cx-90,170,181,4,'#241a26'); px(cx-12,150,24,22,'#140c10');
    lionPanel(10,62,false); lionPanel(358,62,true);
  } finally { CTX=old; }
  return c;
}
function drawTitleScene(ts){
  if(!TITLEBG) TITLEBG=bakeTitle();
  CTX.drawImage(TITLEBG,0,0);
  const now=ts||performance.now();
  for(let i=0;i<46;i++){ const x=(i*97+13)%478, y=(i*57+7)%110; if((Math.floor(now/400)+i*7)%11) px(x,y,1,1,i%5?'#b8bedc':'#fff6d0'); }
  pxEllipse(408,34,9,9,'#f4ecd0'); pxEllipse(412,31,8,8,'#1a1a44');                            // crescent moon
  // the roozan and doorway glow warm: the drum is beating inside
  const beat=Math.floor(now/(60000/56)*2)%2;
  pxEllipse(240,58,4,2,beat?'#FFD27A':'#E3A04A'); px(229,152,22,20,beat?'#8a4a22':'#7a3e1c'); px(233,156,14,16,beat?'#c46a2a':'#a8561f');
  // braziers
  for(const bx of [104,376]){ const fl=Math.floor(now/110+bx)%3;
    px(bx-5,196,10,3,'#5a3a20'); px(bx-1,199,2,20,'#3a2415'); px(bx-4,218,8,2,'#3a2415');
    px(bx-4,190-fl,8,6+fl,'#E3742C'); px(bx-2,188-fl,4,5,'#F6C24A'); px(bx-1,186-fl,2,3,'#FFF1C0');
    CTX.globalCompositeOperation='lighter'; if(!LSPR) bakeLightSprites(); CTX.globalAlpha=0.55+0.1*fl; CTX.drawImage(LSPR.fire,bx-52,190-39); CTX.globalAlpha=1; CTX.globalCompositeOperation='source-over'; }
  const f=(now/340|0)%2;
  drawBig(30,246,{skin:2,tunic:1,hair:0,beard:2,cls:'none',gear:{},pose:'trainZur',frame:f,dir:1,rank:3});
  drawBig(64,250,{skin:4,tunic:0,hair:1,beard:1,cls:'pahlevan',gear:{helmet:3,chest:3,shoulderR:3,shoulderL:3,shinR:2,shinL:2,weapon:3,shield:3},pose:f?'attack':'windup',frame:f,dir:1,rank:2});
  drawBig(416,250,{skin:1,tunic:3,hair:2,beard:2,cls:'dotigh',gear:{helmet:2,chest:2,shoulderR:2,shoulderL:2,shinR:2,shinL:2,weapon:2,shield:0},pose:f?'block':'idle',frame:f,dir:-1,rank:1});
  drawBig(456,246,{skin:3,tunic:6,hair:1,beard:2,cls:'none',pose:'drum',frame:beat,dir:-1,gear:{},robe:'#3a5a3a',hat:'turban',hairCol:'#b8b0a4',rank:4});
  px(436,232,8,2,'#E8D9B0'); px(436,234,8,4,'#8E6538'); px(437,238,6,2,'#6E4A2A'); px(438,240,4,3,'#8E6538');
  // title, crisp
  onHud(()=>{ px(150,98,180,1,HPAL.gold[2]); px(150,99,180,1,HPAL.gold[1]); px(236,96,8,5,HPAL.gold[3]); px(238,95,4,7,HPAL.gold[3]); px(239,97,2,3,PAL_TURQ[2]); });
  txt('PERSIA',240,84,{font:'ps',size:28,col:'#E3B93C',outline:'#1E1410',ow:1.5,shadow:'#05030a',sd:2,align:'center'});
  txt('H O U S E   O F   S T R E N G T H',240,116,{size:11,col:'#7DE0D2',align:'center',ow:0.5});
}

/* end — PERSIA: House of Strength */
