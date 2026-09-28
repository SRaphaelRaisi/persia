'use strict';
/* ============================================================
   THE HALL — posts, niches, lighting, staff life, drag & drop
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
  const t=hallT();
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
const BLESSCOL={bahram:'#C0392B',anahita:'#2FA7A0',mithra:'#E3B93C',rakhsh:'#8A3060',zal:'#4D7C3A',atar:'#E3742C'};
const STNAME={dorm:'DORM',sardamB:'MORSHED',kitchen:'KITCHEN',hakim:'HAKIM',forge:'FORGE',gate:'GATE'};
const HPAL={ lapis:['#142352','#1B2F66','#2B4C8C','#4F7BC8','#9CC3F0'], turq:['#15504c','#1F6F6A','#2FA7A0','#7DE0D2'],
  gold:['#6b420c','#8C5A12','#C8901E','#E3B93C','#FFF1A8'], wood:['#2e1c0e','#4A2E18','#6E4A2A','#8E6538','#ab8150'],
  plaster:['#9a7442','#B8904F','#CCA466','#DDBB7E','#EACB93'], cream:'#EDE3CB', ink:'#1E1410' };
const ROOZAN={x:240,y:24,r:14};
function domeY(x){ const t=(x+12)/504; return 90-248*t*(1-t); }       // springing line of the dome
function vsrng(seed){ let s=seed>>>0; return ()=>{ s=(Math.imul(s,1664525)+1013904223)>>>0; return s/4294967296; }; }

/* ============================================================
   BAKED HALL — everything that never moves, drawn once
   ============================================================ */
