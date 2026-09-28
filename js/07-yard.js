'use strict';
/* ============================================================
   THE YARD — posts, buildings, drag & drop
   ============================================================ */
const POSTS=[{x:90,y:200},{x:170,y:200},{x:250,y:200},{x:330,y:200},{x:410,y:200},
             {x:130,y:252},{x:210,y:252},{x:290,y:252}];
const BUILDINGS=[
  {id:'dorm',   x:8,   y:96, w:112, h:54, label:'Dormitory — the roster'},
  {id:'sardamB',x:130, y:92, w:74, h:58, label:'Sardam — the Morshed (training master)'},
  {id:'kitchen',x:212, y:100, w:52, h:50, label:'Kitchen — the Ashpaz'},
  {id:'hakim',  x:272, y:100, w:50, h:50, label:'Hakim’s tent — healing'},
  {id:'forge',  x:330, y:94, w:66, h:56, label:'Forge — Ahangar Kaveh'},
  {id:'gate',   x:404, y:92, w:66, h:58, label:'Gate — caravanserai, market, pit'}
];
function assignPosts(){
  const alive=S.roster.filter(f=>!f.dead);
  const used=new Set();
  alive.forEach(f=>{ if(f.post>=0&&f.post<POSTS.length&&!used.has(f.post)) used.add(f.post); else f.post=-1; });
  alive.forEach(f=>{ if(f.post<0){ for(let i=0;i<POSTS.length;i++) if(!used.has(i)){ f.post=i; used.add(i); break; } } });
}
function skyColor(){
  const t=S?S.t/B.DAY_MS:0.4;
  const stops=[[0,'#2B2640'],[0.12,'#C97A4A'],[0.3,'#7FB4D9'],[0.6,'#8CC0E0'],[0.78,'#D98A4E'],[0.9,'#3A3458'],[1,'#221E38']];
  for(let i=0;i<stops.length-1;i++){
    if(t>=stops[i][0]&&t<=stops[i+1][0]){
      const f=(t-stops[i][0])/(stops[i+1][0]-stops[i][0]);
      return mixCol(stops[i][1],stops[i+1][1],f);
    } }
  return '#7FB4D9';
}
function mixCol(a,b,f){
  const pa=parseInt(a.slice(1),16), pb=parseInt(b.slice(1),16);
  return `rgb(${Math.round(lerp(pa>>16,pb>>16,f))},${Math.round(lerp((pa>>8)&255,(pb>>8)&255,f))},${Math.round(lerp(pa&255,pb&255,f))})`;
}
/* ---- seasons (Nowruz year: 4 seasons of 24 days) ---- */
const SEASONS=['Spring','Summer','Autumn','Winter'];
const SEASONTINT=['rgba(120,180,120,0.06)','rgba(255,200,110,0.07)','rgba(200,140,70,0.08)','rgba(150,180,225,0.10)'];
function seasonIdx(){ return S? Math.floor((S.day-1)/24)%4 : 0; }
function seasonName(){ return SEASONS[seasonIdx()]; }
function isRainy(){ const s=seasonIdx(); return s===2||s===3; }   // autumn & winter
function drawRain(){
  const heavy=seasonIdx()===3, n=heavy?64:42, tm=Date.now()*0.5;
  CTX.strokeStyle='rgba(186,206,234,'+(heavy?0.5:0.34)+')'; CTX.lineWidth=1;
  for(let i=0;i<n;i++){ const x=((i*89+tm*(0.6+(i%5)*0.12))%500)-12, y=((i*61+tm*(1.3+(i%4)*0.25))%300);
    CTX.beginPath(); CTX.moveTo(x,y); CTX.lineTo(x-2,y+7); CTX.stroke(); }
}
const BLESSCOL={bahram:'#C0392B',anahita:'#2FA7A0',mithra:'#E3B93C',rakhsh:'#8A3060',zal:'#4D7C3A',atar:'#E3742C'};
const STNAME={dorm:'DORM',sardamB:'MORSHED',kitchen:'KITCHEN',hakim:'HAKIM',forge:'FORGE',gate:'GATE'};
function drawLudus(){
  const t=S.t/B.DAY_MS;
  // ---- interior fill (enclosed: no open sky) ----
  px(0,0,480,270,'#C49A5C');
  px(0,0,480,158,'#BE9456');
  // ---- domed ceiling ----
  CTX.fillStyle='#B68C50'; CTX.beginPath(); CTX.moveTo(-12,90); CTX.quadraticCurveTo(240,-34,492,90); CTX.lineTo(492,-12); CTX.lineTo(-12,-12); CTX.closePath(); CTX.fill();
  CTX.strokeStyle='#A57B44'; CTX.lineWidth=1;
  for(let r=0;r<4;r++){ CTX.beginPath(); CTX.moveTo(-12,84-r*18); CTX.quadraticCurveTo(240,-34-r*14,492,84-r*18); CTX.stroke(); }
  for(let i=1;i<11;i++){ const x=i*44; CTX.beginPath(); CTX.moveTo(x,88); CTX.lineTo(240+(x-240)*0.28,10); CTX.stroke(); }
  // skylight (roozan) — the only daylight, comes through the dome (overcast when rainy)
  const skc = isRainy()? mixCol(skyColor(), '#6E7687', 0.55) : skyColor();
  CTX.fillStyle=skc; CTX.beginPath(); CTX.arc(240,26,15,0,7); CTX.fill();
  CTX.strokeStyle='#7A5230'; CTX.lineWidth=2; CTX.beginPath(); CTX.arc(240,26,15,0,7); CTX.stroke();
  px(226,25,28,2,'#7A5230'); px(239,12,2,28,'#7A5230');
  CTX.fillStyle='rgba(246,236,201,'+(t>0.14&&t<0.84?0.12:0.03)+')';
  CTX.beginPath(); CTX.moveTo(230,32); CTX.lineTo(250,32); CTX.lineTo(308,200); CTX.lineTo(172,200); CTX.closePath(); CTX.fill();
  // ---- back wall ----
  px(0,86,480,72,'#C49A5C'); px(0,86,480,3,'#A57B44');
  drawBlessingsWall();
  drawBuildings();
  // hanging oil lamps
  for(const lx of [62,182,302,422]){ px(lx,86,1,9,'#3A2415'); const fl=(Math.floor(S.t/200)+lx)%2; px(lx-3,95,7,6,'#5A4632'); px(lx-2,97,5,4, fl?'#F6C24A':'#E3742C'); px(lx-1,93-fl,3,3,'rgba(246,196,74,.4)'); }
  // ---- floor ----
  px(0,158,480,112,'#D9B36C');
  for(let i=0;i<24;i++) px(i*20,158,18,4, i%2?'#C9A055':'#B98850');
  for(let i=0;i<60;i++) px((i*67+13)%478,(166+(i*37)%100),2,1,'#C9A055');
  // sunken octagonal gowd at the heart of the floor
  drawGowdPit(240,182,72,18);
  // posts
  for(let i=0;i<POSTS.length;i++){
    const p=POSTS[i];
    CTX.fillStyle='#C9A055'; CTX.beginPath(); CTX.ellipse(p.x,p.y+1,14,4,0,0,7); CTX.fill();
    px(p.x-1,p.y-3,3,5,'#8a5e34');
    if(RT.drag && dist({x:RT.mx,y:RT.my},p)<40){ CTX.strokeStyle='#E3B93C'; CTX.lineWidth=2; CTX.beginPath(); CTX.ellipse(p.x,p.y+1,16,5,0,0,7); CTX.stroke(); }
  }
  if(S.nextGamesDay){ px(440,60,30,24,'#A4502E'); px(441,61,28,2,'#E3B93C');
    CTX.fillStyle='#F6ECC9'; CTX.font='10px VT323'; CTX.fillText('GAMES',444,72); CTX.fillText('DAY '+S.nextGamesDay,443,80); }
  // night dim
  const dim = (t<0.08||t>0.92)?0.34 : (t<0.18||t>0.82?0.16:0);
  if(dim>0){ CTX.fillStyle='rgba(20,18,40,'+dim+')'; CTX.fillRect(0,0,480,270); }
  // seasonal tint
  CTX.fillStyle=SEASONTINT[seasonIdx()]; CTX.fillRect(0,0,480,270);
}
function drawGowdPit(cx,cy,rx,ry){
  CTX.fillStyle='#A87C44'; CTX.beginPath(); CTX.ellipse(cx,cy,rx,ry,0,0,7); CTX.fill();
  CTX.fillStyle='#8F6A38'; CTX.beginPath(); CTX.ellipse(cx,cy+2,rx-6,ry-3,0,0,7); CTX.fill();
  CTX.fillStyle='#C9A055'; CTX.beginPath(); CTX.ellipse(cx,cy+3,rx-13,ry-6,0,0,7); CTX.fill();
}
function drawBlessingsWall(){
  const hung=(S.blessings||[]).slice(0,3); const xs=[150,240,330];
  for(let i=0;i<hung.length;i++){
    const x=xs[i], col=BLESSCOL[hung[i]]||'#E3B93C', sway=Math.round(Math.sin(Date.now()*0.002+i)*1);
    px(x-7,40,14,2,'#3A2415');                       // rod
    px(x-5+sway,42,10,17,col); px(x-5+sway,42,10,2,'#1E1410'); px(x-5+sway,57,10,2,'#1E1410');
    px(x-2+sway,47,4,4,'#F6ECC9'); px(x-1+sway,48,2,2,col);
  }
}
function drawBuildings(){
  CTX.font='8px VT323';
  for(const b of BUILDINGS){
    // recessed arched niche
    CTX.fillStyle='#A77C42'; CTX.beginPath(); CTX.moveTo(b.x,b.y+12); CTX.quadraticCurveTo(b.x+b.w/2,b.y-6,b.x+b.w,b.y+12); CTX.lineTo(b.x+b.w,b.y+6); CTX.lineTo(b.x,b.y+6); CTX.closePath(); CTX.fill();
    px(b.x,b.y+10,b.w,b.h-12,'#8F6A38');
    px(b.x+2,b.y+12,b.w-4,b.h-16,'#7A5A2E');
    if(b.id==='dorm'){ for(let i=0;i<3;i++){ px(b.x+12+i*34,b.y+22,18,24,'#3A2415'); px(b.x+12+i*34,b.y+20,18,3,'#2A1810'); } }
    if(b.id==='sardamB'){ px(b.x+6,b.y+34,b.w-12,14,'#9A7B4F'); px(b.x+9,b.y+30,b.w-18,5,'#B7894C');
      px(b.x+b.w-17,b.y+14,9,9,'#E3B93C'); px(b.x+b.w-15,b.y+16,5,5,'#B7842B'); }
    if(b.id==='kitchen'){ px(b.x+9,b.y+30,15,16,'#3A2415'); px(b.x+27,b.y+34,14,10,'#7A1F1F'); const sm=(S.t/300|0)%4; px(b.x+33,b.y+24-sm*2,3,3,'rgba(240,240,230,.5)'); }
    if(b.id==='hakim'){ px(b.x+b.w/2-8,b.y+18,16,28,'#5A4632'); px(b.x+b.w/2-4,b.y+26,8,3,'#2FA7A0'); px(b.x+b.w/2-1,b.y+24,2,7,'#2FA7A0'); }
    if(b.id==='forge'){ px(b.x+8,b.y+30,16,16,'#3A2415'); const fl=(S.t/220|0)%3; px(b.x+11,b.y+34-fl,9,9+fl,'#E3742C'); px(b.x+13,b.y+38-fl,5,5,'#F6C24A'); px(b.x+30,b.y+38,22,7,'#6b6f78'); px(b.x+40,b.y+30,4,8,'#4a4e58'); }
    if(b.id==='gate'){ px(b.x+8,b.y+14,b.w-16,b.h-18,'#3A2415'); px(b.x+10,b.y+16,b.w-20,b.h-22,'#5C4226');
      px(b.x+b.w/2-1,b.y-2,2,7,'#3A2415'); const fw=(S.t/400|0)%2; px(b.x+b.w/2+1,b.y-1,12+fw,6,'#A93A3A'); px(b.x+b.w/2+3,b.y+1,4,2,'#E3B93C'); }
    const lab=STNAME[b.id]; CTX.fillStyle='#F6ECC9'; CTX.fillText(lab, b.x+b.w/2-CTX.measureText(lab).width/2, b.y+b.h+0);
  }
}
/* ---- ludus floaters (stat-gain feedback) ---- */
function ludusFloat(x,y,txt,col){ RT.ludusFx.push({x,y,txt,col:col||'#9FE2A0',t:1300}); }
function ludusGain(f,txt){ const sp=RT.sprites.find(s=>s.fid===f.id); ludusFloat(sp?sp.x:240, sp?sp.y-40:200, txt,'#9FE2A0'); AU.sfx('gain'); }
function updateLudusFx(dt){ for(const fx of RT.ludusFx){ fx.t-=dt; fx.y-=dt*0.013; } RT.ludusFx=RT.ludusFx.filter(fx=>fx.t>0); }
function drawLudusFx(){ CTX.font='10px VT323';
  for(const fx of RT.ludusFx){ const a=clamp(fx.t/1300,0,1); CTX.globalAlpha=a;
    const w=CTX.measureText(fx.txt).width; px(fx.x-2,fx.y-9,2,2,'#F6E27A');
    CTX.fillStyle='#10240E'; CTX.fillText(fx.txt,Math.round(fx.x)-w/2+1,Math.round(fx.y)+1);
    CTX.fillStyle=fx.col; CTX.fillText(fx.txt,Math.round(fx.x)-w/2,Math.round(fx.y)); CTX.globalAlpha=1; }
}
/* ---- subtle danger warnings ---- */
function ludusDanger(){
  const alive=S.roster.filter(f=>!f.dead).length, list=[];
  if(S.darics<0) list.push({t:`In debt — deed forfeit in ${Math.max(1,3-(S.flags.brokeDays||0))} day(s)! Take a FREE Pit fight (Gate) now.`,c:'#C0392B'});
  else if(S.darics<18) list.push({t:'Darics low — a Pit fight (Gate) is free and pays. Use it before debt.',c:'#E3B93C'});
  if(S.food<=0) list.push({t:'No food! Your men starve — buy at the Market (Gate)',c:'#C0392B'});
  else if(S.food<alive) list.push({t:'Food running short — top up at the Market',c:'#E3B93C'});
  if(S.water<=0) list.push({t:'No water! Your men thirst — buy at the Market (Gate)',c:'#C0392B'});
  else if(S.water<alive) list.push({t:'Water running short — top up at the Market',c:'#E3B93C'});
  return list;
}
function drawWarnRibbon(){
  const list=ludusDanger(); if(!list.length) return;
  const msg = list.find(m=>m.c==='#C0392B') || list[0];
  const pulse=0.45+0.4*Math.sin(Date.now()*0.005);
  CTX.globalAlpha=clamp(pulse,0,1); px(0,256,480,14, msg.c==='#C0392B'?'#3a0e0e':'#3a2c0e'); CTX.globalAlpha=1;
  px(0,255,480,1,msg.c);
  CTX.font='11px VT323'; CTX.fillStyle=msg.c; CTX.fillText('! '+msg.t, 6, 266);
}
/* sprites: one per living fighter, standing at posts */
function syncSprites(){
  for(const f of S.roster){
    if(f.dead) continue;
    if(!RT.sprites.find(s=>s.fid===f.id)){
      const p=POSTS[f.post]||POSTS[0];
      RT.sprites.push({fid:f.id, x:p.x, y:p.y, frame:0, ft:rnd()*400});
    }
  }
  RT.sprites=RT.sprites.filter(s=>S.roster.some(f=>f.id===s.fid&&!f.dead));
}
function updateSprites(dt){
  syncSprites();
  for(const sp of RT.sprites){
    const f=S.roster.find(x=>x.id===sp.fid); if(!f||f.post<0) continue;
    sp.ft+=dt; const spd={zur:340,tab:520,charkh:200,fan:380,rest:900,idle:700}[f.training]||600;
    if(sp.ft>spd){ sp.ft=0; sp.frame++; }
    const p=POSTS[f.post];
    if(RT.drag&&RT.drag.fid===f.id){ sp.x=RT.mx; sp.y=RT.my+18; continue; }
    sp.x+=(p.x-sp.x)*Math.min(1,dt*0.012);
    sp.y+=(p.y-sp.y)*Math.min(1,dt*0.012);
  }
}
function spritePose(f,frame){
  if(f.wound>0) return 'rest';
  switch(f.training){
    case 'zur': return 'trainZur';
    case 'tab': return 'trainTab';
    case 'charkh': return 'trainCharkh';
    case 'fan': return frame%4<1?'attack':(frame%4<2?'windup':'idle');
    case 'rest': return 'rest';
    default: return 'idle';
  }
}
function drawSpritesLudus(){
  // the Morshed on his platform, drumming
  if(S.staff.morshed.hired){
    const mb=BUILDINGS.find(b=>b.id==='sardamB');
    const mf=(S.t/(30000/AU.tempo)|0)%2;
    drawBig(mb.x+26,mb.y+34,{skin:3,tunic:6,hair:1,beard:2,cls:'none',pose:'rest',frame:mf,dir:1,gear:{}});
    px(mb.x+34,mb.y+22,12,7,'#B7894C'); px(mb.x+34,mb.y+20,12,3,'#E8D9B0');
    px(mb.x+30+(mf?2:0),mb.y+16,3,5,SKINS[3]); px(mb.x+44-(mf?2:0),mb.y+16,3,5,SKINS[3]);
  }
  if(S.staff.kaveh.hired){ const fb=BUILDINGS.find(b=>b.id==='forge'); const kf=(S.t/420|0)%2;
    drawBig(fb.x+46,fb.y+54,{skin:4,tunic:6,hair:0,beard:2,cls:'none',pose:kf?'attack':'windup',frame:kf,dir:-1,gear:{},noWeapon:true});
    if(kf) px(fb.x+34,fb.y+34,3,3,'#F6C24A'); }
  if(S.staff.ashpaz.hired){ const kb=BUILDINGS.find(b=>b.id==='kitchen');
    drawBig(kb.x+38,kb.y+50,{skin:2,tunic:4,hair:3,beard:1,cls:'none',pose:'idle',frame:0,dir:-1,gear:{}}); }
  if(S.staff.hakim.hired){ const hb=BUILDINGS.find(b=>b.id==='hakim');
    drawBig(hb.x+14,hb.y+50,{skin:1,tunic:2,hair:1,beard:2,cls:'none',pose:'idle',frame:0,dir:1,gear:{}}); }
  // fighters at posts (y-sorted, dragged one last)
  const sorted=RT.sprites.slice().sort((a,b)=>(RT.drag&&RT.drag.fid===a.fid?1e3:a.y)-(RT.drag&&RT.drag.fid===b.fid?1e3:b.y));
  for(const sp of sorted){
    const f=S.roster.find(x=>x.id===sp.fid); if(!f) continue;
    const dragging=RT.drag&&RT.drag.fid===f.id;
    if(dragging){ CTX.fillStyle='#00000044'; CTX.beginPath(); CTX.ellipse(sp.x,POSTS[f.post]?POSTS[f.post].y+1:sp.y,12,4,0,0,7); CTX.fill(); }
    const pose=spritePose(f,sp.frame);
    drawBig(sp.x,sp.y-(dragging?6:0),{skin:f.skin,tunic:f.tunic,hair:f.hair,beard:f.beard,cls:f.cls,gear:f.gear,
      pose, frame:sp.frame, dir: sp.x<240?1:-1, bandage:f.wound>0});
    drawTrainProps(sp.x,sp.y,f,sp.frame);
    if(RT.hoverFid===f.id&&!dragging){ CTX.strokeStyle='#E3B93C'; CTX.lineWidth=1; CTX.strokeRect(sp.x-11,sp.y-38,22,40); }
    if(f.wcond<50){ CTX.fillStyle='#C0392B'; CTX.font='10px VT323'; CTX.fillText('!',sp.x+10,sp.y-30); }
  }
}
/* ---- pointer: hover, click vs drag ---- */
function canvasPos(e){ const r=cv.getBoundingClientRect(); return { x:(e.clientX-r.left)/r.width*480, y:(e.clientY-r.top)/r.height*270 }; }
function fighterAt(p){
  for(const sp of RT.sprites){
    if(Math.abs(p.x-sp.x)<12 && p.y>sp.y-40 && p.y<sp.y+4){ const f=S.roster.find(x=>x.id===sp.fid); if(f) return f; }
  }
  return null;
}
cv.addEventListener('mousemove',e=>{
  const p=canvasPos(e); RT.mx=p.x; RT.my=p.y;
  if(RT.mode!=='ludus'){ $('hoverlabel').style.display='none'; return; }
  if(RT.press && !RT.drag && dist(p,RT.press)>8){ RT.drag={fid:RT.press.fid}; }
  let label='', fid=null;
  const f=fighterAt(p);
  if(f){ label=`${f.name} — ${f.wound>0?'wounded ('+f.wound+'d)':({zur:'training strength',tab:'training endurance',charkh:'training speed',fan:'sparring',rest:'resting',idle:'idle'})[f.training]}`; fid=f.id; }
  else for(const b of BUILDINGS){ if(p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h){ label=b.label; } }
  RT.hoverFid=fid;
  const hl=$('hoverlabel');
  if(label&&!RT.drag){ hl.textContent=label; hl.style.display='block';
    const r=cv.getBoundingClientRect();
    hl.style.left=clamp(e.clientX-r.left+14,0,r.width-170)+'px'; hl.style.top=(e.clientY-r.top+12)+'px';
    cv.style.cursor='pointer';
  } else { hl.style.display='none'; cv.style.cursor=RT.drag?'grabbing':'default'; }
});
cv.addEventListener('mousedown',e=>{
  AU.init();
  if(RT.mode!=='ludus'||RT.modal||RT.panel) return;
  const p=canvasPos(e);
  const f=fighterAt(p);
  if(f){ RT.press={fid:f.id, x:p.x, y:p.y}; }
});
window.addEventListener('mouseup',e=>{
  if(RT.mode!=='ludus'){ RT.press=null; RT.drag=null; return; }
  const p=canvasPos(e);
  if(RT.drag){
    const f=S.roster.find(x=>x.id===RT.drag.fid);
    if(f){
      let best=-1, bd=46;
      for(let i=0;i<POSTS.length;i++){ const d=dist(p,POSTS[i]); if(d<bd){ bd=d; best=i; } }
      if(best>=0){
        const other=S.roster.find(x=>!x.dead&&x.post===best&&x.id!==f.id);
        if(other) other.post=f.post;
        f.post=best;
        AU.sfx('thud');
      }
    }
    RT.drag=null; RT.press=null; return;
  }
  if(RT.press){
    const f=S.roster.find(x=>x.id===RT.press.fid);
    RT.press=null;
    if(f&&!RT.panel&&!RT.modal) openFighterPanel(f.id);
    return;
  }
  if(RT.modal||RT.panel) return;
  for(const b of BUILDINGS){ if(p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h){
    if(b.id==='dorm') return openRosterPanel();
    if(b.id==='kitchen') return openStaffPanel('ashpaz');
    if(b.id==='hakim') return openStaffPanel('hakim');
    if(b.id==='sardamB') return openStaffPanel('morshed');
    if(b.id==='forge') return openStaffPanel('kaveh');
    if(b.id==='gate') return openGatePanel();
  } }
});
