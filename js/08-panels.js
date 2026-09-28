'use strict';
function tilismSlots(){ return (Prog.blessSlots && Prog.blessSlots()) || 3; }   // 3, or 4 once the Morshed has taught Hozur
/* ============================================================
   PANELS — fighter sheet (paper-doll, right-click upgrades)
   ============================================================ */
/* a head-and-shoulders bust in a tiled niche, rendered at an exact integer multiple of device pixels */
function portraitCanvas(f, h=52){
  const PW=22, PH=23, dpr=window.devicePixelRatio||1, k=Math.max(1,Math.round(h*dpr/PH));
  const src=mkCanvas(PW,PH), g=ctxOf(src), old=CTX; setCtx(g);
  try{
    px(0,0,PW,PH,'#142352'); px(0,0,PW,2,'#2B4C8C');
    for(let x=0;x<PW;x++){ const u=x/(PW-1)*2-1, ay=Math.round(8-6*archH(u)); px(x,ay,1,PH-ay,'#1B2F66'); px(x,ay,1,1,'#C8901E'); }
    px(0,PH-3,PW,3,'#3a2415'); px(0,PH-3,PW,1,'#6E4A2A');
    drawBig(12,47,{skin:f.skin,tunic:f.tunic,houseCol:f.houseCol||null,hair:f.hair,beard:f.beard,cls:f.cls,gear:f.gear,pose:'idle',frame:0,dir:1,bandage:f.wound>0,rank:gfxRank(f)});
    if(f.dead){ px(0,0,PW,PH,'rgba(20,16,12,.6)'); px(10,3,2,8,'#C0B8A8'); px(8,5,6,2,'#C0B8A8'); }
  } finally { setCtx(old); }
  const c=mkCanvas(PW*k,PH*k), cg=ctxOf(c); cg.imageSmoothingEnabled=false; cg.drawImage(src,0,0,PW*k,PH*k);
  c.style.width=(PW*k/dpr)+'px'; c.style.height=(PH*k/dpr)+'px'; c.style.imageRendering='pixelated';
  return c;
}
function openPanel(html){
  RT.panel=true;
  $('panel').innerHTML='<button class="pixbtn small closex" data-a="closepanel">X</button>'+html;
  $('panelwrap').hidden=false;
  cv.classList.add('blur');
}
function closePanel(){ RT.panel=null; RT.panelFid=null; $('panelwrap').hidden=true; cv.classList.remove('blur'); syncBars(); Coach.notify('closePanel'); }
/* ---- modals: one at a time, the rest wait in line (owner: alerts workstream) ----
   openModal(html, opts) -> true if shown now, false if it was QUEUED behind the open one.
     html : a string, or a function returning one (rendered fresh at the moment it is shown).
     opts : { cls:'extra classes for #modal', onShow:(modalEl)=>{}, replace:true (drop the open one),
              front:true (next in line), arena:true (may appear during a fight) }
   A queued string is rendered at once into a detached holder, so code that wires the modal up
   right after openModal() with $('id') still finds its own elements (a getElementById shim that
   lasts until the next click/frame). New code should prefer opts.onShow.
   closeModal() hides the open modal; the next in line appears once the current click has been
   handled (at once outside a click) and never over a fight unless it was opened during one. */