let HALLBG=null;
function archH(u){ return Math.pow(Math.max(0,1-Math.abs(u)),0.55); }      // ogival (pointed) arch profile
function drawCalligraphy(x0,y0,w,h,col,seed){ // an original, script-like ornamental frieze (not any real alphabet)
  const r=vsrng(seed), base=y0+h-2; let x=x0+2;
  px(x0,base+1,w,1,col);
  while(x<x0+w-4){
    const k=r();
    if(k<0.28){ const hh=3+Math.floor(r()*(h-3)); px(x,base-hh+1,1,hh,col); if(r()<.5) px(x+1,base-hh+1,1,1,col); x+=2+Math.floor(r()*2); }
    else if(k<0.5){ px(x,base-1,3,1,col); px(x,base-2,1,1,col); px(x+3,base-2,1,2,col); if(r()<.5) px(x+1,base-4,1,1,col); x+=5; }
    else if(k<0.66){ const L=4+Math.floor(r()*6); px(x,base,L,1,col); px(x+L,base-1,1,1,col); px(x-1,base-1,1,1,col); if(r()<.6) px(x+(L>>1),base+ (h>7?1:0)-3,1,1,col); x+=L+2; }
    else if(k<0.8){ px(x,base-3,2,1,col); px(x+2,base-2,1,2,col); px(x,base-1,2,1,col); x+=4; }
    else { px(x+1,base-5,1,1,col); if(r()<.5) px(x+3,base-5,1,1,col); x+=3; }
  }
}
function drawStar8(cx,cy,r,a,b,line){ // an eight-pointed star tile: square + diamond
  for(let dy=-r;dy<=r;dy++) for(let dx=-r;dx<=r;dx++){
    const inSq=Math.abs(dx)<=r*0.7&&Math.abs(dy)<=r*0.7, inDi=Math.abs(dx)+Math.abs(dy)<=r;
    if(inSq||inDi){ const edge=(inSq&&(Math.abs(dx)===Math.round(r*0.7)||Math.abs(dy)===Math.round(r*0.7))&&!(Math.abs(dx)+Math.abs(dy)<r))||(inDi&&Math.abs(dx)+Math.abs(dy)===r);
      px(cx+dx,cy+dy,1,1,edge?line:(Math.abs(dx)+Math.abs(dy)<=r*0.45?b:a)); } }
}
function bakeHall(){
  const c=mkCanvas(LOGW,LOGH), old=CTX; CTX=ctxOf(c);
  try{
    const r=vsrng(7);
    /* tympanum plaster */
    px(0,0,LOGW,98,HPAL.plaster[2]);
    for(let i=0;i<900;i++){ const x=Math.floor(r()*LOGW), y=Math.floor(r()*98); px(x,y,1,1,r()<.5?HPAL.plaster[1]:HPAL.plaster[3]); }
    // two tile medallions on the side walls
    for(const mx of [66,414]){ const my=Math.round(domeY(mx))+20;
      if(my<80){ pxEllipse(mx,my,9,8,HPAL.gold[2]); pxEllipse(mx,my,8,7,HPAL.lapis[2]); drawStar8(mx,my,6,HPAL.turq[2],HPAL.lapis[3],HPAL.cream); } }
    /* the dome: brick courses converging on the roozan */
    for(let x=0;x<LOGW;x++){ const y0=Math.floor(domeY(x)); px(x,0,1,y0,'#B7884C'); }
    const R0=(t)=>[-12+504*t, 90-248*t*(1-t)];
    for(let k=1;k<=8;k++){ const f=1-k/9; let prev=null;
      for(let i=0;i<=120;i++){ const t=i/120, p=R0(t), q=[ROOZAN.x+(p[0]-ROOZAN.x)*f, ROOZAN.y+(p[1]-ROOZAN.y)*f];
        if(prev) pxLine(prev[0],prev[1],q[0],q[1],'#936636'); prev=q; } }
    for(let i=0;i<=30;i++){ const t=i/30, p=R0(t), a=[ROOZAN.x+(p[0]-ROOZAN.x)*0.2, ROOZAN.y+(p[1]-ROOZAN.y)*0.2];
      pxLine(a[0],a[1],p[0],p[1],'#936636'); if(i%2===0) pxLine(a[0]+1,a[1],p[0]+1,p[1],'#C99A5C'); }
    // staggered brick joints between the courses (instead of noise)
    for(let k=1;k<8;k++){ const f0=1-k/9, f1=1-(k+1)/9, n=26+k*6;
      for(let i=0;i<n;i++){ const t=(i+(k%2)*0.5)/n, p=R0(t), a=[ROOZAN.x+(p[0]-ROOZAN.x)*f0, ROOZAN.y+(p[1]-ROOZAN.y)*f0], b=[ROOZAN.x+(p[0]-ROOZAN.x)*f1, ROOZAN.y+(p[1]-ROOZAN.y)*f1];
        pxLine(a[0],a[1],lerp(a[0],b[0],0.8),lerp(a[1],b[1],0.8),'#a4773f'); } }
    for(let i=0;i<160;i++){ const x=Math.floor(r()*LOGW), y=Math.floor(r()*domeY(x)); if(y>2) px(x,y,1,1,r()<.5?'#ad8046':'#c0925a'); }
    // the roozan's rosette ring
    pxEllipse(ROOZAN.x,ROOZAN.y,ROOZAN.r+7,ROOZAN.r+6,HPAL.lapis[1]);
    for(let k=0;k<16;k++){ const a=k/16*Math.PI*2; px(ROOZAN.x+Math.round(Math.cos(a)*(ROOZAN.r+4))-1,ROOZAN.y+Math.round(Math.sin(a)*(ROOZAN.r+3.5))-1,3,3,k%2?HPAL.turq[2]:HPAL.gold[3]); }
    pxEllipse(ROOZAN.x,ROOZAN.y,ROOZAN.r+2,ROOZAN.r+1,HPAL.wood[1]);
    /* cornice (muqarnas band) along the dome's springing line */
    for(let x=0;x<LOGW;x++){ const y=Math.round(domeY(x)); px(x,y,1,2,HPAL.wood[1]); px(x,y+2,1,3,x%6<3?HPAL.lapis[2]:HPAL.lapis[1]); px(x,y+5,1,1,HPAL.gold[2]); if(x%6===1) px(x,y+3,1,1,HPAL.gold[4]); }
    /* back wall */
    px(0,86,LOGW,3,HPAL.wood[1]); px(0,86,LOGW,1,HPAL.wood[3]);
    px(0,89,LOGW,8,HPAL.lapis[2]); px(0,89,LOGW,1,HPAL.lapis[1]); drawCalligraphy(0,89,LOGW,8,HPAL.cream,11);
    px(0,97,LOGW,1,HPAL.gold[3]); px(0,98,LOGW,1,HPAL.gold[1]);
    px(0,99,LOGW,47,HPAL.plaster[3]);
    for(let i=0;i<700;i++){ const x=Math.floor(r()*LOGW), y=99+Math.floor(r()*47); px(x,y,1,1,r()<.55?HPAL.plaster[2]:HPAL.plaster[4]); }
    // tile dado: eight-pointed stars on lapis
    px(0,146,LOGW,12,HPAL.lapis[1]); px(0,146,LOGW,1,HPAL.gold[2]);
    for(let x=6;x<LOGW;x+=12) drawStar8(x,152,4,HPAL.turq[2],HPAL.cream,HPAL.turq[0]);
    px(0,156,LOGW,2,HPAL.wood[1]);
    /* niches (iwans) */
    for(const b of BUILDINGS) bakeNiche(b,r);
    /* floor: brick paving with perspective */
    let y=158, row=0;
    while(y<LOGH){ const h=3+Math.floor((y-158)/26), w=h*3+2, off=(row%2)*Math.floor(w/2);
      for(let x=-off;x<LOGW;x+=w){ const v=r(); px(x,y,w,h,v<.33?'#C39A5E':v<.66?'#B98F55':'#CBA468'); px(x,y,w,1,'#D5B071'); px(x+w-1,y,1,h,'#9C7442'); }
      px(0,y+h-1,LOGW,1,'#9C7442'); y+=h; row++; }
    for(let i=0;i<500;i++){ const x=Math.floor(r()*LOGW), yy=158+Math.floor(r()*112); px(x,yy,1,1,r()<.5?'#A98048':'#D9B676'); }
    px(0,158,LOGW,2,'#7a5630');
    /* the gowd: the sunken octagonal pit */
    bakeGowd(240,182,74,19);
    /* felt training mats at every post */
    POSTS.forEach((p,i)=>{ const x=p.x, yy=p.y; const col=[['#7a2424','#b8403a'],['#1f3f75','#3563a8'],['#5a3c1c','#8a6232']][i%3];
      px(x-13,yy-3,26,7,col[0]); px(x-12,yy-2,24,5,col[1]); px(x-10,yy-1,20,3,col[0]); px(x-8,yy,16,1,HPAL.gold[3]);
      for(let k=-12;k<=12;k+=3){ px(x+k,yy+4,1,1,HPAL.cream); px(x+k,yy-4,1,1,HPAL.cream); } });
    /* resting props */
    meel(24,154); meel(30,155); meel(454,154);
    px(262,150,6,7,'#9a5a32'); px(263,149,4,1,'#b8703a'); px(263,151,1,4,'#c4844a');     // water jar by the kitchen
  } finally { CTX=old; }
  return c;
}
function bakeNiche(b,r){
  const x0=b.x, x1=b.x+b.w-1, top=b.y-2, spring=b.y+10, bot=150, W=b.w;
  // tile frame
  for(let x=x0;x<=x1;x++){ const u=(x-x0)/(W-1)*2-1, ay=Math.round(spring-(spring-top)*archH(u)); px(x,ay,1,bot-ay,HPAL.lapis[1]); }
  for(let x=x0+2;x<=x1-2;x++){ const u=(x-x0-2)/(W-5)*2-1, ay=Math.round(spring+1-(spring-top-1)*archH(u)); px(x,ay,1,bot-ay,HPAL.gold[2]); }
  for(let x=x0+3;x<=x1-3;x++){ const u=(x-x0-3)/(W-7)*2-1, ay=Math.round(spring+2-(spring-top-2)*archH(u));
    // recess: dark at the top, warmer toward the floor, dithered
    for(let yy=ay;yy<bot;yy++){ const f=(yy-ay)/(bot-ay); px(x,yy,1,1, (BAYER4[(yy&3)*4+(x&3)]/16 < f*0.9) ? '#5f432a':'#3c2818'); } }
  // spandrel ornaments
  px(x0,b.y-2,3,3,HPAL.turq[2]); px(x1-2,b.y-2,3,3,HPAL.turq[2]); px(x0+1,b.y-1,1,1,HPAL.cream); px(x1-1,b.y-1,1,1,HPAL.cream);
  px(x0+3,bot-2,W-6,2,HPAL.wood[1]);
  const cx=Math.round(b.x+b.w/2);
  if(b.id==='dorm'){ for(let i=0;i<3;i++){ const ax=b.x+10+i*33;
      for(let x=0;x<24;x++){ const u=x/23*2-1, ay=Math.round(122-8*archH(u)); px(ax+x,ay,1,146-ay,'#24160c'); }
      px(ax+2,138,20,6,['#7a2424','#1f3f75','#3a5a2c'][i]); px(ax+2,138,20,1,['#b8403a','#3563a8','#5a8a44'][i]); px(ax+3,134,7,4,HPAL.cream); px(ax+3,134,7,1,'#fff'); } }
  if(b.id==='sardamB'){ // the Morshed's raised seat
    px(b.x+6,138,b.w-12,10,HPAL.wood[2]); px(b.x+6,138,b.w-12,1,HPAL.wood[4]); px(b.x+6,147,b.w-12,1,HPAL.wood[0]);
    for(let x=b.x+8;x<b.x+b.w-8;x+=6) px(x,140,2,6,HPAL.wood[1]);
    px(b.x+8,133,b.w-16,5,'#7a2424'); px(b.x+8,133,b.w-16,1,'#b8403a'); for(let x=b.x+9;x<b.x+b.w-9;x+=4) px(x,135,2,1,HPAL.gold[3]); }
  if(b.id==='kitchen'){ // clay oven and a shelf of jars
    px(b.x+6,126,18,20,'#8a4a2a'); px(b.x+6,126,18,2,'#a8603a'); px(b.x+10,132,10,9,'#1a0c06'); px(b.x+7,128,2,17,'#a8603a');
    px(b.x+27,118,20,2,HPAL.wood[2]); for(let i=0;i<4;i++) px(b.x+28+i*5,113,4,5,['#b8703a','#2FA7A0','#c4843a','#7a2424'][i]); }
  if(b.id==='hakim'){ // curtained doorway, shelves of physic
    px(cx-9,114,18,32,'#24160c'); px(cx-10,112,20,3,HPAL.wood[3]);
    for(let i=0;i<3;i++){ px(b.x+5,120+i*9,8,1,HPAL.wood[3]); px(b.x+6,117+i*9,2,3,['#2FA7A0','#c4843a','#9CC3F0'][i]); px(b.x+9,116+i*9,2,4,['#7a2424','#3563a8','#E3B93C'][i]); }
    px(b.x+b.w-12,122,6,1,HPAL.wood[3]); px(b.x+b.w-11,118,1,4,'#5a8a44'); px(b.x+b.w-9,117,1,5,'#6a9a4c'); px(b.x+b.w-7,119,1,3,'#5a8a44'); }
  if(b.id==='forge'){ // hearth with a hood, tools on the wall
    px(b.x+7,128,24,18,'#4a3226'); px(b.x+7,128,24,2,'#6a4a36'); px(b.x+11,133,16,10,'#140806');
    for(let yy=108;yy<128;yy++){ const w=Math.round(8+(yy-108)*0.6); px(b.x+19-w,yy,w*2,1,yy%3?'#5a3e2e':'#4a3226'); }
    px(b.x+38,114,2,12,'#8E6538'); px(b.x+37,112,4,3,'#5a6479'); px(b.x+44,114,2,12,'#8E6538'); px(b.x+43,112,4,2,'#96a1b4'); px(b.x+50,116,8,6,'#5a6479'); px(b.x+51,117,6,1,'#96a1b4'); }
  if(b.id==='gate'){ // iron-studded double doors
    const dx0=b.x+9, dw=b.w-18;
    for(let x=0;x<dw;x++){ const u=x/(dw-1)*2-1, ay=Math.round(112-10*archH(u)); px(dx0+x,ay,1,146-ay,x<dw/2?'#6a4424':'#5e3c20'); }
    px(dx0+Math.floor(dw/2)-1,104,2,42,'#2e1c0e');
    for(let yy=110;yy<146;yy+=7) for(let x=dx0+3;x<dx0+dw-2;x+=6) px(x,yy,1,1,'#b8a080');
    px(dx0+Math.floor(dw/2)-4,126,2,2,HPAL.gold[3]); px(dx0+Math.floor(dw/2)+2,126,2,2,HPAL.gold[3]);
    px(b.x+b.w/2-1,b.y-12,2,12,HPAL.wood[1]); }
}
function bakeGowd(cx,cy,rx,ry){
  const oct=(sx,sy,dy)=>[[cx-sx*0.42,cy-sy+dy],[cx+sx*0.42,cy-sy+dy],[cx+sx,cy-sy*0.42+dy],[cx+sx,cy+sy*0.42+dy],[cx+sx*0.42,cy+sy+dy],[cx-sx*0.42,cy+sy+dy],[cx-sx,cy+sy*0.42+dy],[cx-sx,cy-sy*0.42+dy]];
  pxPoly(oct(rx+2,ry+2,1),'#5a3a20');                 // outer lip shadow
  pxPoly(oct(rx,ry,0),HPAL.wood[3]);                    // wooden rim (top face)
  pxPoly(oct(rx-3,ry-2,0),HPAL.wood[1]);                // inner wall (far side reads dark)
  pxPoly(oct(rx-6,ry-4,3),'#A8834E');                 // the pit floor, packed and swept
  const r=vsrng(3);
  for(let i=0;i<220;i++){ const a=r()*Math.PI*2, d=Math.sqrt(r()); const x=Math.round(cx+Math.cos(a)*d*(rx-12)), y=Math.round(cy+3+Math.sin(a)*d*(ry-7)); px(x,y,1,1,r()<.5?'#96733f':'#BD9760'); }
  for(let k=0;k<8;k++){ const p=oct(rx,ry,0)[k]; px(p[0]-1,p[1]-1,3,2,HPAL.gold[2]); }
}

