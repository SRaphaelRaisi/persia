'use strict';
/* ============================================================
   PIXEL MEN — big sprites, every gear piece visible
   ============================================================ */
const cv=$('cv'); let CTX=cv.getContext('2d');
CTX.imageSmoothingEnabled=false;
function setCtx(c){ CTX=c; }
function px(x,y,w,h,col){ CTX.fillStyle=col; CTX.fillRect(Math.round(x),Math.round(y),w,h); }
const WBLADE=['#86909a','#9aa3ad','#C2873C','#cdd6e0','#E8C84A'];   // weapon tier colors

/* drawBig: x,y = feet center. Pose-driven, gear layered. */
function drawBig(x,y,o){
  x=Math.round(x); y=Math.round(y);
  const dir=o.dir||1, f=(o.frame||0)%2;
  const skin=SKINS[o.skin||2], tunic=o.houseCol||TUNICS[o.tunic||0], hair=HAIRS[o.hair||0];
  const g=o.gear||{};
  const W=(ox,oy,w,h,c)=>{ px(x+(dir>0?ox:-(ox+w)), y+oy, w, h, c); };
  if(o.pose==='dead'){
    px(x-9,y-6,18,5,tunic);
    if(g.chest) px(x-7,y-6,12,3,TIERC[g.chest]);
    W(9,-7,7,7,skin); if(g.helmet)W(9,-9,7,3,TIERC[g.helmet]);
    px(x-7,y-2,4,2,skin); px(x+4,y-2,4,2,skin);
    px(x-12,y-1,24,3,'#7E141488');
    return;
  }
  if(o.pose==='rest'){
    // seated: folded legs, lowered body
    W(-7,-5,14,5,'#5A4632');                                 // folded legs
    W(-7,-15,14,10,tunic);                                   // body
    if(g.chest){ W(-6,-15,12,7,TIERC[g.chest]); W(-6,-12,12,1,TIERD[g.chest]); }
    W(-9,-14,3,7,skin); W(6,-14,3,7,skin);
    head(-25+9);
    return;
  }
  const kneel=o.pose==='kneel';
  const yo = kneel?5:0;                                       // body drop when kneeling
  // legs
  const ls=o.pose==='walk'||o.pose==='flee' ? (f? 2:-2) : 0;
  if(kneel){ W(-6,-4,5,4,skin); W(2,-4,5,4,skin); }
  else { W(-5+ls,-10,3,10,skin); W(2-ls,-10,3,10,skin); }
  // shin guards
  if(!kneel){
    if(g.shinL){ W(-6+ls,-9,4,6,TIERC[g.shinL]); W(-6+ls,-9,4,1,TIERD[g.shinL]); }
    if(g.shinR){ W(1-ls,-9,4,6,TIERC[g.shinR]); W(1-ls,-9,4,1,TIERD[g.shinR]); }
  }
  // skirt + torso
  W(-7,-17+yo,14,8,tunic);
  W(-7,-24+yo,14,8,tunic);
  W(-7,-13+yo,14,2,'#E3B93C');                                // belt
  // chest armor
  if(g.chest){
    W(-6,-23+yo,12,9,TIERC[g.chest]);
    W(-6,-21+yo,12,1,TIERD[g.chest]); W(-6,-18+yo,12,1,TIERD[g.chest]);
    if(g.chest>=3) W(-2,-21+yo,4,4,g.chest===4?'#fff6c9':'#E8C84A');
  }
  // arms by pose
  const armY=-23+yo;
  if(o.pose==='attack'){
    W(5,armY+2,9,3,skin);                                     // thrust arm
    W(-8,armY+1,3,7,skin);
  } else if(o.pose==='windup'){
    W(4,armY-4,3,6,skin); W(-8,armY+1,3,7,skin);
  } else if(o.pose==='block'){
    W(2,armY+1,6,3,skin); W(-8,armY,3,6,skin);
  } else if(o.pose==='trainZur'){
    W(-8,armY-6+(f?2:0),3,8,skin); W(5,armY-6+(f?0:2),3,8,skin);
  } else if(o.pose==='trainTab'){
    W(-7,armY-5,3,7,skin); W(4,armY-5,3,7,skin);
  } else if(o.pose==='trainCharkh'){
    W(-13,armY+2,6,3,skin); W(7,armY+2,6,3,skin);
  } else if(kneel){
    W(4,armY-6,3,10,skin);                                    // the raised finger of aman
    W(-7,armY+4,3,5,skin);
  } else if(o.pose==='flee'){
    W(-9,armY-2,3,6,skin); W(6,armY-2,3,6,skin);
  } else {
    W(-8,armY+1,3,8,skin); W(5,armY+1,3,8,skin);
  }
  // shoulder pads
  if(g.shoulderL){ W(-11,-26+yo,6,5,TIERC[g.shoulderL]); W(-11,-22+yo,6,1,TIERD[g.shoulderL]); }
  if(g.shoulderR){ W(5,-26+yo,6,5,TIERC[g.shoulderR]); W(5,-22+yo,6,1,TIERD[g.shoulderR]); }
  head(yo);
  function head(yoff){
    const hy=-34+yoff;
    W(-5,hy,10,10,skin);
    px(x+(dir>0?-3:1),y+hy+4,2,2,'#1E1410'); px(x+(dir>0?1:-3),y+hy+4,2,2,'#1E1410');
    // beard (all pahlevans are bearded men of Ray)
    if((o.beard||0)>0){ W(-5,hy+7,10,3,hair); if(o.beard>1) W(-4,hy+10,8,2,hair); }
    else W(-3,hy+7,6,1,hair);
    W(-5,hy,10,3,hair);                                       // hair
    const ht=g.helmet||0;
    if(ht===1){ W(-5,hy-1,10,4,TIERC[1]); W(-5,hy+2,1,5,TIERC[1]); W(4,hy+2,1,5,TIERC[1]); }
    if(ht===2){ W(-5,hy-2,10,5,TIERC[2]); W(-6,hy+1,2,6,TIERC[2]); W(4,hy+1,2,6,TIERC[2]); W(-5,hy-2,10,1,TIERD[2]); }
    if(ht===3){ W(-5,hy-3,10,6,TIERC[3]); W(-6,hy+1,2,7,TIERC[3]); W(4,hy+1,2,7,TIERC[3]); W(-1,hy+3,2,5,TIERC[3]); W(-5,hy-3,10,1,'#d8dee6'); }
    if(ht===4){ W(-5,hy-3,10,6,TIERC[4]); W(-6,hy+1,2,7,TIERC[4]); W(4,hy+1,2,7,TIERC[4]); W(-1,hy+3,2,5,TIERC[4]);
      W(-2,hy-9,4,7,'#A93A3A'); W(-1,hy-11,2,3,'#C0563C'); }
  }
  // ---- weapons & shield by class ----
  const cls=o.cls||'pahlevan', wt=g.weapon||0, bl=WBLADE[wt];
  const broke = o.noWeapon;                                   // disarmed
  if(!broke){
    if(cls==='pahlevan'){
      if(o.pose==='attack'){ W(13,armY,11,2,bl); W(22,armY-1,2,2,bl); W(12,armY+2,2,2,'#E3B93C'); }
      else if(o.pose==='windup'){ W(4,armY-15,2,11,bl); W(5,armY-16,2,2,bl); W(4,armY-5,3,2,'#E3B93C'); }
      else { W(7,armY-9,2,12,bl); W(8,armY-10,2,2,bl); W(6,armY+2,4,2,'#E3B93C'); }
    }
    if(cls==='dotigh'){
      if(o.pose==='attack'){ W(13,armY,9,2,bl); W(-8,armY-8,2,9,bl); }
      else if(o.pose==='block'){ W(6,armY-4,2,9,bl); W(-8,armY-4,2,9,bl); }
      else { W(7,armY-7,2,10,bl); W(-9,armY-7,2,10,bl); }
      W(6,armY+2,3,2,'#E3B93C'); W(-8,armY+2,3,2,'#E3B93C');
    }
    if(cls==='kamandgir'){
      if(o.pose==='attack'){ W(11,armY+1,14,2,'#7A5230'); W(24,armY,3,3,bl); }
      else { W(7,armY-13,2,20,'#7A5230'); W(6,armY-16,4,4,bl); }
      // coiled kamand at the hip
      W(-9,-16+yo,5,5,'#E3B93C'); W(-8,-15+yo,3,3,tunic);
    }
  }
  if(cls==='pahlevan' && !o.hideShield){
    const st=g.shield||0, sc=st?TIERC[st]:'#7A5230', sd=st?TIERD[st]:'#5e3f22';
    const sx = o.pose==='block'? 1 : -13, sy = o.pose==='block'? -29+yo : -26+yo;
    const sh = 10+st*1;
    W(sx,sy,7,sh,sc); W(sx,sy,7,1,sd); W(sx,sy+sh-1,7,1,sd);
    W(sx+2,sy+Math.floor(sh/2)-1,3,3,st===4?'#fff6c9':sd);
  }
  // wound bandage
  if(o.bandage){ W(-5,-33+yo,10,2,'#EDE3CB'); }
}
/* training props drawn near the post */
function drawTrainProps(x,y,f,frame){
  if(f.training==='zur'){ // meel clubs in hands
    const a=frame%2;
    px(x-(10),y-34-(a?6:2),4,9,'#7A5230'); px(x+7,y-34-(a?2:6),4,9,'#7A5230');
  }
  if(f.training==='tab'){ // kabbadeh iron bow overhead
    CTX.strokeStyle='#86909a'; CTX.lineWidth=2;
    CTX.beginPath(); CTX.arc(x,y-36,9,Math.PI,0); CTX.stroke();
    px(x-9,y-36,2,3,'#6e7682'); px(x+7,y-36,2,3,'#6e7682');
  }
  if(f.training==='charkh'){ // dust ring
    CTX.strokeStyle='#B9885088'; CTX.beginPath(); CTX.ellipse(x,y+1,12,4,0,0,7); CTX.stroke();
  }
  if(f.training==='rest'){ const sm=(S.t/400|0)%3; px(x+10,y-26-sm,3,3,'rgba(240,240,230,.4)'); }
}