const ModalQueue={
  items:[], clicks:0, pending:false, holders:[], shim:false, cls:'',
  get length(){ return this.items.length; },
  clear(){ this.items.length=0; this.pending=false; this.shimOff(); this.badge(); },
  shimOn(holder){
    this.holders.push(holder);
    if(this.shim) return; this.shim=true;
    const orig=Document.prototype.getElementById, hs=this.holders;
    document.getElementById=function(id){
      const sel='[id="'+String(id).replace(/["\\]/g,'\\$&')+'"]';
      for(let i=hs.length-1;i>=0;i--){ const el=hs[i].querySelector(sel); if(el) return el; }
      return orig.call(document,id);
    };
  },
  shimOff(){ if(!this.shim) return; this.shim=false; this.holders.length=0; try{ delete document.getElementById; }catch(e){} },
  badge(){
    const m=$('modal'); if(!m) return;
    let b=null; for(const c of m.children) if(c.classList.contains('mq-badge')) b=c;
    const n=RT.modal?this.items.length:0;
    if(!n){ if(b) b.remove(); return; }
    if(!b){ b=document.createElement('div'); b.className='mq-badge'; m.insertBefore(b,m.firstChild); }
    b.textContent='+'+n+' waiting';
    b.title=n===1?'Another matter waits behind this one':n+' more matters wait behind this one';
  },
  show(item){
    this.shimOff();
    const m=$('modal'), o=item.opts||{};
    if(this.cls) m.classList.remove(...this.cls.split(' ').filter(Boolean));
    this.cls=o.cls?String(o.cls):''; if(this.cls) m.classList.add(...this.cls.split(' ').filter(Boolean));
    if(item.holder){ m.innerHTML=''; while(item.holder.firstChild) m.appendChild(item.holder.firstChild); }
    else m.innerHTML=String((typeof item.html==='function'?item.html():item.html)||'');
    RT.modal=true; $('modalwrap').hidden=false; m.scrollTop=0;
    this.badge();
    if(o.onShow){ try{ o.onShow(m); }catch(e){ console.error('modal onShow:', e&&e.stack||e); } }
  },
  next(){
    this.pending=false;
    if(RT.modal) return false;
    const i=this.items.findIndex(it=>RT.mode!=='arena'||it.arena);
    if(i>=0){ this.show(this.items.splice(i,1)[0]); return true; }
    if(RT.queue.length && RT.mode!=='arena'){ const fn=RT.queue.shift(); fn(); return true; }
    return false;
  },
  tick(){ this.clicks=0; this.shimOff(); if(!RT.modal && (this.pending||this.items.length||RT.queue.length)) this.next(); }
};
function openModal(html, opts){
  opts=opts||{};
  const over=RT.mode==='ending'||RT.mode==='title';
  if(over) ModalQueue.items.length=0;
  if(RT.modal && !$('modalwrap').hidden && !opts.replace && !over){
    const item={html:null, holder:null, opts, arena:RT.mode==='arena'||!!opts.arena};
    if(typeof html==='function') item.html=html;
    else { item.holder=document.createElement('div'); item.holder.innerHTML=String(html==null?'':html); ModalQueue.shimOn(item.holder); }
    if(opts.front) ModalQueue.items.unshift(item); else ModalQueue.items.push(item);
    ModalQueue.badge();
    return false;
  }
  ModalQueue.show({html, opts});
  return true;
}
function closeModal(){
  ModalQueue.shimOff();
  const m=$('modal');
  RT.modal=null; $('modalwrap').hidden=true;
  if(ModalQueue.cls){ m.classList.remove(...ModalQueue.cls.split(' ').filter(Boolean)); ModalQueue.cls=''; }
  if(RT.mode==='ending'||RT.mode==='title'||!S) ModalQueue.items.length=0;
  if(ModalQueue.clicks>0) ModalQueue.pending=true; else ModalQueue.next();
}
window.addEventListener('click',()=>{ ModalQueue.clicks++; ModalQueue.shimOff(); },true);
window.addEventListener('click',()=>{ ModalQueue.clicks=Math.max(0,ModalQueue.clicks-1);
  if(!ModalQueue.clicks && !RT.modal && (ModalQueue.pending||ModalQueue.items.length)) ModalQueue.next(); });
HOOKS.frame.push(()=>ModalQueue.tick());
function statRowHTML(lbl,val,cap,tip){
  const pct=clamp(val/20*100,0,100), cpct=cap?clamp(cap/20*100,0,100):null;
  return `<div class="statrow" title="${tip||''}"><span class="lbl">${lbl}</span>
    <span class="statbar"><i style="width:${pct}%"></i>${cpct!==null?`<span class="capmark" style="left:${cpct}%"></span>`:''}</span>
    <b style="width:34px;text-align:right">${Math.floor(val)}</b></div>`;
}
/* paper-doll geometry: local coords around the feet (x=0,y=0), scale 4, origin (56,180); zones follow the sprite parts */
const DOLL={ scale:4, ox:56, oy:180 };
const DOLLZONES=[
  {p:'helmet',    r:[-6,-44,12,12]},
  {p:'shoulderR', r:[3,-28,6,6]},
  {p:'shoulderL', r:[-10,-28,6,6]},
  {p:'chest',     r:[-6,-26,12,8]},
  {p:'shinR',     r:[0,-10,5,9]},
  {p:'shinL',     r:[-5,-10,5,9]},
  {p:'weapon',    r:[5,-46,12,30]},
  {p:'shield',    r:[-14,-25,10,12]}
];
function drawDoll(f){
  const c=$('doll'); if(!c) return;
  const g=c.getContext('2d'); g.imageSmoothingEnabled=false;
  const old=CTX; setCtx(g);
  try{
    g.setTransform(1,0,0,1,0,0);
    // a tiled niche to stand him in
    px(0,0,c.width,c.height,'#142352');
    for(let x=0;x<c.width;x++){ const u=x/(c.width-1)*2-1, ay=Math.round(34-26*archH(u)); px(x,ay,1,c.height-ay,'#1B2F66'); px(x,ay,1,2,'#C8901E'); }
    for(let y=48;y<DOLL.oy-2;y+=16) for(let x=8;x<c.width;x+=16) drawStar8(x,y,3,'#20386e','#2a4480','#20386e');
    px(0,DOLL.oy,c.width,c.height-DOLL.oy,'#4A2E18'); px(0,DOLL.oy,c.width,2,'#8E6538');
    for(let x=4;x<c.width;x+=12) px(x,DOLL.oy+4,6,2,'#6E4A2A');
    g.globalAlpha=0.35; pxEllipse(DOLL.ox+4,DOLL.oy+1,34,5,'#0a0604'); g.globalAlpha=1;
    g.setTransform(DOLL.scale,0,0,DOLL.scale,DOLL.ox,DOLL.oy);
    drawBig(0,0,{skin:f.skin,tunic:f.tunic,hair:f.hair,beard:f.beard,cls:f.cls,gear:f.gear,pose:'idle',frame:0,dir:1,bandage:f.wound>0,rank:gfxRank(f)});
    g.setTransform(1,0,0,1,0,0);
    if(RT.dollHover){   // pixel corner brackets around the hovered piece
      const z=DOLLZONES.find(z=>z.p===RT.dollHover);
      if(z){ const x0=DOLL.ox+z.r[0]*DOLL.scale-2, y0=DOLL.oy+z.r[1]*DOLL.scale-2, w=z.r[2]*DOLL.scale+4, h=z.r[3]*DOLL.scale+4, L=7, col='#FFE27A';
        px(x0,y0,L,2,col); px(x0,y0,2,L,col); px(x0+w-L,y0,L,2,col); px(x0+w-2,y0,2,L,col);
        px(x0,y0+h-2,L,2,col); px(x0,y0+h-L,2,L,col); px(x0+w-L,y0+h-2,L,2,col); px(x0+w-2,y0+h-L,2,L,col); }
    }
  } finally { g.setTransform(1,0,0,1,0,0); setCtx(old); }
}
function dollZoneAt(e){
  const c=$('doll'); if(!c) return null;
  const r=c.getBoundingClientRect();
  const lx=((e.clientX-r.left)/r.width*c.width - DOLL.ox)/DOLL.scale;
  const ly=((e.clientY-r.top)/r.height*c.height - DOLL.oy)/DOLL.scale;
  for(const z of DOLLZONES){
    if(lx>=z.r[0]&&lx<=z.r[0]+z.r[2]&&ly>=z.r[1]&&ly<=z.r[1]+z.r[3]) return z.p;
  }
  return null;
}
function pieceRowsHTML(f){
  return PIECES.map(p=>{
    if(p==='shield'&&!B.classes[f.cls].shield) return `<div class="piecerow"><span class="pn">${B.pieceNames[p]}</span><span class="muted">not carried by this school</span></div>`;
    const t=f.gear[p];
    const cost = t>=4?null:(S.flags.cheapSteel?Math.ceil(B.gearCost[t]/2):B.gearCost[t]);
    const lock = t>=3&&!S.staff.kaveh.hired;
    return `<div class="piecerow"><span class="pn" title="${esc((B.pieceHelp&&B.pieceHelp[p])||'')}">${B.pieceNames[p]}</span>
      <span class="pips">${[1,2,3,4].map(i=>`<span class="pip ${t>=i?'t'+i:''}"></span>`).join('')}</span>
      <span class="muted">${B.tierNames[t]}</span>
      ${t>=4?'<span class="tag good">MAX</span>': lock?'<span class="tag" title="Hire Ahangar Kaveh to work the gilded tier">needs Kaveh</span>':
        `<button class="pixbtn small" data-a="upgear" data-fid="${f.id}" data-p="${p}">+ ${cost}d</button>`}
    </div>`;
  }).join('');
}
function openFighterPanel(fid){
  const f=S.roster.find(x=>x.id===fid); if(!f||f.dead) return;
  RT.panelFid=fid; Coach.notify('openFighter');
  const st=f.stats;
  const trains=[['zur','Strength — meel clubs','Zur'],['tab','Endurance — kabbadeh','Tab'],['charkh','Speed — charkh whirl','Charkh'],['fan','Combat — sparring drills','Fan'],['rest','Rest','heal'],['idle','Stand idle','—']];
  const treated=f.treatedDay===S.day;
  openPanel(`<h2>${esc(f.name)}${f.epithet?` <span class="muted">"${esc(f.epithet)}"</span>`:''}
    <span class="tag" title="${B.classes[f.cls].d}">${B.classes[f.cls].n}</span></h2>
  <div class="dollwrap">
    <div>
      <canvas id="doll" width="150" height="190" title="RIGHT-CLICK a piece of gear to upgrade it"></canvas>
      <div class="muted" style="width:150px">RIGHT-CLICK the man to upgrade each piece. Gold tier needs Kaveh.</div>
    </div>
    <div class="piecelist">
      ${statRowHTML('Health',f.hp/maxHp(f)*20,null,'Jan — health: '+Math.floor(f.hp)+'/'+maxHp(f))}
      ${f.wound>0?`<span class="tag bad">wounded — ${f.wound} day(s)</span>`:''}
      ${f.benched>S.day?`<span class="tag bad">"resting" until day ${f.benched}</span>`:''}
      ${f.wcond<100?`<span class="tag ${f.wcond<50?'bad':''}">weapon worn ${Math.round(f.wcond)}%</span>`:''}
      <div style="margin:4px 0">
        <button class="pixbtn small gold" data-a="treat" data-fid="${f.id}" ${S.darics<B.treatCost||treated||f.hp>=maxHp(f)&&f.wound<=0?'disabled':''} title="The Hakim's table: +30 health, eases wounds. Once a day per man.">Treat (${B.treatCost}d)${treated?' — done today':''}</button>
        <button class="pixbtn small" data-a="repair" data-fid="${f.id}" ${S.darics<B.repairCost||f.wcond>=100?'disabled':''} title="Whetstone and rivets. Kaveh at level 2 does this for free each dawn.">Repair weapon (${B.repairCost}d)</button>
      </div>
      ${pieceRowsHTML(f)}
    </div>
  </div>
  <h3>Stats <span class="muted" style="font-size:16px">marks show hidden ceilings</span></h3>
  ${statRowHTML('Zur (power)',st.zur,f.caps.zur,'Strength: damage')}
  ${statRowHTML('Tab (endurance)',st.tab,f.caps.tab,'Endurance: health & stamina')}
  ${statRowHTML('Charkh (speed)',st.charkh,f.caps.charkh,'Agility: attack speed, dodging')}
  ${statRowHTML('Fan (combat)',st.fan,f.caps.fan,'Technique: the combat mind — crits, disarms')}
  ${statRowHTML('Del (heart)',st.del,null,'Morale: courage in the ring')}
  <div>${f.traits.map(t=>`<span class="tag" title="${esc(C.traits[t].d)}">${C.traits[t].n}</span>`).join('')}
  <span class="muted">${({village:'Village strongman',hero:'Wandering fighter',captive:f.freedman?'Freedman — fights by choice':'War captive',duelist:'Duelist of Susa',herdsman:'Herdsman of the plains',gada:'Wrestler of the spice road'})[f.origin]||''} · fame ${f.fame} · ${f.wins}W/${f.losses}L${f.kills?' · '+f.kills+' kills':''}</span></div>
  ${runHooks('fighterPanel', f).filter(Boolean).join('')}
  <h3>Training — he drills at his post</h3>
  <div class="rowflex">${trains.map(s=>`<button class="pixbtn small ${f.training===s[0]?'gold':''}" data-a="train" data-fid="${f.id}" data-v="${s[0]}" title="raises ${s[2]}">${s[1]}</button>`).join('')}</div>
  <h3>School</h3>
  <div class="rowflex">${Object.keys(B.classes).map(k=>`<button class="pixbtn small ${f.cls===k?'gold':''}" data-a="setcls" data-fid="${f.id}" data-v="${k}" title="${B.classes[k].d}">${B.classes[k].n}</button>`).join('')}
  <span class="muted">Weapon tier carries over between schools.</span></div>
  <div class="rowflex" style="margin-top:10px"><button class="pixbtn red small" data-a="release" data-fid="${f.id}">Release from the house</button></div>`);
  drawDoll(f);
  const dc=$('doll');
  dc.addEventListener('contextmenu',e=>{ e.preventDefault();
    const z=dollZoneAt(e); if(z){ upgradePiece(f,z); drawDoll(f); refreshPieceList(f); } });
  dc.addEventListener('click',e=>{ const z=dollZoneAt(e); if(z){ upgradePiece(f,z); drawDoll(f); refreshPieceList(f); } });
  dc.addEventListener('mousemove',e=>{ const z=dollZoneAt(e); if(z!==RT.dollHover){ RT.dollHover=z; drawDoll(f);
    dc.title=z?`${B.pieceNames[z]} — tier ${f.gear[z]} (${B.tierNames[f.gear[z]]}). ${(B.pieceHelp&&B.pieceHelp[z])||''} Right-click to upgrade.`:'RIGHT-CLICK a piece of gear to upgrade it'; } });
  runHooks('fighterPanelWire', f);
}
function refreshPieceList(f){
  const pl=document.querySelector('.piecelist'); if(!pl) return;
  const rows=pl.querySelectorAll('.piecerow'); rows.forEach(r=>r.remove());
  pl.insertAdjacentHTML('beforeend', pieceRowsHTML(f));
}
function openRosterPanel(){
  let html=`<h2>Dormitory — the roster (${S.roster.filter(f=>!f.dead).length}/${B.rosterCap})</h2>
  <p class="muted">Drag a man in the yard to move him between posts. Click him to open his sheet.</p>`;
  for(const f of S.roster){
    html+=`<div class="between" style="border-bottom:2px solid #B89B5E;padding:4px 0">
      <span class="rowflex"><span class="rport" data-fid="${f.id}"></span><b>${esc(f.name)}</b> <span class="tag">${B.classes[f.cls].n}</span>
      ${f.dead?'<span class="tag bad">dead</span>':f.wound>0?`<span class="tag bad">wounded ${f.wound}d</span>`:''}</span>
      ${f.dead?'':`<button class="pixbtn small" data-a="openfighter" data-fid="${f.id}">Sheet</button>`}</div>`;
  }
  if(!S.roster.length) html+='<p class="muted">Empty beds. The caravanserai (gate) has candidates.</p>';
  openPanel(html);
  document.querySelectorAll('.rport').forEach(el=>{ const f=S.roster.find(x=>x.id===el.dataset.fid); if(f) el.appendChild(portraitCanvas(f,40)); });
}
function openStaffPanel(k){
  const names={morshed:'The Morshed',hakim:'Hakim Borzuyeh',kaveh:'Ahangar Kaveh',ashpaz:'Ashpaz Golbahar'};
  const descs={
    morshed:'Drummer-master. His tempo is the pulse of training: each level raises every man’s daily gains.',
    hakim:'Physician. <b>Level 1:</b> tends one man each dawn. <b>Level 2:</b> two men. <b>Level 3 — master:</b> tends the whole house at once, in parallel. Without him you pay to treat men one by one.',
    kaveh:'Blacksmith. <b>Hired:</b> unlocks the gilded (gold) tier on every piece of gear. <b>Level 2:</b> repairs every weapon automatically each dawn. <b>Level 3:</b> his gear work is half price.',
    ashpaz:'Cook. Feeds one man per level for free each day, stretching every loaf.'};
  const st=S.staff[k];
  let html=`<h2>${names[k]}</h2><p>${descs[k]}</p>`;
  if(!st.hired){
    html+=`<p class="muted">Hire: ${B.hireCost[k]} darics, then ${B.wage[k]}/day wages.</p>
    <button class="pixbtn gold" data-a="hire" data-v="${k}" ${S.darics<B.hireCost[k]?'disabled':''}>Hire (${B.hireCost[k]}d)</button>`;
  } else {
    html+=`<p>Level ${st.lvl} of 3 · wage ${B.wage[k]+(st.lvl-1)}/day</p>`;
    if(st.lvl<3) html+=`<button class="pixbtn gold" data-a="upstaff" data-v="${k}" ${S.darics<B.upCost[st.lvl+1]?'disabled':''}>Raise to level ${st.lvl+1} (${B.upCost[st.lvl+1]}d)</button>`;
    else html+='<p class="tag good">A master of the craft.</p>';
  }
  if(k==='morshed'&&S.flags.humbleName) html+='<p class="muted">“A humble name,” he said of the house, and smiled. His drum lands a hair ahead of the beat, eager.</p>';
  if(k==='kaveh'&&st.hired) html+=`<p class="muted">“Banners are cut from aprons, child. Keep the steel honest.”</p>
    <button class="pixbtn small" data-a="repairall" ${S.darics<B.repairCost*2?'disabled':''}>Repair every weapon now (${B.repairCost*2}d)</button>`;
  html+=runHooks('staffPanel', k).filter(Boolean).join('');
  openPanel(html);
  RT.staffPanel=k;
}
function openGatePanel(tab){
  tab=tab||RT.gateTab||'serai'; RT.gateTab=tab; Coach.notify('gate');
  let html=`<h2>The Gate of the House</h2>
  <div class="rowflex" style="margin-bottom:8px">
    ${[['serai','Caravanserai'],['market','Market'],['bless','Fire temple'],['pit','Pit fight'],['ledger','Ledger']].concat(GATE_TABS.map(g=>[g.key,g.label])).map(t=>`<button class="pixbtn small ${tab===t[0]?'gold':''}" data-a="gatetab" data-v="${t[0]}">${t[1]}</button>`).join('')}
  </div>`;
  const extraTab=GATE_TABS.find(g=>g.key===tab);
  if(extraTab){ try{ html+=extraTab.render(); }catch(e){ console.error('gate tab '+tab+':', e); } }
  if(tab==='serai'){
    html+=`<p class="muted">Fresh men with every caravan (new faces every ${B.candidatesRefresh} days). The seller's word on stats; ceilings are anyone's guess.</p>`;
    const full=S.roster.filter(f=>!f.dead).length>=B.rosterCap;
    if(full) html+='<p class="tag bad">The dormitory is full.</p>';
    for(let i=0;i<S.candidates.length;i++){
      const cd=S.candidates[i], f=cd.f, st=f.stats;
      const show=v=>cd.hidden? (v>=10?'strong':'fair') : Math.floor(v);
      html+=`<div style="border:2px solid var(--ink);background:#DCC994;padding:5px 7px;margin-bottom:6px">
        <div class="between"><span class="rowflex"><span class="cport" data-i="${i}"></span><b>${esc(f.name)}</b> <span class="muted">${cd.kindName}</span> <span class="tag">${B.classes[f.cls].n}</span></span>
        <span><b>${cd.price}d</b></span></div>
        <div class="muted" style="font-style:italic">"${esc(cd.story)}"</div>
        <div class="muted">Zur ${show(st.zur)} · Tab ${show(st.tab)} · Charkh ${show(st.charkh)} · Fan ${show(st.fan)} · ${f.traits.map(t=>C.traits[t].n).join(', ')}</div>
        <div class="rowflex" style="margin-top:3px">
        ${cd.kind==='captive'? `<button class="pixbtn small gold" data-a="recruit" data-i="${i}" data-v="free" ${full||S.darics<cd.price?'disabled':''} title="Pay the ransom and strike the bond. A freedman fights with a whole heart.">Ransom & free (${cd.price}d)</button>
          <button class="pixbtn small dark" data-a="recruit" data-i="${i}" data-v="keep" ${full||S.darics<Math.round(cd.price*.7)?'disabled':''} title="Cheaper — and it cages the heart. Del stays low, and the city hears of it.">Indenture (${Math.round(cd.price*.7)}d)</button>` :
          `<button class="pixbtn small gold" data-a="recruit" data-i="${i}" ${full||S.darics<cd.price?'disabled':''}>Sign him (${cd.price}d)</button>`}
        </div></div>`;
    }
    if(!S.candidates.length) html+='<p class="muted">Only mules and rumor today.</p>';
  }
  if(tab==='market'){
    html+=econMarketTab();            // drifting prices, stock-a-week, sell surplus — js/12-economy.js
  }
  if(tab==='bless'){
    if(!S.owned) S.owned=S.blessings.slice();
    const hungN=S.blessings.length, slots=tilismSlots();
    html+=`<p class="muted">The fire temple sells worked tilism. Buy as many as you can afford — but only <b>${slots} may hang</b> in the house and take effect at once. Unhang one to make room for another. <b>${hungN}/${slots} hung.</b> Each ${B.blessPrice} darics.</p><div class="rowflex">`;
    for(const k in C.blessings){
      const owned=S.owned.includes(k), hung=S.blessings.includes(k);
      html+=`<div style="border:2px solid var(--ink);background:${hung?'#C9E0B8':owned?'#E3D7AE':'#DCC994'};padding:4px 6px;width:230px">
      <b>${C.blessings[k].n}</b>${hung?' <span class="tag good">HUNG</span>':owned?' <span class="tag">owned</span>':''}<br><span class="muted">${C.blessings[k].d}</span><br>
      ${!owned?`<button class="pixbtn small" data-a="bless" data-v="${k}" ${S.darics<B.blessPrice?'disabled':''}>Buy (${B.blessPrice}d)</button>`
        : hung?`<button class="pixbtn small dark" data-a="unhang" data-v="${k}">Take down</button>`
        :`<button class="pixbtn small gold" data-a="hang" data-v="${k}" ${hungN>=slots?'disabled':''}>Hang ${hungN>=slots?'('+slots+' up)':''}</button>`}</div>`;
    }
    html+=`</div>${hungN>=slots?'<p class="muted">Every hook is taken. Take one down to hang another.</p>':''}`;
  }
  if(tab==='pit'){
    html+=econPitTab();               // honor bouts by default, the blood-match toggle, exhibitions — js/12-economy.js
  }
  if(tab==='ledger'){
    html+=econLedgerTab();            // the Daftar: books, runway, tax, the Sarraf, the Satrap's favor — js/12-economy.js
  }
  openPanel(html);
  document.querySelectorAll('.cport').forEach(el=>{ const cd=S.candidates[+el.dataset.i]; if(cd) el.appendChild(portraitCanvas(cd.f,40)); });
}
/* ---- bars ---- */
function miniIcon(kind){
  const c=document.createElement('canvas'); c.width=9;c.height=9;c.style.width='18px';c.style.height='18px';c.style.imageRendering='pixelated';
  const g=c.getContext('2d');
  if(kind==='daric'){ g.fillStyle='#E3B93C'; g.fillRect(1,1,7,7); g.fillStyle='#B7842B'; g.fillRect(3,3,3,3); }
  if(kind==='food'){ g.fillStyle='#D9A75B'; g.fillRect(1,3,7,4); g.fillStyle='#B7894C'; g.fillRect(2,4,5,1); }
  if(kind==='water'){ g.fillStyle='#2FA7A0'; g.fillRect(3,1,3,3); g.fillRect(2,4,5,4); }
  if(kind==='farr'){ g.fillStyle='#E3B93C'; g.fillRect(4,0,1,9); g.fillRect(0,4,9,1); g.fillRect(2,2,1,1); g.fillRect(6,2,1,1); g.fillRect(2,6,1,1); g.fillRect(6,6,1,1); }
  return c;
}
function syncBars(){
  // the title and the ending screen own the whole stage: nothing (e.g. the finale's fightdone) may bring the bars back
  if(!S||RT.mode==='title'||RT.mode==='ending'||S.ending){ $('topbar').hidden=true; $('bottombar').hidden=true; return; }
  $('topbar').hidden=false; $('bottombar').hidden=false;
  const tb=$('topbar');
  const alive=S.roster.filter(f=>!f.dead).length;
  const next= S.nextGamesDay? `Games: day ${S.nextGamesDay} (${S.gamesInfo?esc(S.gamesInfo.houseName):''})` : (S.day<B.YEAR_DAYS?'':'');
  tb.innerHTML=`<span class="day">DAY ${S.day}/${B.YEAR_DAYS}</span>
    <span class="res" title="The season — the Nowruz year runs Spring → Winter">${seasonName()}${isRainy()?' · rain':''}</span>
    <span class="res" title="Darics — gold"><span class="ic" data-ic="daric"></span> <b>${Math.floor(S.darics)}</b></span>
    <span class="res ${S.food<alive?'warn':''}" title="Food — 1 per fighter per day"><span class="ic" data-ic="food"></span> ${Math.floor(S.food)}</span>
    <span class="res ${S.water<alive?'warn':''}" title="Water — 1 per fighter per day"><span class="ic" data-ic="water"></span> ${Math.floor(S.water)}</span>
    <span class="res" title="Farr — glory. ${B.finaleFameNeed}+ Farr, or 4 Haft Khan trials cleared, earns the Nowruz invitation"><span class="ic" data-ic="farr"></span> ${Math.floor(S.farr)}</span>
    <span class="res">${next}</span>
    ${runHooks('topbar').filter(Boolean).join('')}
    <span class="spacer"></span>
    <button class="pixbtn small speedbtn ${S.speed===0?'on':''}" data-a="speed" data-v="0" title="pause (Spacebar)">❚❚</button>
    <button class="pixbtn small speedbtn ${S.speed===1?'on':''}" data-a="speed" data-v="1" title="normal speed">1×</button>
    <button class="pixbtn small speedbtn ${S.speed===2?'on':''}" data-a="speed" data-v="2" title="double speed">2×</button>
    <button class="pixbtn small speedbtn ${S.speed===3?'on':''}" data-a="speed" data-v="3" title="triple speed">3×</button>
    <button class="pixbtn small" data-a="settings" title="Settings, volume & tutorial">MENU</button>`;
  tb.querySelectorAll('.ic').forEach(el=>el.appendChild(miniIcon(el.dataset.ic)));
  const ch=$('chips'); ch.innerHTML='';
  for(const f of S.roster){
    const d=document.createElement('div');
    d.className='chip'+(f.dead?' dead':'');
    d.dataset.a='openfighter'; d.dataset.fid=f.id;
    d.title=f.name+(f.dead?' — dead':' — '+B.classes[f.cls].n);
    d.appendChild(portraitCanvas(f,46));
    const nm=document.createElement('div'); nm.textContent=f.name.slice(0,8); d.appendChild(nm);
    const hb=document.createElement('div'); hb.className='hpbar'; const i=document.createElement('i'); i.style.width=clamp(f.hp/maxHp(f)*100,0,100)+'%'; hb.appendChild(i); d.appendChild(hb);
    const st=document.createElement('div'); st.className='st'; st.textContent=f.dead?'✝':(f.wound>0?'wound':({zur:'STR',tab:'END',charkh:'SPD',fan:'CBT',rest:'rest',idle:'idle'})[f.training]); d.appendChild(st);
    ch.appendChild(d);
  }
  $('actions').innerHTML=`<div class="row">
    <button class="pixbtn small" data-a="gate" data-v="serai">Caravanserai</button>
    <button class="pixbtn small" data-a="gate" data-v="market">Market</button></div>
    <div class="row"><button class="pixbtn small" data-a="gate" data-v="pit">Pit fight</button>
    <button class="pixbtn small" data-a="gate" data-v="bless">Temple</button>
    <button class="pixbtn small" data-a="gate" data-v="ledger">Ledger</button></div>
    ${runHooks('actionBar').filter(Boolean).join('')}`;
}