/* ============================================================
   LIGHTCV — ambient by time of day & season, dithered lamp glows, the dome's light shaft
   ============================================================ */
const LIGHTCV=mkCanvas(LOGW,LOGH), LIGHTCTX=ctxOf(LIGHTCV);
let LSPR=null;   // baked light sprites
function bakeLightSprites(){
  const GREY=Array.from({length:12},(_,i)=>{ const q=Math.round(Math.min(1,i/10)*255); return [q,q,q,255]; });
  LSPR={ lamp:bakeGlow(70,[255,176,96],6,0.85,0.8), fire:bakeGlow(52,[255,120,50],6,0.95,0.75), small:bakeGlow(22,[255,196,120],4,0.9,1),
    occ:bakeCanvas(LOGW,LOGH,(x,y)=>{ const ex=Math.abs(x-240)/240, top=y<90?(1-y/90)*0.35:0, v=1-0.38*Math.pow(ex,2.2)-top-(y>230?(y-230)/40*0.12:0);
      return GREY[Math.floor(clamp(v,0,1)*10+BAYER4[(y&3)*4+(x&3)]/16)]; }),
    shaft:bakeCanvas(150,190,(x,y)=>{ const hw=10+y*0.33, dx=Math.abs(x-75); if(dx>hw) return null;
      const v=Math.pow(1-dx/hw,0.8)*(0.55+0.45*(1-y/190)), q=Math.floor(v*6+BAYER4[(y&3)*4+(x&3)]/16)/6; return q>0?[255,238,200,Math.round(q*255)]:null; }),
    spot:bakeGlow(56,[255,236,196],5,0.9,0.28) };
}
const HALL_AMB=[[0,[62,64,104]],[0.1,[84,78,112]],[0.17,[188,140,124]],[0.26,[220,206,188]],[0.7,[220,204,184]],[0.8,[204,144,116]],[0.88,[104,90,126]],[1,[62,64,104]]];
const HALL_SEAMUL=[[1,1.02,0.98],[1.04,1,0.9],[1.03,0.94,0.84],[0.9,0.96,1.08]];
// the hall's time of day: the day clock turns at dawn, so light the hall as if each day began at sunrise
function hallT(){ return S ? ((S.t/B.DAY_MS)+(B.dawnShift||0.16))%1 : 0.4; }
function hallDaylight(t){ return t<0.1||t>0.9?0:t<0.22?(t-0.1)/0.12:t>0.78?(0.9-t)/0.12:1; }
function hallAmbient(t){
  let c=HALL_AMB[0][1];
  for(let i=0;i<HALL_AMB.length-1;i++) if(t>=HALL_AMB[i][0]&&t<=HALL_AMB[i+1][0]){ const f=(t-HALL_AMB[i][0])/(HALL_AMB[i+1][0]-HALL_AMB[i][0]); c=[0,1,2].map(k=>lerp(HALL_AMB[i][1][k],HALL_AMB[i+1][1][k],f)); break; }
  const m=HALL_SEAMUL[seasonIdx()], rain=isRainy()?[0.86,0.88,0.94]:[1,1,1];
  return c.map((v,k)=>clamp(Math.round(v*m[k]*rain[k]+(RT.lightning||0)*90),0,255));
}
const HALL_LAMPS=[62,182,302,422];
function lightHall(){
  if(!LSPR) bakeLightSprites();
  const t=hallT(), now=performance.now(), dl=hallDaylight(t)*(isRainy()?0.6:1);
  const a=hallAmbient(t), L=LIGHTCTX;
  L.globalCompositeOperation='source-over'; L.globalAlpha=1;
  L.fillStyle=`rgb(${a[0]},${a[1]},${a[2]})`; L.fillRect(0,0,LOGW,LOGH);
  L.globalCompositeOperation='multiply'; L.drawImage(LSPR.occ,0,0);
  L.globalCompositeOperation='lighter';
  const lampA=0.4+0.55*(1-dl);
  HALL_LAMPS.forEach((lx,i)=>{ const fl=0.9+0.1*(Math.sin(now*0.013+i*2.1)*0.6+Math.sin(now*0.031+i)*0.4); L.globalAlpha=lampA*fl; L.drawImage(LSPR.lamp,lx-70,100-56); });
  if(S.staff.kaveh.hired){ const fl=0.85+0.15*Math.sin(now*0.02)*Math.sin(now*0.007); L.globalAlpha=fl; L.drawImage(LSPR.fire,349-52,137-39); }
  L.globalAlpha=0.75; L.drawImage(LSPR.fire,227-52,138-39);
  if(dl>0){ L.globalAlpha=dl*0.85; L.drawImage(LSPR.shaft,240-75,26); }
  else { L.globalAlpha=0.28; L.drawImage(LSPR.shaft,240-75,26); }       // moonlight
  L.globalAlpha=1; L.globalCompositeOperation='source-over';
  const W=CTX;
  W.globalCompositeOperation='multiply'; W.drawImage(LIGHTCV,0,0);
  W.globalCompositeOperation='screen';
  if(dl>0){ W.globalAlpha=0.22*dl; W.drawImage(LSPR.shaft,240-75,26); W.globalAlpha=0.28*dl; W.drawImage(LSPR.spot,240-56,176); }
  W.globalAlpha=0.35; HALL_LAMPS.forEach(lx=>W.drawImage(LSPR.small,lx-22,100-22));
  W.globalAlpha=1; W.globalCompositeOperation='source-over';
}

/* ============================================================
   HALL DRAWING (per frame)
   ============================================================ */
const HALL_MOTES=Array.from({length:30},(_,i)=>({x:rnd(),y:rnd(),s:0.4+rnd()*0.8,p:rnd()*6.28}));
function drawLudus(){
  if(!HALLBG) HALLBG=bakeHall();
  const t=hallT(), now=performance.now();
  CTX.drawImage(HALLBG,0,0);
  drawSkylight(t,now);
  drawBlessingsWall();
  drawBuildings();
  // hanging brass lamps
  for(const lx of HALL_LAMPS){ px(lx,86,1,8,'#3A2415'); const fl=(Math.floor(now/140)+lx)%3;
    px(lx-3,94,7,2,HPAL.gold[1]); px(lx-4,96,9,4,HPAL.gold[2]); px(lx-4,96,9,1,HPAL.gold[3]); px(lx-2,100,5,2,HPAL.gold[1]);
    px(lx-1,91-(fl===1?1:0),3,3,fl===2?'#FFE9A0':'#F6C24A'); px(lx,90-(fl?1:0),1,1,'#fff6d0'); }
  drawSeasonDecor(t,now);
  if(S.nextGamesDay){ // a placard hung from the dome
    px(454,34,1,24,'#3A2415'); px(442,58,26,22,HPAL.wood[1]); px(443,59,24,20,'#A4502E'); px(443,59,24,1,HPAL.gold[3]); px(443,78,24,1,'#6e2a18');
    txt('GAMES',455,68,{size:8,align:'center',col:'#FFF1A8'}); txt('DAY '+S.nextGamesDay,455,77,{size:8,align:'center'}); }
  // post highlights while dragging
  for(let i=0;i<POSTS.length;i++){ const p=POSTS[i];
    if(RT.drag && dist({x:RT.mx,y:RT.my},p)<40){ const on=Math.floor(now/180)%2; pxEllipse(p.x,p.y+1,16,6,on?HPAL.gold[4]:HPAL.gold[3],false); } }
}
function drawSkylight(t,now){
  const s=ROOZAN, rain=isRainy(), winter=seasonIdx()===3;
  let sky=rain? mixCol(skyColor(),'#6E7687',0.55) : skyColor();
  if(RT.lightning>0.2) sky='#e8ecff';
  pxEllipse(s.x,s.y,s.r,s.r-1,sky);
  if(hallDaylight(t)<0.3 && !rain){ for(let i=0;i<7;i++){ const a=i*2.4, d=(i*5)%12; if((Math.floor(now/600)+i)%5) px(s.x+Math.round(Math.cos(a)*d),s.y+Math.round(Math.sin(a)*d*0.8),1,1,'#e8ecff'); } }
  if(rain && !winter){ CTX.fillStyle='rgba(200,215,240,.55)'; for(let i=0;i<9;i++){ const x=s.x-10+((i*7+Math.floor(now/40))%21), y=s.y-10+((i*13+Math.floor(now/25))%18); CTX.fillRect(x,y,1,3); } }
  if(winter){ for(let i=0;i<8;i++){ const x=s.x-11+((i*9+Math.floor(now/90))%23), y=s.y-11+((i*7+Math.floor(now/70))%20); px(x,y,1,1,'#f4f6ff'); } }
  // the lattice across the roozan
  px(s.x-s.r,s.y-1,s.r*2+1,2,HPAL.wood[1]); px(s.x-1,s.y-s.r,2,s.r*2,HPAL.wood[1]);
  pxEllipse(s.x,s.y,s.r,s.r-1,HPAL.wood[2],false);
  if(winter){ px(s.x-12,s.y+9,8,2,'#f4f6ff'); px(s.x+5,s.y+10,7,2,'#e8ecf8'); }
}
function drawBlessingsWall(){
  const hung=(S.blessings||[]).slice(0,3); const xs=[150,240,330], now=performance.now();
  for(let i=0;i<hung.length;i++){
    const x=xs[i], col=BLESSCOL[hung[i]]||'#E3B93C', R=colRamp(col), sway=Math.round(Math.sin(now*0.0016+i*1.7)*1);
    px(x-9,44,18,2,HPAL.wood[1]); px(x-10,43,2,4,HPAL.gold[3]); px(x+8,43,2,4,HPAL.gold[3]);     // rod & finials
    px(x-7+sway,46,14,20,R[2]); px(x-7+sway,46,1,20,R[3]); px(x+6+sway,46,1,20,R[1]);
    px(x-7+sway,46,14,2,HPAL.gold[2]); px(x-7+sway,62,14,2,HPAL.gold[2]);
    for(let k=0;k<4;k++) px(x-6+sway+k*4,66,2,2+(k%2),HPAL.gold[3]);                            // tassels
    drawStar8(x+sway,55,4,HPAL.cream,R[4],HPAL.gold[3]);
  }
}
function drawBuildings(){
  const now=performance.now(), T=S.t;
  for(const b of BUILDINGS){
    const cx=Math.round(b.x+b.w/2);
    if(b.id==='kitchen'){ const fl=(Math.floor(now/110))%3; px(b.x+11,136-fl,8,5+fl,'#E3742C'); px(b.x+13,138-fl,4,3,'#F6C24A');
      px(b.x+27,132,14,9,'#8a4a2a'); px(b.x+26,131,16,2,'#b8703a'); px(b.x+28,133,12,1,'#c98a52');   // the copper degh
      for(let i=0;i<3;i++){ const k=(Math.floor(now/260)+i*3)%9; px(b.x+30+i*4+(k>5?1:0),128-k*2,2,2,`rgba(240,236,226,${0.5-k*0.05})`); } }
    if(b.id==='forge'){ const hot=S.staff.kaveh.hired, fl=(Math.floor(now/120))%3;
      if(hot){ px(b.x+12,137-fl,14,6+fl,'#E3742C'); px(b.x+15,139-fl,8,4,'#F6C24A'); px(b.x+18,140,2,2,'#fff1c0'); }
      else { px(b.x+12,140,14,3,'#5a2a14'); if(fl===0) px(b.x+16,141,2,1,'#a8401c'); } }
    if(b.id==='hakim'){ const sw=Math.round(Math.sin(now*0.0012)*1);
      px(cx-9,114,9+sw,32,'#2f7f78'); px(cx+sw,114,9-sw,32,'#277069'); px(cx-9,114,18,2,'#1f5f5a'); px(cx-2+sw,122,4,1,'#9ff3ea'); px(cx-1+sw,121,2,3,'#9ff3ea'); }
    if(b.id==='gate'){ const fw=Math.floor(now/260)%3; const R=colRamp(S.flags&&S.flags.humbleName?'#8E6538':'#A93A3A');
      px(cx+1,b.y-11,12+(fw===1?1:0),7,R[2]); px(cx+1,b.y-11,12,1,R[3]); px(cx+13,b.y-9+(fw===2?1:0),2,4,R[2]); px(cx+4,b.y-9,3,2,HPAL.gold[3]); }
    if(b.id==='sardamB'){ // the zang bell on its chain
      const bx=b.x+b.w-14; px(bx+2,100,1,10,'#3A2415'); px(bx,110,5,4,HPAL.gold[2]); px(bx-1,113,7,1,HPAL.gold[3]); px(bx+2,114,1,1,HPAL.gold[1]); }
  }
  // station plaques (crisp labels); the hovered station's arch lights up
  for(const b of BUILDINGS){ const cx=b.x+b.w/2, lab=STNAME[b.id], w=Math.max(20,Math.round(FX.measure(lab,8))+8), hot=RT.hoverB===b.id&&!RT.drag;
    if(hot){ const x0=b.x, x1=b.x+b.w-1, top=b.y-2, spring=b.y+10, col=Math.floor(now/250)%2?HPAL.gold[4]:HPAL.gold[3];
      for(let x=x0;x<=x1;x++){ const u=(x-x0)/(b.w-1)*2-1; px(x,Math.round(spring-(spring-top)*archH(u))-1,1,1,col); }
      px(x0-1,spring,1,150-spring,col); px(x1+1,spring,1,150-spring,col); }
    px(Math.round(cx-w/2),150,w,7,hot?'#5a3a08':HPAL.ink); px(Math.round(cx-w/2)+1,150,w-2,1,HPAL.gold[2]);
    txt(lab,cx,156,{size:8,align:'center',col:hot?'#FFF1A8':'#F6ECC9',outline:false,world:true}); }
}
function drawSeasonDecor(t,now){
  const s=seasonIdx();
  if(s===0){ // Nowruz sabzeh: sprouting wheat on a dish, and painted eggs
    px(396,151,12,2,'#b8703a'); for(let i=0;i<6;i++) px(397+i*2,146+(i%2),1,5-(i%2),i%2?'#6ab04c':'#4e9a48');
    px(386,151,3,3,'#b8283c'); px(390,152,3,2,'#3563c4'); }
  if(s===2){ const r=vsrng(Math.floor(S.day/3)); for(let i=0;i<9;i++) px(390+Math.floor(r()*80),170+Math.floor(r()*40),2,1,r()<.5?'#c4602a':'#a8401c'); }
  if(s===3){ // a brazier of coals by the dormitory
    px(52,164,12,4,'#4a3226'); px(54,168,2,4,'#2e1c0e'); px(60,168,2,4,'#2e1c0e'); const fl=Math.floor(now/200)%2;
    px(53,162,10,2,fl?'#e3742c':'#c0392b'); px(55,161,2,1,'#F6C24A'); }
  // weather inside: drips or snow falling through the roozan onto the gowd
  if(isRainy()){
    const winter=s===3;
    for(let i=0;i<(winter?22:14);i++){
      const ph=((now*(winter?0.00012:0.0009)+i*0.137)%1), sx=240+Math.sin(i*12.9)*14, y=36+ph*150;
      const x=sx+(winter?Math.sin(now*0.002+i)*3+ (y-36)*Math.sin(i)*0.12:(y-36)*Math.sin(i)*0.1);
      if(winter) px(x,y,1,1,'#f4f6ff'); else { CTX.fillStyle='rgba(200,215,240,.6)'; CTX.fillRect(Math.round(x),Math.round(y),1,3); }
    }
    if(winter){ px(232,188,16,2,'#e8ecf8'); px(236,187,8,1,'#f4f6ff'); }
    else { pxEllipse(240,189,9,2,'rgba(120,150,190,.45)'); const k=Math.floor(now/120)%4; pxEllipse(240,189,3+k*2,1+(k>>1),'rgba(200,220,245,.5)',false); }
  }
}
/* ---- ludus floaters (stat-gain feedback), crisp, with a little pop ---- */
function ludusFloat(x,y,txt_,col,kind){ RT.ludusFx.push({x,y,txt:txt_,col:col||FLOATCOL[kind]||'#9FE2A0',t:1300,kind:kind||''}); }
function ludusGain(f,txt_){ const sp=RT.sprites.find(s=>s.fid===f.id); ludusFloat(sp?sp.x:240, sp?sp.y-44:200, txt_,'#9FE2A0','good'); AU.sfx('gain'); if(sp) ludusBurst(sp.x,sp.y-40,'gold'); }
function updateLudusFx(dt){
  for(const fx of RT.ludusFx){ fx.t-=dt; fx.y-=dt*0.013; } RT.ludusFx=RT.ludusFx.filter(fx=>fx.t>0);
  RT.ludusParts=(RT.ludusParts||[]).filter(p=>{ p.t-=dt; p.x+=p.vx*dt; p.y+=p.vy*dt; p.vy+=(p.g||0)*dt; return p.t>0; });
  if(RT.lightning>0) RT.lightning=Math.max(0,RT.lightning-dt*0.004);
}
function drawLudusFx(){
  for(const p of (RT.ludusParts||[])){ CTX.globalAlpha=clamp(p.t/(p.life||400),0,1); px(p.x,p.y,p.s||1,p.s||1,p.col); } CTX.globalAlpha=1;
  for(const fx of RT.ludusFx){ const age=clamp(1300-fx.t,0,1300), a=clamp(fx.t/450,0,1), sc=age<140?0.5+age/140*0.7:(age<260?1.2-(age-140)/120*0.2:1);
    txt(fx.txt,fx.x,fx.y,{size:10,align:'center',col:fx.col,alpha:a,scale:sc,world:true}); }
}
function ludusBurst(x,y,kind){
  RT.ludusParts=RT.ludusParts||[];
  const cols={blood:['#9E1F1F','#C0392B'],spark:['#F6E27A','#FFF1C0','#E3742C'],dust:['#C9A866','#B98F55'],gold:['#FFE27A','#E3B93C','#FFF6C9'],petal:['#e05a7a','#f08aa0','#c02a4a']}[kind]||['#F6ECC9'];
  const n=kind==='dust'?6:8;
  for(let i=0;i<n;i++) RT.ludusParts.push({x,y,vx:(rnd()*2-1)*0.05,vy:-rnd()*0.07-(kind==='dust'?0:0.02),g:kind==='gold'||kind==='spark'?0.00018:0.00005,t:500+rnd()*400,life:700,col:rndp(cols),s:kind==='dust'?2:1});
}
/* ---- subtle danger warnings ---- */
function ludusDanger(){
  const alive=S.roster.filter(f=>!f.dead).length, list=[];
  if(S.darics<0) list.push({t:`In debt — win a free Pit fight or see the Sarraf in the Daftar.`,c:'#C0392B'});
  else if(S.darics<18) list.push({t:'Darics low — a Pit fight (Gate) is free and pays. Use it before debt.',c:'#E3B93C'});
  if(S.food<=0) list.push({t:'No food! Your men starve — buy at the Market (Gate)',c:'#C0392B'});
  else if(S.food<alive) list.push({t:'Food running short — top up at the Market',c:'#E3B93C'});
  if(S.water<=0) list.push({t:'No water! Your men thirst — buy at the Market (Gate)',c:'#C0392B'});
  else if(S.water<alive) list.push({t:'Water running short — top up at the Market',c:'#E3B93C'});
  return list;
}
function drawWarnRibbon(){
  const list=ludusDanger(); if(!list.length) return;
  const msg = list.find(m=>m.c==='#C0392B') || list[0], crit=msg.c==='#C0392B';
  const pulse=0.72+0.2*Math.sin(Date.now()*0.005);
  onHud(()=>{ CTX.globalAlpha=pulse; px(0,257,LOGW,13,crit?'#2a0a0a':'#2a2008'); CTX.globalAlpha=1; px(0,256,LOGW,1,msg.c); });
  txt('! '+msg.t, 6, 267, {size:10,col:crit?'#FF8B7B':'#F6D56A'});
}
/* ============================================================
   PEOPLE IN THE HALL — fighters at their posts, staff at their work
   ============================================================ */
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
function gfxRank(f){ try{ const r=Prog.rankOf(f); return r?clamp(r.idx|0,0,4):0; }catch(e){ return 0; } }
function beatClock(){ const tempo=AU.tempo||82; const tt=AU.ctx?AU.ctx.currentTime*1000:performance.now(); return tt/(60000/tempo); }
/* the Ashpaz's rounds at meal times: kitchen → every post → kitchen, driven by the day clock */
function ashpazRoute(t){
  const wins=[[0.2,0.34],[0.7,0.84]], w=wins.find(w=>t>=w[0]&&t<w[1]); if(!w) return null;
  const pts=[[262,160]]; RT.sprites.slice().sort((a,b)=>a.y-b.y||a.x-b.x).forEach(sp=>{ const f=S.roster.find(x=>x.id===sp.fid); if(f&&f.post>=0) pts.push([POSTS[f.post].x+13,POSTS[f.post].y+2]); }); pts.push([262,160]);
  let len=0; const seg=[]; for(let i=1;i<pts.length;i++){ const d=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]); seg.push(d); len+=d; }
  let d=(t-w[0])/(w[1]-w[0])*len;
  for(let i=0;i<seg.length;i++){ if(d<=seg[i]){ const f=seg[i]?d/seg[i]:0; const a=pts[i], b=pts[i+1]; return {x:lerp(a[0],b[0],f), y:lerp(a[1],b[1],f), dir:b[0]>=a[0]?1:-1}; } d-=seg[i]; }
  return null;
}
function drawSpritesLudus(){
  const now=performance.now(), t=hallT(), list=[];
  // the Morshed on the sardam, drumming the zarb in time with the music
  if(S.staff.morshed.hired){
    const mb=BUILDINGS.find(b=>b.id==='sardamB'), beat=beatClock(), hit=Math.floor(beat*2)%2;
    drawBig(mb.x+30,mb.y+47,{skin:3,tunic:6,hair:1,beard:2,cls:'none',pose:'drum',frame:hit,dir:1,gear:{},rank:4,robe:'#3a5a3a',hat:'turban',hairCol:'#b8b0a4'});
    const dx=mb.x+40, dy=mb.y+38; // the zarb (goblet drum)
    px(dx,dy,8,2,'#E8D9B0'); px(dx,dy+2,8,4,'#8E6538'); px(dx+1,dy+6,6,2,'#6E4A2A'); px(dx+2,dy+8,4,3,'#8E6538'); px(dx,dy+2,1,4,'#ab8150');
    if(hit && (beat*2%1)<0.3){ px(dx-2,dy-3,1,1,'#FFF1A8'); px(dx+9,dy-2,1,1,'#FFF1A8'); }
  }
  if(S.staff.kaveh.hired){ const fb=BUILDINGS.find(b=>b.id==='forge'), kf=Math.floor(now/420)%2;
    const ax=fb.x+53;   // the anvil stands right of the FORGE plaque, Kaveh beyond it
    list.push({y:160,draw:()=>{ px(ax-6,155,12,3,'#3a3f4a'); px(ax-4,153,8,2,'#5a6479'); px(ax-4,153,8,1,'#96a1b4'); px(ax-2,158,4,2,'#2e1c0e');
      drawBig(ax+13,161,{skin:4,tunic:6,hair:0,beard:2,cls:'none',pose:'hammer',frame:kf,dir:-1,gear:{},apron:'#5a3a20'}); }});
    if(kf && !RT.kavehHit){ RT.kavehHit=true; ludusBurst(ax,152,'spark'); } if(!kf) RT.kavehHit=false; }
  if(S.staff.ashpaz.hired){ const kb=BUILDINGS.find(b=>b.id==='kitchen'), rt=ashpazRoute(t);
    const x=rt?rt.x:kb.x+50, y=rt?rt.y:160, dir=rt?rt.dir:-1;
    list.push({y,draw:()=>{ drawBig(x,y,{skin:2,tunic:1,hair:3,beard:0,cls:'none',pose:rt?'carry':'idle',frame:Math.floor(now/260),dir,gear:{},apron:'#E9E0CC',hat:'cap'});
      if(rt){ const hx=Math.round(x+dir*11); px(hx-4,y-24,8,5,'#8a4a2a'); px(hx-5,y-25,10,2,'#b8703a'); const k=Math.floor(now/200)%3; px(hx-1+k-1,y-28-k,2,2,'rgba(240,236,226,.45)'); } }}); }
  if(S.staff.hakim.hired){ const hb=BUILDINGS.find(b=>b.id==='hakim');
    const hurt=RT.sprites.map(sp=>({sp,f:S.roster.find(x=>x.id===sp.fid)})).find(o=>o.f&&(o.f.wound>0));
    const tx=hurt?hurt.sp.x-14:hb.x+48, ty=hurt?hurt.sp.y+1:160;
    const hp=RT.hakimPos||(RT.hakimPos={x:tx,y:ty}); const d=Math.hypot(tx-hp.x,ty-hp.y);
    if(d>1){ const sp=Math.min(d,0.03*16); hp.x+=(tx-hp.x)/d*sp; hp.y+=(ty-hp.y)/d*sp; }
    const at=d<3;
    list.push({y:hp.y,draw:()=>{ drawBig(hp.x,hp.y,{skin:1,tunic:2,hair:1,beard:1,cls:'none',pose:at&&hurt?'tend':(d>1?'walk':'idle'),frame:Math.floor(now/300),dir:hurt?1:(tx<hp.x?-1:1),gear:{},robe:'#2f6f6a',hat:'turban'});
      if(at&&hurt&&Math.floor(now/500)%3===0){ px(hp.x+10,hp.y-22-(Math.floor(now/160)%4),1,3,'#9ff3ea'); px(hp.x+9,hp.y-21-(Math.floor(now/160)%4),3,1,'#9ff3ea'); } }}); }
  // fighters at posts (the dragged one is drawn last)
  for(const sp of RT.sprites){
    const f=S.roster.find(x=>x.id===sp.fid); if(!f) continue;
    const dragging=RT.drag&&RT.drag.fid===f.id;
    list.push({y:dragging?1e4:sp.y, draw:()=>{
      if(dragging){ CTX.globalAlpha=0.35; pxEllipse(sp.x,POSTS[f.post]?POSTS[f.post].y+1:sp.y,11,3,'#1a0c06'); CTX.globalAlpha=1; }
      else { CTX.globalAlpha=0.28; pxEllipse(sp.x+1,sp.y,9,2,'#1a0c06'); CTX.globalAlpha=1; }
      const pose=spritePose(f,sp.frame);
      drawBig(sp.x,sp.y-(dragging?6:0),{skin:f.skin,tunic:f.tunic,hair:f.hair,beard:f.beard,cls:f.cls,gear:f.gear,
        pose, frame:sp.frame, dir: sp.x<240?1:-1, bandage:f.wound>0, rank:gfxRank(f)});
      drawTrainProps(sp.x,sp.y,f,sp.frame);
      if(RT.hoverFid===f.id&&!dragging){ const x0=Math.round(sp.x)-12, y0=Math.round(sp.y)-42, c=HPAL.gold[4];
        px(x0,y0,4,1,c); px(x0,y0,1,4,c); px(x0+21,y0,4,1,c); px(x0+24,y0,1,4,c); px(x0,y0+44,4,1,c); px(x0,y0+41,1,4,c); px(x0+21,y0+44,4,1,c); px(x0+24,y0+41,1,4,c); }
      if(f.wcond<50) txt('!',sp.x+11,sp.y-31,{size:12,col:'#FF6B5B',world:true});
    }});
  }
  list.sort((a,b)=>a.y-b.y).forEach(d=>d.draw());
}
/* dust motes drifting in the light shaft (drawn after lighting so they glow) */
function drawMotes(){
  const t=hallT(), dl=hallDaylight(t), now=performance.now(); if(dl<=0.05) return;
  for(const m of HALL_MOTES){ const y=36+((m.y*150+now*0.004*m.s)%150), hw=8+(y-26)*0.3, x=240+Math.sin(m.p+now*0.0006*m.s)*hw*0.9*(m.x*2-1);
    CTX.globalAlpha=dl*(0.35+0.5*Math.abs(Math.sin(m.p+now*0.002))); px(x,y,1,1,'#FFF4D6'); }
  CTX.globalAlpha=1;
}
function drawRain(){ /* rain is seen through the roozan and dripping down the shaft — see drawSeasonDecor() */ }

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
  if(RT.mode!=='ludus'){ $('hoverlabel').style.display='none'; RT.hoverB=null; return; }
  if(RT.press && !RT.drag && dist(p,RT.press)>8){ RT.drag={fid:RT.press.fid}; }
  let label='', fid=null, bid=null;
  const f=fighterAt(p);
  if(f){ label=`${f.name} — ${f.wound>0?'wounded ('+f.wound+'d)':({zur:'training strength',tab:'training endurance',charkh:'training speed',fan:'sparring',rest:'resting',idle:'idle'})[f.training]}`; fid=f.id; }
  else for(const b of BUILDINGS){ if(p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h){ label=b.label; bid=b.id; } }
  RT.hoverFid=fid; RT.hoverB=bid;
  const hl=$('hoverlabel');
  if(label&&!RT.drag){ hl.textContent=label; hl.style.display='block';
    const st=$('stage'), r=(st||cv).getBoundingClientRect();
    hl.style.left=clamp(e.clientX-r.left+14,0,Math.max(0,r.width-170))+'px'; hl.style.top=(e.clientY-r.top+12)+'px';
    cv.style.cursor='pointer';
  } else { hl.style.display='none'; cv.style.cursor=RT.drag?'grabbing':'default'; }
});
cv.addEventListener('mouseleave',()=>{ RT.hoverB=null; RT.hoverFid=null; $('hoverlabel').style.display='none'; });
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
        AU.sfx('thud'); ludusBurst(POSTS[best].x,POSTS[best].y,'dust');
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
