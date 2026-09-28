'use strict';
/* ============================================================
   RENDERER — two layers.
   Every scene draws into a 480x270 logical WORLDCV buffer through CTX (px(), drawBig(), ...).
   presentFrame() then composes it onto the visible #cv, whose backing store is CSS size x
   devicePixelRatio, with a nearest-neighbour upscale (integer when possible; a "sharp
   bilinear" prescale otherwise, so pixels stay even instead of blurring or wobbling).
   Text and small UI widgets are queued (FX.text / FX.ui) and drawn afterwards at full
   display resolution, positioned in logical coordinates — so they are always sharp.
   ============================================================ */
const LOGW=480, LOGH=270;
const cv=$('cv');
const DCTX=cv.getContext('2d',{alpha:false});
function mkCanvas(w,h){ const c=document.createElement('canvas'); c.width=Math.max(1,w|0); c.height=Math.max(1,h|0); return c; }
function ctxOf(c){ const g=c.getContext('2d'); if(g) g.imageSmoothingEnabled=false; return g; }
const WORLDCV=mkCanvas(LOGW,LOGH), WORLDCTX=ctxOf(WORLDCV);      // the low-res world buffer (scenes draw here)
const HUDCV=mkCanvas(LOGW,LOGH), HUDCTX=ctxOf(HUDCV);         // screen-space pixel HUD: never moved by the camera
const PRECV=mkCanvas(8,8), PRECTX=ctxOf(PRECV);             // scratch for sharp-bilinear prescales
let CTX=WORLDCTX;
function setCtx(c){ CTX=c; }
function onHud(fn){ const o=CTX; CTX=HUDCTX; try{ fn(); } finally { CTX=o; } }   // draw fn() on the HUD layer
function px(x,y,w,h,col){ CTX.fillStyle=col; CTX.fillRect(Math.round(x),Math.round(y),w,h); }
const WBLADE=['#86909a','#9aa3ad','#C2873C','#cdd6e0','#E8C84A'];   // weapon tier colors (kept for other modules)

/* ---- display fitting: backing store = CSS size x DPR; integer scale when it wastes < 14% ---- */
const GVIEW={ dpr:1, K:2, int:true, bw:960, bh:540, cssW:960, cssH:540, key:'', lastCheck:-1e9 };
function fitDisplay(force){
  const now=performance.now();
  if(!force && now-GVIEW.lastCheck<300) return;
  GVIEW.lastCheck=now;
  const dpr=window.devicePixelRatio||1, iw=window.innerWidth||1024, ih=window.innerHeight||768;
  // room for the top & bottom bars: measured while they are shown, remembered while they are hidden (title)
  const tb=$('topbar'), bb=$('bottombar');
  if(tb && bb && !tb.hidden && !bb.hidden){ const g=$('game'), st=$('stage');   // everything in #game except the stage: top bar, omen strip, bottom bar, margins
    const h=(g&&st)? g.offsetHeight-st.offsetHeight+10 : (tb.offsetHeight||0)+(bb.offsetHeight||0)+22; if(h>60) GVIEW.bars=Math.ceil(h/4)*4; }
  const bars=GVIEW.bars||150;
  const key=iw+'x'+ih+'@'+dpr+'/'+bars;
  if(!force && key===GVIEW.key) return;
  GVIEW.key=key;
  const availW=Math.max(160, iw-22), availH=Math.max(90, ih-22-bars);
  const dev=Math.min(availW, availH*LOGW/LOGH)*dpr;
  let K=Math.floor(dev/LOGW), int=true;
  if(K<1 || K*LOGW<dev*0.86){ K=dev/LOGW; int=false; }
  const bw=int?K*LOGW:Math.round(dev), bh=int?K*LOGH:Math.round(dev*LOGH/LOGW);
  Object.assign(GVIEW,{dpr, K:bw/LOGW, int, bw, bh, cssW:bw/dpr, cssH:bh/dpr});
  if(cv.width!==bw) cv.width=bw;
  if(cv.height!==bh) cv.height=bh;
  cv.style.width=GVIEW.cssW+'px'; cv.style.height=GVIEW.cssH+'px';
  // #game (and so the bars) stays at least 1100px wide, so bar wrapping never feeds back into the canvas size
  const game=$('game'); if(game) game.style.width=Math.round(Math.max(GVIEW.cssW+6, Math.min(availW+6,1100)))+'px';
  DCTX.imageSmoothingEnabled=false;
}
window.addEventListener('resize',()=>fitDisplay(true));

/* blit a logical-space region of src onto the display. d* = logical display rect, s* = source rect.
   ox/oy = extra device-pixel offset (screen shake). */
function blitView(src,sx,sy,sw,sh,dx,dy,dw,dh,ox,oy){
  const D=DCTX, K=GVIEW.K, S=dw/sw*K;
  D.setTransform(1,0,0,1,0,0);
  const X=Math.round(dx*K), Y=Math.round(dy*K), Wd=Math.round((dx+dw)*K)-X, Hd=Math.round((dy+dh)*K)-Y;
  D.save(); D.beginPath(); D.rect(X,Y,Wd,Hd); D.clip();
  const Si=Math.round(S);
  if(Math.abs(S-Si)<1e-6){
    D.imageSmoothingEnabled=false;
    D.setTransform(Si,0,0,Si, Math.round(X-sx*Si+(ox||0)), Math.round(Y-sy*Si+(oy||0)));
    D.drawImage(src,0,0);
  } else {   // sharp bilinear: integer NN prescale, then one smooth downscale
    const Kp=Math.ceil(S), ix=Math.max(0,Math.floor(sx)-1), iy=Math.max(0,Math.floor(sy)-1);
    const iw=Math.min(src.width-ix, Math.ceil(sw)+3), ih=Math.min(src.height-iy, Math.ceil(sh)+3);
    if(PRECV.width<iw*Kp) PRECV.width=iw*Kp;
    if(PRECV.height<ih*Kp) PRECV.height=ih*Kp;
    PRECTX.setTransform(1,0,0,1,0,0); PRECTX.clearRect(0,0,iw*Kp,ih*Kp); PRECTX.imageSmoothingEnabled=false;
    PRECTX.drawImage(src,ix,iy,iw,ih,0,0,iw*Kp,ih*Kp);
    D.imageSmoothingEnabled=true;
    const f=S/Kp;
    D.setTransform(f,0,0,f, X-(sx-ix)*S+(ox||0), Y-(sy-iy)*S+(oy||0));
    D.drawImage(PRECV,0,0,iw*Kp,ih*Kp,0,0,iw*Kp,ih*Kp);
  }
  D.restore();
}

/* ---- FX state: shake (trauma), flash, letterbox; queued crisp text / widgets ---- */
const GFXPREFS={ reduce:false, shake:true };
try{ GFXPREFS.reduce=!!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }catch(e){}
try{ GFXPREFS.shake=Store.get('persia_shake')!=='0'; }catch(e){}      // read once; ACTIONS.shaketog keeps it current
function shakeOn(){ return !GFXPREFS.reduce && GFXPREFS.shake; }
RT.trauma=0; RT.shk={x:0,y:0}; RT.shakeClock=0; RT.flash=null; RT.letterbox=0; RT.letterWant=0; RT.camView=null;
const FXQ=[];
const GFXFONTS={ vt:'VT323, monospace', ps:'"Press Start 2P", monospace' };
function fxFontPx(size,K,font){
  let p=Math.max(6,Math.round(size*K));
  if(font==='ps'){ const r=Math.round(p/8)*8; if(r>=8) p=r; }                         // PS2P sits on an 8px grid
  else { const r=Math.round(p/10)*10; if(r>=20 && Math.abs(p-r)<=2) p=r; }              // VT323 is crispest at 20/30/40
  return p;
}
function shakeNoise(t,k){ return (Math.sin(t+k*17)+0.5*Math.sin(t*2.3+k*31)+0.25*Math.sin(t*4.1+k*47))/1.75; }
/* map a logical point to device px (world points follow the arena camera; HUD points don't) */
function mapPoint(x,y,world){
  const K=GVIEW.K, cam=RT.camView, s=RT.shk;
  if(world && cam){
    if(y<cam.split) return [x*K+s.x*.5, (y-cam.bandSrc)*K+s.y*.5, [0,0,LOGW*K,cam.band*K]];
    return [(x-cam.x)*cam.z*K+s.x, (cam.band+(y-cam.y)*cam.z)*K+s.y, [0,Math.round(cam.band*K),LOGW*K,LOGH*K]];
  }
  if(world) return [x*K+s.x, y*K+s.y, null];
  return [x*K, y*K, null];
}
/* text sprites are cached (one drawImage per label per frame) */
const TEXTCACHE=new Map();
function textSprite(s,fp,font,col,ol,ow){
  const key=fp+'|'+font+'|'+col+'|'+ol+'|'+ow+'|'+s;
  let c=TEXTCACHE.get(key);
  if(c){ TEXTCACHE.delete(key); TEXTCACHE.set(key,c); return c; }
  const m=DCTX; m.font=fp+'px '+GFXFONTS[font];
  const w=Math.ceil((m.measureText(s).width||s.length*fp*.5))+ow*2+2, h=Math.ceil(fp*1.3)+ow*2+2;
  c=mkCanvas(w,h); const g=c.getContext('2d');
  c.base=Math.ceil(fp*(font==='ps'?1.0:0.92))+ow+1; c.tw=w;
  g.font=fp+'px '+GFXFONTS[font]; g.textBaseline='alphabetic'; g.textAlign='left';
  if(ol){ g.fillStyle=ol; for(let dx=-ow;dx<=ow;dx+=ow) for(let dy=-ow;dy<=ow;dy+=ow) if(dx||dy) g.fillText(s,ow+1+dx,c.base+dy); }
  g.fillStyle=col; g.fillText(s,ow+1,c.base);
  TEXTCACHE.set(key,c);
  if(TEXTCACHE.size>420){ const k=TEXTCACHE.keys().next().value; TEXTCACHE.delete(k); }
  return c;
}
/* labels rendered before VT323 / Press Start 2P arrive would keep the fallback face: re-render once fonts load */
try{ if(document.fonts){ const clear=()=>TEXTCACHE.clear();
  document.fonts.ready.then(clear); if(document.fonts.addEventListener) document.fonts.addEventListener('loadingdone',clear);
  if(document.fonts.load){ document.fonts.load('20px VT323').then(clear,()=>{}); document.fonts.load('16px "Press Start 2P"').then(clear,()=>{}); } } }catch(e){}
function drawTextOp(D,s,X,Y,o,K){
  X+=(o.dx||0)*K; Y+=(o.dy||0)*K;                    // dx/dy: offsets in display units (not zoomed by the camera)
  // a "pop" scale is applied to the font size itself, so even animated text is rasterised crisply;
  // it is quantised to eighths so a smoothly animated scale can't mint a new cached sprite every frame
  const sc=Math.round(clamp(o.scale||1,0.25,3)*8)/8, font=o.font==='ps'?'ps':'vt', fp=sc===1?fxFontPx((o.size||10),K,font):Math.max(6,Math.round((o.size||10)*K*sc));
  const ol=o.outline===false?'':(o.outline||'#1E1410'), ow=ol?Math.max(1,Math.round(K*(o.ow||0.5))):0;
  const c=textSprite(s,fp,font,o.col||'#F6ECC9',ol,ow);
  let lx=X-(ow+1);
  if(o.align==='center') lx=X-c.tw/2; else if(o.align==='right') lx=X-(c.tw-ow-1);
  let ty=Y-c.base;
  if(o.base==='middle') ty=Y-c.height/2; else if(o.base==='top') ty=Y-(ow+1);
  D.setTransform(1,0,0,1,0,0);
  const a=o.alpha==null?1:clamp(o.alpha,0,1);
  D.imageSmoothingEnabled=false;
  if(o.shadow){ const d=Math.max(1,Math.round(K*(o.sd||1))); const c2=textSprite(s,fp,font,o.shadow===true?'#0a0608':o.shadow,'',0);
    D.globalAlpha=a*0.6; D.drawImage(c2,Math.round(lx+ow+d),Math.round(ty+ow+d)); }
  D.globalAlpha=a; D.drawImage(c,Math.round(lx),Math.round(ty));
  D.globalAlpha=1;
}
function flushFX(){
  const D=DCTX, K=GVIEW.K;
  for(const op of FXQ){
    const o=op.o, m=mapPoint(op.x,op.y,o.world);
    if(m[2]){ D.save(); D.setTransform(1,0,0,1,0,0); D.beginPath(); D.rect(m[2][0],m[2][1],m[2][2],m[2][3]); D.clip(); }
    try{
      if(op.k==='t') drawTextOp(D,op.s,m[0],m[1],o,K);
      else { D.setTransform(1,0,0,1,0,0); op.fn(D,Math.round(m[0]),Math.round(m[1]),K); }
    }catch(e){ console.error('FX draw:', e && e.stack || e); }
    if(m[2]) D.restore();
    D.globalAlpha=1;
  }
  FXQ.length=0;
}
Object.assign(FX,{
  /* crisp text at display resolution. o: {size (logical px), col, align, outline (col|false), world, font:'vt'|'ps', alpha, scale, shadow, base} */
  text(str,x,y,o){ if(str==null||str==='') return; FXQ.push({k:'t', s:String(str), x, y, o:o||{}}); },
  /* a custom widget drawn at display resolution: fn(D, X, Y, K) with X,Y the device-px anchor */
  ui(fn,x,y,world){ FXQ.push({k:'u', fn, x, y, o:{world:!!world}}); },
  measure(str,size,font){ const K=GVIEW.K, fp=fxFontPx(size||10,K,font||'vt'); DCTX.font=fp+'px '+GFXFONTS[font==='ps'?'ps':'vt']; return (DCTX.measureText(String(str)).width||String(str).length*fp*.5)/K; },
  shake(tr){ if(shakeOn()) RT.trauma=Math.min(1,(RT.trauma||0)+(+tr||0)); },
  hitstop(ms){ const F=RT.fight; if(F && !GFXPREFS.reduce) F.stop=Math.max(F.stop||0, Math.min(180, +ms||0)); },
  flash(col,ms){ if(!shakeOn()) return; RT.flash={col:col||'#FFF6DC', t:ms||120, ms:ms||120}; },
  float(x,y,text,kind){ if(RT.fight && typeof fFloat==='function') fFloat(x,y,text,null,kind); else if(typeof ludusFloat==='function') ludusFloat(x,y,text,null,kind); },
  burst(x,y,kind){ if(RT.fight && typeof arenaBurst==='function') arenaBurst(x,y,kind); else if(typeof ludusBurst==='function') ludusBurst(x,y,kind); },
});
function txt(str,x,y,o){ FX.text(str,x,y,o); }
ACTIONS.shaketog=(el)=>{ GFXPREFS.shake=!!el.checked; Store.set('persia_shake', el.checked?'1':'0'); if(!el.checked){ RT.trauma=0; RT.flash=null; } };
const FLOATCOL={dmg:'#F6ECC9', hurt:'#FF6B6B', crit:'#FFD23E', heal:'#8FE388', info:'#F6ECC9', gold:'#FFD86A', xp:'#9FD7FF', good:'#9FE2A0', bad:'#FF8B6B'};

/* compose the frame: world (through the arena camera) → HUD layer → flash → crisp queue → letterbox */
function presentFrame(dt){
  fitDisplay(false);
  dt=dt||16;
  const D=DCTX, K=GVIEW.K;
  // trauma shake (trauma^2, smooth noise, slows in slow-motion)
  RT.trauma=Math.max(0,(RT.trauma||0)-dt*0.0016);
  const F=RT.fight;
  RT.shakeClock+=dt*(F&&F.slowmo>0?0.4:1);
  const s=shakeOn()?RT.trauma*RT.trauma:0, t=RT.shakeClock*0.035;
  RT.shk.x=Math.round(5*s*shakeNoise(t,1)*K); RT.shk.y=Math.round(4*s*shakeNoise(t,2)*K);
  D.setTransform(1,0,0,1,0,0); D.globalAlpha=1; D.globalCompositeOperation='source-over';
  const cam=RT.mode==='arena'?RT.camView:null;
  if(!cam){ if(RT.shk.x||RT.shk.y){ D.fillStyle='#07060c'; D.fillRect(0,0,GVIEW.bw,GVIEW.bh); }
    blitView(WORLDCV,0,0,LOGW,LOGH,0,0,LOGW,LOGH,RT.shk.x,RT.shk.y); }
  else {
    D.fillStyle='#07060c'; D.fillRect(0,0,GVIEW.bw,GVIEW.bh);
    blitView(WORLDCV,0,cam.bandSrc,LOGW,cam.band,0,0,LOGW,cam.band,RT.shk.x*.5,RT.shk.y*.5);
    blitView(WORLDCV,cam.x,cam.y,LOGW/cam.z,(LOGH-cam.band)/cam.z,0,cam.band,LOGW,LOGH-cam.band,RT.shk.x,RT.shk.y);
    D.setTransform(1,0,0,1,0,0); D.fillStyle='rgba(8,6,12,.55)'; D.fillRect(0,Math.round(cam.band*K)-Math.max(1,Math.round(K/2)),GVIEW.bw,Math.max(1,Math.round(K/2)));
  }
  if(RT.flash){ RT.flash.t-=dt; if(RT.flash.t<=0) RT.flash=null;
    else { D.setTransform(1,0,0,1,0,0); D.globalAlpha=clamp(RT.flash.t/RT.flash.ms,0,1)*0.55; D.fillStyle=RT.flash.col; D.fillRect(0,0,GVIEW.bw,GVIEW.bh); D.globalAlpha=1; } }
  blitView(HUDCV,0,0,LOGW,LOGH,0,0,LOGW,LOGH,0,0);
  HUDCTX.setTransform(1,0,0,1,0,0); HUDCTX.clearRect(0,0,LOGW,LOGH);
  flushFX();
  // cinematic letterbox (kill-cam)
  if(RT.mode!=='arena') RT.letterWant=0;
  RT.letterbox+=(RT.letterWant-RT.letterbox)*Math.min(1,dt*0.012);
  if(RT.letterbox>0.02){ const h=Math.round(16*RT.letterbox*K); D.setTransform(1,0,0,1,0,0); D.fillStyle='#05040a'; D.fillRect(0,0,GVIEW.bw,h); D.fillRect(0,GVIEW.bh-h,GVIEW.bw,h); }
  D.setTransform(1,0,0,1,0,0);
}

/* ============================================================
   PIXEL PRIMITIVES (pixel-stepped: no anti-aliased arcs in the world buffer)
   ============================================================ */
const BAYER4=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
function pxLine(x0,y0,x1,y1,col,w){
  w=w||1; x0=Math.round(x0); y0=Math.round(y0); x1=Math.round(x1); y1=Math.round(y1);
  const dx=Math.abs(x1-x0), sx=x0<x1?1:-1, dy=-Math.abs(y1-y0), sy=y0<y1?1:-1; let err=dx+dy;
  CTX.fillStyle=col;
  for(let n=0;n<2000;n++){ CTX.fillRect(x0,y0,w,w); if(x0===x1&&y0===y1) break; const e2=2*err; if(e2>=dy){ err+=dy; x0+=sx; } if(e2<=dx){ err+=dx; y0+=sy; } }
}
function ellW(rx,ry,dy){ return Math.round(rx*Math.sqrt(Math.max(0,1-(dy*dy)/(ry*ry)))); }
function pxEllipse(cx,cy,rx,ry,col,fill){
  cx=Math.round(cx); cy=Math.round(cy); rx=Math.max(1,Math.round(rx)); ry=Math.max(1,Math.round(ry));
  CTX.fillStyle=col;
  for(let dy=-ry;dy<=ry;dy++){
    const w=ellW(rx,ry,dy);
    if(fill!==false){ CTX.fillRect(cx-w,cy+dy,w*2+1,1); continue; }
    if(Math.abs(dy)===ry){ CTX.fillRect(cx-w,cy+dy,w*2+1,1); continue; }
    const wo=ellW(rx,ry,Math.abs(dy)+1), a=Math.min(w,wo+1);
    CTX.fillRect(cx-w,cy+dy,w-a+1,1); CTX.fillRect(cx+a,cy+dy,w-a+1,1);
  }
}
function pxPoly(pts,col){
  let y0=1e9,y1=-1e9; for(const p of pts){ if(p[1]<y0)y0=p[1]; if(p[1]>y1)y1=p[1]; }
  CTX.fillStyle=col;
  for(let y=Math.floor(y0); y<=Math.ceil(y1); y++){
    const yc=y+0.5, xs=[];
    for(let i=0;i<pts.length;i++){ const a=pts[i], b=pts[(i+1)%pts.length];
      if((a[1]<=yc&&b[1]>yc)||(b[1]<=yc&&a[1]>yc)) xs.push(a[0]+(yc-a[1])/(b[1]-a[1])*(b[0]-a[0])); }
    xs.sort((p,q)=>p-q);
    for(let i=0;i+1<xs.length;i+=2){ const a=Math.round(xs[i]), b=Math.round(xs[i+1]); if(b>a) CTX.fillRect(a,y,b-a,1); }
  }
}
/* ordered-dither fill of col over a rect at coverage 0..1 (use for bakes; it is per-pixel) */
function pxDither(x,y,w,h,col,level){
  CTX.fillStyle=col; const L=level*16;
  for(let j=0;j<h;j++) for(let i=0;i<w;i++){ const X=x+i, Y=y+j; if(BAYER4[(Y&3)*4+(X&3)]<L) CTX.fillRect(X,Y,1,1); }
}
/* bake a canvas pixel by pixel: fn(x,y) -> [r,g,b,a?] | null */
function bakeCanvas(w,h,fn){
  const c=mkCanvas(w,h), g=ctxOf(c); if(!g || !g.createImageData) return c;
  const im=g.createImageData(w,h), d=im.data;
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){ const v=fn(x,y); if(v){ const i=(y*w+x)*4; d[i]=v[0]; d[i+1]=v[1]; d[i+2]=v[2]; d[i+3]=v[3]==null?255:v[3]; } }
  g.putImageData(im,0,0); return c;
}
/* a pixel-art light: quantised, Bayer-dithered radial falloff (baked once) */
function bakeGlow(r,rgb,bands,maxA,squash){
  squash=squash||1; const w=r*2+1, h=Math.max(3,Math.round(r*2*squash)+1), cy=(h-1)/2;
  return bakeCanvas(w,h,(x,y)=>{ const d=Math.hypot((x-r)/r,(y-cy)/(r*squash)); if(d>=1) return null;
    const v=(1-d)*(1-d)*0.85+(1-d)*0.15, q=Math.floor(v*bands+BAYER4[(y&3)*4+(x&3)]/16)/bands;
    return q>0?[rgb[0],rgb[1],rgb[2],Math.round(Math.min(1,q)*maxA*255)]:null; });
}

/* ---- colour: hue-shifted ramps (shadows drift cool/violet, highlights warm/gold) ---- */
function hexRGB(h){ h=String(h).replace('#',''); if(h.length===3) h=h.split('').map(c=>c+c).join(''); const n=parseInt(h.slice(0,6),16)||0; return [n>>16&255,n>>8&255,n&255]; }
function rgbHex(r,g,b){ return '#'+((1<<24)|(clamp(Math.round(r),0,255)<<16)|(clamp(Math.round(g),0,255)<<8)|clamp(Math.round(b),0,255)).toString(16).slice(1); }
function rgb2hsl(r,g,b){ r/=255; g/=255; b/=255; const mx=Math.max(r,g,b), mn=Math.min(r,g,b); let h=0,s=0; const l=(mx+mn)/2;
  if(mx!==mn){ const d=mx-mn; s=l>.5?d/(2-mx-mn):d/(mx+mn); h=mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4; h*=60; }
  return [h,s,l]; }
function hsl2rgb(h,s,l){ h=(((h%360)+360)%360)/360; if(s<=0) return [l*255,l*255,l*255];
  const q=l<.5?l*(1+s):l+s-l*s, p=2*l-q, f=t=>{ if(t<0)t+=1; if(t>1)t-=1; return t<1/6?p+(q-p)*6*t:t<1/2?q:t<2/3?p+(q-p)*(2/3-t)*6:p; };
  return [f(h+1/3)*255,f(h)*255,f(h-1/3)*255]; }
function hueToward(h,target,amt){ const d=((target-h+540)%360)-180; return h+Math.sign(d)*Math.min(Math.abs(d),amt); }
function mixHex(a,b,t){ const A=hexRGB(a), Bc=hexRGB(b); return rgbHex(lerp(A[0],Bc[0],t),lerp(A[1],Bc[1],t),lerp(A[2],Bc[2],t)); }
const _ramps={};
/* colRamp(hex) -> [deep, shadow, base, light, highlight] */
function colRamp(hex){
  let r=_ramps[hex]; if(r) return r;
  const [R,G,Bv]=hexRGB(hex), [h,s,l]=rgb2hsl(R,G,Bv);
  const mk=(L,amt,target,sm)=>rgbHex(...hsl2rgb(hueToward(h,target,amt),clamp(s*sm,0,1),clamp(L,0,1)));
  r=[mk(l*0.42,24,255,0.95), mk(l*0.7,12,255,1.02), rgbHex(R,G,Bv), mk(l+(1-l)*0.26,10,48,0.96), mk(l+(1-l)*0.52,16,48,0.78)];
  _ramps[hex]=r; return r;
}

/* ============================================================
   PIXEL MEN — every gear piece visible and distinct per tier
   ============================================================ */
const TIER_RAMP=[
  ['#2a190d','#5e3f22','#7A5230','#97693c','#b58650'],   // 0 wicker / plain wood (shield only)
  ['#21140a','#443020','#6b4a2e','#8c6844','#ab875e'],   // 1 leather: dark, matte, stitched
  ['#3a1406','#7c3214','#bc5e26','#e89048','#ffd6a0'],   // 2 bronze: coppery, with a hot specular
  ['#252a39','#5a6479','#96a1b4','#c6cedb','#f4f7fb'],   // 3 iron
  ['#523208','#a8710f','#e0b12c','#f8da56','#fff8d2']    // 4 gilded
];
const BLADE_RAMP=[
  ['#34383f','#5c636d','#848d97','#a9b1ba','#cdd3d9'],
  ['#353a42','#646c76','#98a1ab','#c1c8d0','#e9eef3'],
  ['#4a2a10','#8e5822','#c68a40','#e6b264','#fbe0a0'],
  ['#394050','#7d8797','#cad3de','#e8edf3','#ffffff'],
  ['#5a3a08','#a8761a','#e8c84a','#f8e27c','#fffbe2']
];
const SASHCOL=['#E9E0CC','#4E9A48','#3563C4','#B8283C','#E8C84A'];   // sash: novice white → green → lapis → crimson → gold
const PAL_TURQ=['#0f5a54','#1f8f86','#2fd4c4','#9ff3ea'];
const PAL_WOOD=['#2a190d','#4a2e18','#6e4a2a','#8e6538','#ab8150'];
const SPRBOX={ W:84, H:72, AX:42, AY:64, cache:new Map() };
const SPR_POSEFR={idle:2,walk:2,flee:2,trainZur:2,trainTab:2,trainCharkh:2,cheer:2,drum:2,hammer:2,carry:2,rest:2,tend:2,fan:2};
/* arm rigs: shoulder → elbow (e) → hand (h), weapon angle w (degrees, 0 = forward, -90 = up); local coords facing +x */
const SPR_ARM_N={
  ready:{e:[6,-21],h:[8,-19],w:-70}, attack:{e:[10,-24],h:[14,-23],w:-4}, windup:{e:[5,-30],h:[2,-33],w:-150},
  block:{e:[8,-22],h:[8,-27],w:-38}, down:{e:[5,-20],h:[6,-16],w:62}, up:{e:[6,-31],h:[6,-36],w:-90},
  up2:{e:[7,-29],h:[10,-33],w:-60}, out:{e:[9,-25],h:[13,-25],w:-8}, plea:{e:[7,-28],h:[7,-32]},
  knee:{e:[6,-19],h:[8,-15]}, meelA:{e:[6,-30],h:[6,-35],w:-90}, meelB:{e:[7,-28],h:[9,-31],w:-60},
  tend:{e:[8,-20],h:[11,-17]}, carry:{e:[7,-21],h:[10,-21]}, hamUp:{e:[5,-30],h:[3,-34],w:-120}, hamDn:{e:[9,-23],h:[12,-20],w:25},
  drumA:{e:[7,-20],h:[10,-18]}, drumB:{e:[7,-23],h:[9,-25]}, hurt:{e:[4,-19],h:[3,-15],w:80}
};
const SPR_ARM_F={
  ready:{e:[-6,-21],h:[-6,-18],w:-105}, back:{e:[-8,-22],h:[-9,-19],w:-120}, block:{e:[-2,-22],h:[3,-24],w:-40},
  down:{e:[-6,-20],h:[-6,-16],w:100}, up:{e:[-6,-31],h:[-6,-36],w:-90}, up2:{e:[-8,-28],h:[-11,-31],w:-120},
  out:{e:[-10,-25],h:[-14,-25],w:-172}, thigh:{e:[-5,-20],h:[-3,-17]}, knee:{e:[-6,-19],h:[-7,-15]},
  meelA:{e:[-7,-28],h:[-9,-31],w:-120}, meelB:{e:[-6,-30],h:[-6,-35],w:-90}, tend:{e:[-3,-20],h:[1,-17]},
  carry:{e:[-2,-21],h:[4,-21]}, drumA:{e:[-3,-23],h:[0,-25]}, drumB:{e:[-3,-20],h:[1,-18]}, attack:{e:[-7,-22],h:[-9,-20],w:-150},
  hurt:{e:[-6,-20],h:[-8,-16],w:110}
};
const SPR_POSES={
  idle:['stand','ready','ready',0], walk:['walk','ready','ready',0], flee:['walk','up2','up2',0],
  attack:['lunge','attack','attack',0], windup:['stand','windup','ready',0], block:['brace','block','block',0],
  hurt:['stand','hurt','hurt',0], kneel:['kneel','plea','thigh',5], rest:['sit','knee','knee',9],
  trainZur:['stand','meelA','meelA',0], trainTab:['stand','up','up',0], trainCharkh:['stand','out','out',0],
  cheer:['stand','up','up',0], tend:['kneel','tend','tend',5], carry:['walk','carry','carry',0],
  hammer:['stand','hamUp','ready',0], drum:['sit','drumA','drumA',9], fan:['lunge','attack','ready',0]
};
/* torso rows (y) -> [x0,x1] inclusive, facing +x */
const SPR_TORSO=[[-27,-3,2],[-26,-5,4],[-25,-6,5],[-24,-6,5],[-23,-6,5],[-22,-5,4],[-21,-5,4],[-20,-4,3],[-19,-4,3]];

function paintFighter(x,y,o){
  const pose=SPR_POSES[o.pose]?o.pose:'idle', fr=o.frame|0, g=o.gear||{}, P=SPR_POSES[pose];
  let dir=o.dir||1;
  if(pose==='trainCharkh' && fr%2) dir=-dir;                        // the whirl: he turns every frame
  const SK=colRamp(SKINS[o.skin==null?2:o.skin]||SKINS[2]), TU=colRamp(o.houseCol||TUNICS[o.tunic||0]||TUNICS[0]);
  const HA=colRamp(o.hairCol||HAIRS[o.hair||0]||HAIRS[0]), RK=colRamp(SASHCOL[clamp(o.rank|0,0,4)]);
  const L=(ox,oy,w,h,c)=>{ CTX.fillStyle=c; CTX.fillRect(dir>0?x+ox:x-ox-w, y+oy, w, h); };
  const D1=(ox,oy,c)=>L(ox,oy,1,1,c);
  const lineL=(x0,y0,x1,y1,fn)=>{ x0=Math.round(x0); y0=Math.round(y0); x1=Math.round(x1); y1=Math.round(y1);
    const dx=Math.abs(x1-x0), sx=x0<x1?1:-1, dy=-Math.abs(y1-y0), sy=y0<y1?1:-1; let err=dx+dy;
    for(let n=0;n<200;n++){ fn(x0,y0); if(x0===x1&&y0===y1) break; const e2=2*err; if(e2>=dy){ err+=dy; x0+=sx; } if(e2<=dx){ err+=dx; y0+=sy; } } };
  const yo=P[3]+((pose==='idle'||pose==='rest'||pose==='drum')&&fr%2?1:0);   // breathing: shoulders sink 1px
  const cls=o.cls||'pahlevan', tierR=t=>TIER_RAMP[clamp(t|0,0,4)];
  const busy=!!{trainZur:1,trainTab:1,trainCharkh:1,rest:1,drum:1,tend:1,carry:1,hammer:1}[pose];   // drills & chores: blade and shield set aside

  if(pose==='dead'||o.pose==='dead'){ paintDead(x,y,o,dir,SK,TU,HA,RK); return; }

  /* ---------- legs ---------- */
  const legs=P[0];
  const breech=(ox,oy,h,w)=>{ w=w||5; L(ox,oy,w,h,TU[2]); L(ox,oy,1,h,TU[3]); L(ox+w-1,oy,1,h,TU[1]); L(ox,oy+h-1,w,1,'#E3B93C'); L(ox+1,oy+h-1,1,1,'#fff1a8'); };
  const shin=(ox,oy,h,t)=>{ L(ox,oy,3,h,SK[2]); L(ox,oy,1,h,SK[3]); L(ox+2,oy,1,h,SK[1]);
    if(t){ const R=tierR(t); L(ox-1,oy+1,4,h-2,R[2]); L(ox-1,oy+1,1,h-2,R[3]); L(ox+2,oy+1,1,h-2,R[1]); L(ox-1,oy+1,4,1,R[3]); L(ox-1,oy+h-2,4,1,R[0]);
      if(t===1){ D1(ox,oy+3,R[4]); D1(ox,oy+5,R[4]); } else if(t===2){ D1(ox,oy+2,R[4]); D1(ox+1,oy+2,R[4]); }
      else if(t===3){ L(ox-1,oy+3,4,1,R[1]); L(ox-1,oy+5,4,1,R[1]); D1(ox,oy+2,R[4]); }
      else { D1(ox,oy+3,PAL_TURQ[2]); D1(ox,oy+1,R[4]); } } };
  const foot=(ox,oy)=>{ L(ox,oy,4,2,'#4a3020'); L(ox,oy+1,5,1,'#2a1a10'); D1(ox+3,oy,'#6a4630'); };
  const gL=g.shinL|0, gR=g.shinR|0;
  if(legs==='stand'||legs==='walk'||legs==='lunge'||legs==='brace'){
    let fN=0,fF=0,lN=0,lF=0;
    if(legs==='walk'){ const a=fr%2?1:-1; fN=2*a; fF=-2*a; lN=a>0?0:1; lF=a>0?1:0; }
    if(legs==='lunge'){ fN=3; fF=-2; }
    if(legs==='brace'){ fN=1; fF=-3; }
    // far leg (darker), then near leg
    breech(-5+Math.round(fF/2),-16,7); shin(-4+fF,-9-lF,7,gL); foot(-5+fF,-2-lF);
    breech(0+Math.round(fN/2),-16,7); shin(1+fN,-9-lN,7,gR); foot(0+fN,-2-lN);
    L(-5,-17,10,2,TU[2]); L(-5,-17,1,2,TU[3]);                       // hips
  } else if(legs==='kneel'){
    // near knee up (foot planted forward), far knee on the ground
    L(-5,-12,5,6,TU[1]); L(-5,-12,1,6,TU[2]); L(-5,-7,5,1,'#E3B93C');   // far thigh down
    L(-8,-4,7,3,SK[1]); L(-8,-4,7,1,SK[2]); L(-10,-2,3,2,'#2a1a10');     // far shin on the ground
    if(gL){ const R=tierR(gL); L(-7,-4,5,2,R[2]); L(-7,-4,5,1,R[3]); }
    L(0,-12,7,5,TU[2]); L(0,-12,7,1,TU[3]); L(6,-12,1,5,TU[1]); L(5,-8,3,1,'#E3B93C');   // near thigh forward
    L(5,-7,3,6,SK[2]); L(5,-7,1,6,SK[3]); L(7,-7,1,6,SK[1]); foot(5,-2);
    if(gR){ const R=tierR(gR); L(4,-6,5,4,R[2]); L(4,-6,1,4,R[3]); L(8,-6,1,4,R[1]); }
    L(-5,-13,11,2,TU[2]);
  } else if(legs==='sit'){
    L(-8,-6,17,5,TU[2]); L(-8,-6,17,1,TU[3]); L(-8,-2,17,1,TU[1]); L(-8,-6,1,5,TU[3]);
    L(-9,-2,4,2,SK[2]); L(6,-2,4,2,SK[1]); L(-2,-4,5,1,'#E3B93C');
    if(gL||gR){ const R=tierR(Math.max(gL,gR)); L(3,-5,4,3,R[2]); L(3,-5,4,1,R[3]); L(-6,-5,4,3,R[1]); }
  }
  /* ---------- far arm (behind the body) ---------- */
  const armN=SPR_ARM_N[pose==='trainZur'?(fr%2?'meelB':'meelA'):pose==='hammer'?(fr%2?'hamDn':'hamUp'):pose==='drum'?(fr%2?'drumB':'drumA'):P[1]]||SPR_ARM_N.ready;
  const armF=SPR_ARM_F[pose==='trainZur'?(fr%2?'meelB':'meelA'):pose==='drum'?(fr%2?'drumA':'drumB'):P[2]]||SPR_ARM_F.ready;
  const shN=[4,-25+yo], shF=[-5,-25+yo];
  const limb=(sh,arm,far)=>{ const e=[arm.e[0],arm.e[1]+yo], h=[arm.h[0],arm.h[1]+yo];
    const base=far?SK[1]:SK[2], lit=far?SK[2]:SK[3];
    lineL(sh[0],sh[1],e[0],e[1],(X,Y)=>L(X-1,Y-1,3,3,base));
    lineL(e[0],e[1],h[0],h[1],(X,Y)=>L(X,Y,2,2,base));
    lineL(sh[0],sh[1]-1,e[0],e[1]-1,(X,Y)=>D1(X,Y,lit));
    return h; };
  const weapon=(h,ang,far)=>{
    if((o.noWeapon && !o.temp) || busy) return;
    const a=ang*Math.PI/180, cx=Math.cos(a), cy=Math.sin(a), px_=-cy, py_=cx;
    if(o.temp){ // a thrown-in club or dagger
      if(o.temp==='club'){ lineL(h[0],h[1],h[0]+cx*9,h[1]+cy*9,(X,Y)=>L(X,Y,2,2,PAL_WOOD[2])); lineL(h[0]+cx*5,h[1]+cy*5,h[0]+cx*9,h[1]+cy*9,(X,Y)=>L(X,Y,3,3,PAL_WOOD[3])); }
      else { lineL(h[0],h[1],h[0]+cx*6,h[1]+cy*6,(X,Y)=>D1(X,Y,'#c6ccd4')); }
      return; }
    const wt=clamp(g.weapon|0,0,4), R=BLADE_RAMP[wt];
    if(cls==='kamandgir'){
      const s0=[h[0]-cx*7,h[1]-cy*7], tip=[h[0]+cx*16,h[1]+cy*16];
      lineL(s0[0],s0[1],tip[0],tip[1],(X,Y)=>D1(X,Y,PAL_WOOD[3]));
      lineL(s0[0]+px_,s0[1]+py_,tip[0]+px_,tip[1]+py_,(X,Y)=>D1(X,Y,PAL_WOOD[1]));
      const b0=tip, b1=[tip[0]+cx*5,tip[1]+cy*5];
      lineL(b0[0],b0[1],b1[0],b1[1],(X,Y)=>L(X-1,Y-1,2,2,R[2]));
      lineL(b0[0],b0[1],b1[0],b1[1],(X,Y)=>D1(X-1,Y-1,R[4]));
      D1(Math.round(b1[0]+cx),Math.round(b1[1]+cy),R[3]);
      L(Math.round(tip[0])-1,Math.round(tip[1])-1,2,2,wt>=3?'#E3B93C':'#8a5e34');   // socket
      if(wt>=4){ D1(Math.round(tip[0]-cx*2)-px_,Math.round(tip[1]-cy*2),'#C0392B'); }   // red tassel
      return; }
    const len=cls==='dotigh'?8:12, curve=cls==='dotigh'?1.6:2.4;
    // shamshir: the blade sweeps back toward the tip
    let prev=null;
    for(let i=1;i<=len;i++){ const t=i/len, bx=h[0]+cx*i - px_*curve*t*t, by=h[1]+cy*i - py_*curve*t*t;
      const X=Math.round(bx), Y=Math.round(by);
      if(prev && prev[0]===X && prev[1]===Y) continue; prev=[X,Y];
      D1(X,Y,i>len-2?R[3]:R[2]);
      if(i<len-1) D1(Math.round(bx+px_),Math.round(by+py_),R[1]);   // back of the blade
      if(i%3===1 && i<len-1) D1(X,Y,R[4]);                            // glint along the edge
    }
    // guard & pommel
    const gx=h[0]+cx, gy=h[1]+cy;
    D1(Math.round(gx+px_*1.5),Math.round(gy+py_*1.5),'#E3B93C'); D1(Math.round(gx-px_*1.5),Math.round(gy-py_*1.5),'#E3B93C');
    D1(Math.round(gx),Math.round(gy),'#B7842B');
    D1(Math.round(h[0]-cx*2),Math.round(h[1]-cy*2),wt>=4?'#fff1a8':'#B7842B');
  };
  const hand=(h,far)=>{ L(h[0],h[1],2,2,far?SK[1]:SK[2]); D1(h[0],h[1],far?SK[2]:SK[3]); };
  const shieldOn=cls==='pahlevan' && !o.hideShield && !busy;
  let hF=null;
  if(!(shieldOn && pose!=='block')){ hF=limb(shF,armF,true); }
  else hF=[armF.h[0],armF.h[1]+yo];
  if(cls==='dotigh' && armF.w!=null && !o.noWeapon && !o.temp) weapon(hF,armF.w,true);
  if(hF && !(shieldOn && pose!=='block')) hand(hF,true);
  /* ---------- torso ---------- */
  for(const r of SPR_TORSO){ const [yy,a,b]=r; L(a,yy+yo,b-a+1,1,TU[2]); D1(a,yy+yo,TU[3]); D1(b,yy+yo,TU[1]); if(b-a>6) D1(b-1,yy+yo,TU[1]); }
  // open vest: bare chest down the middle
  L(-1,-27+yo,3,1,SK[2]); L(-1,-26+yo,2,4,SK[2]); D1(-1,-26+yo,SK[3]); L(-1,-22+yo,2,2,SK[1]); D1(0,-24+yo,SK[3]);
  L(-6,-24+yo,1,3,TU[3]);
  // sash (rank colour) with a hanging end
  L(-5,-18+yo,10,2,RK[2]); L(-5,-18+yo,10,1,RK[3]); D1(4,-17+yo,RK[1]); L(-1,-18+yo,2,2,RK[1]);
  const fl=fr%2; L(-7,-17+yo,2,4+fl,RK[2]); D1(-7,-14+yo+fl,RK[1]); D1(-6,-17+yo,RK[3]);
  /* ---------- staff costume: a long qaba robe and/or a work apron ---------- */
  if(o.robe){ const RB=colRamp(o.robe), sit=P[0]==='sit', kn=P[0]==='kneel';
    for(const r of SPR_TORSO){ const [yy,a,b]=r; L(a,yy+yo,b-a+1,1,RB[2]); D1(a,yy+yo,RB[3]); D1(b,yy+yo,RB[1]); }
    const bot=sit?-2:kn?-3:-4;
    for(let yy=-18+yo;yy<=bot;yy++){ const w=5+Math.round((yy-(-18+yo))*0.18); L(-w,yy,w*2,1,RB[2]); D1(-w,yy,RB[3]); D1(w-1,yy,RB[1]); }
    L(-1,-27+yo,2,9,RB[1]); L(-5,-18+yo,10,1,RK[2]); L(-5,bot,10,1,RB[0]); }
  if(o.apron){ const AP=colRamp(o.apron); L(-3,-24+yo,7,20-yo,AP[2]); L(-3,-24+yo,1,20-yo,AP[3]); L(3,-24+yo,1,20-yo,AP[1]); L(-4,-18+yo,9,1,AP[1]); L(-2,-27+yo,1,3,AP[1]); L(2,-27+yo,1,3,AP[1]); }
  /* ---------- chest armour (jowshan) ---------- */
  const gc=g.chest|0;
  if(gc){ const R=tierR(gc);
    for(const r of SPR_TORSO){ const [yy,a,b]=r; if(yy<-26||yy>-19) continue; const Y=yy+yo, i0=yy+26;
      for(let xx=a;xx<=b;xx++){ let c=R[2];
        const edgeL=xx===a, edgeR=xx>=b-1;
        if(gc===1){ c=edgeL?R[3]:edgeR?R[1]:R[2]; if(xx===0&&i0%2===0) c=R[4]; if(xx===-1) c=R[1]; }
        else if(gc===2){ c=edgeL?R[3]:edgeR?R[1]:R[2]; if(i0===3) c=R[1]; if(i0>3&&xx===0) c=R[1];        // polished plate: pec line, centre seam
          if(i0<3&&(xx===-4||xx===-3)) c=R[4]; if(i0>4&&xx===-2) c=R[3]; }
        else if(gc===3){ c=i0%2===0?R[1]:((xx&1)?R[3]:R[2]); if(i0%2===1&&xx===a+1) c=R[4]; if(edgeR&&i0%2) c=R[1]; }
        else { c=edgeL?R[3]:edgeR?R[1]:R[2]; if(i0===7) c=R[1]; }
        D1(xx,Y,c); } }
    if(gc===4){ // chahar-aineh: a round mirror plate on the chest
      L(-2,-25+yo,4,4,TIER_RAMP[4][3]); L(-1,-26+yo,2,6,TIER_RAMP[4][3]); L(-3,-24+yo,6,2,TIER_RAMP[4][3]);
      L(-1,-25+yo,2,4,'#fff8d2'); D1(-1,-24+yo,PAL_TURQ[2]); D1(0,-24+yo,PAL_TURQ[1]); }
    if(gc===3){ L(-1,-26+yo,2,1,'#E3B93C'); }
    L(-5,-19+yo,9,1,R[1]);
  }
  /* ---------- shoulder pads (shanetab) ---------- */
  const pad=(ox,t)=>{ const R=tierR(t), Y=-27+yo;     // a domed plate with a dark lower rim, so it never melts into the arm
    L(ox+1,Y-1,3,1,R[2]); L(ox,Y,5,4,R[2]); L(ox,Y,5,1,R[3]); D1(ox,Y+1,R[3]); L(ox,Y+4,5,1,R[0]); D1(ox+4,Y+1,R[1]); D1(ox+4,Y+2,R[1]);
    if(t===1){ L(ox+1,Y+2,3,1,R[1]); D1(ox+2,Y-1,R[3]); }
    else if(t===2){ D1(ox+1,Y,R[4]); D1(ox+2,Y,R[4]); D1(ox+2,Y+2,R[3]); }
    else if(t===3){ L(ox,Y+2,5,1,R[1]); D1(ox+1,Y,R[4]); D1(ox+1,Y+3,R[4]); }
    else { D1(ox+2,Y+1,PAL_TURQ[2]); D1(ox+1,Y,R[4]); D1(ox+2,Y-1,R[4]); L(ox,Y+3,5,1,R[3]); } };
  if(g.shoulderL) pad(-9,g.shoulderL|0);
  /* ---------- head ---------- */
  const hy=-37+yo;
  L(-1,-28+yo,3,1,SK[1]);                                               // neck
  L(-3,hy+1,7,7,SK[2]); L(-4,hy+2,1,5,SK[2]); L(-2,hy+8,5,1,SK[1]);    // skull & jaw
  L(-3,hy+2,1,5,SK[1]); L(2,hy+2,2,2,SK[3]);                           // shading
  D1(4,hy+4,SK[2]); D1(4,hy+5,SK[1]);                                  // nose
  L(-4,hy,6,2,HA[2]); L(-5,hy+1,2,5,HA[2]); D1(-4,hy+6,HA[1]); L(-2,hy,3,1,HA[3]);   // hair & nape
  D1(-2,hy+4,SK[1]);                                                   // ear
  L(0,hy+3,2,1,HA[1]); D1(3,hy+3,HA[1]);                               // brows
  D1(1,hy+4,'#f0e6cc'); D1(0,hy+4,'#1a0f0c'); D1(3,hy+4,'#1a0f0c');     // eyes
  const bd=o.beard|0;
  if(bd>=1){ L(-1,hy+6,5,2,HA[2]); L(0,hy+8,3,1,HA[2]); D1(-1,hy+6,HA[1]); if(bd>=2){ L(-1,hy+8,4,2,HA[2]); L(0,hy+10,2,1,HA[1]); D1(1,hy+9,HA[3]); } }
  L(0,hy+6,4,1,HA[1]); D1(4,hy+6,HA[2]);                               // the moustache every pahlevan wears
  if(bd===0){ D1(2,hy+7,'#7a3a30'); }
  /* ---------- helmet (kolah-khud) ---------- */
  const ht=g.helmet|0;
  if(ht){ const R=tierR(ht);
    if(ht===1){ L(-4,hy-1,7,2,R[2]); L(-5,hy+1,9,1,R[2]); L(-5,hy+2,9,1,R[1]); L(-3,hy-1,3,1,R[3]); D1(-4,hy+1,R[3]); D1(1,hy+2,R[4]); }
    else {
      const top=ht===2?2:3;
      for(let i=0;i<top;i++){ L(-1-i,hy-1-(top-i)+1,2+i*2,1,R[2]); }
      L(-4,hy-1,8,2,R[2]); L(-5,hy+1,10,1,R[0]); L(-5,hy+2,10,1,R[2]); L(-4,hy-1,2,1,R[3]); D1(-3,hy,R[4]); D1(-2,hy-1,R[4]); L(-5,hy+2,1,1,R[3]);
      for(let i=0;i<top;i++) D1(-1,hy-1-i,R[3]);                                                   // a polished ridge up to the spike
      D1(0,hy-top,R[3]); D1(0,hy-top-1,R[ht>=3?4:3]);                       // spike
      if(ht>=3){ // mail aventail over the nape and cheek
        for(let yy=hy+3;yy<=hy+8;yy++) for(let xx=-5;xx<=-2;xx++){ if(xx===-2&&yy>hy+6) continue; D1(xx,yy,((xx+yy)&1)?R[1]:R[3]); }
        L(3,hy+3,1,3,R[2]); D1(3,hy+3,R[3]);                                 // nasal
      } else { L(-5,hy+3,2,3,R[2]); D1(-5,hy+3,R[3]); }                      // bronze cheek-guard
      if(ht===4){ // gilded: a crimson plume and a turquoise gem
        const pl=['#7a1420','#b8283c','#e0485a']; L(-2,hy-5,2,2,pl[1]); L(-4,hy-7,3,2,pl[1]); L(-6,hy-8,3,2,pl[2]); D1(-7,hy-7,pl[0]); D1(-3,hy-6,pl[2]);
        D1(1,hy+1,PAL_TURQ[2]); D1(2,hy+1,PAL_TURQ[3]); }
    }
  }
  if(o.hat==='turban'){ L(-5,hy-2,9,4,'#EDE3CB'); L(-4,hy-3,7,1,'#EDE3CB'); L(-5,hy,9,1,'#c9bda4'); L(-3,hy-2,3,1,'#fffaf0'); D1(3,hy-1,'#b8283c'); }
  else if(o.hat==='cap'){ L(-4,hy-3,8,4,'#F4EEE0'); L(-5,hy,10,1,'#c9bda4'); L(-3,hy-3,3,1,'#ffffff'); }
  if(o.bandage){ L(-4,hy+1,8,2,'#EDE3CB'); D1(2,hy+2,'#b8283c'); }
  /* ---------- near arm, weapon, shield ---------- */
  if(g.shoulderR && !(armN.h[1]<-30)) pad(3,g.shoulderR|0);
  const hN=limb(shN,armN,false);
  if(g.shoulderR && armN.h[1]<-30) pad(3,g.shoulderR|0);
  if(armN.w!=null && cls!=='none') weapon(hN,armN.w,false);
  if(pose==='hammer'){ const a=armN.w*Math.PI/180, cx=Math.cos(a), cy=Math.sin(a);   // Kaveh's forge hammer
    lineL(hN[0],hN[1],hN[0]+cx*7,hN[1]+cy*7,(X,Y)=>D1(X,Y,PAL_WOOD[3])); const ex=Math.round(hN[0]+cx*7), ey=Math.round(hN[1]+cy*7);
    L(ex-1,ey-1,3,3,'#5a6479'); D1(ex-1,ey-1,'#c6cedb'); }
  hand(hN,false);
  if(pose==='trainZur'){ // meel clubs gripped in both fists, heavy ends up
    const club=h=>{ L(h[0],h[1]-2,2,3,PAL_WOOD[1]); L(h[0]-1,h[1]-9,4,7,PAL_WOOD[2]); L(h[0]-1,h[1]-9,1,7,PAL_WOOD[3]); L(h[0]+2,h[1]-9,1,7,PAL_WOOD[1]);
      L(h[0],h[1]-11,2,2,PAL_WOOD[2]); D1(h[0],h[1]-11,PAL_WOOD[4]); L(h[0]-1,h[1]-4,4,1,'#B7842B'); };
    club(hF); club(hN); hand(hF,true); hand(hN,false); }
  if(pose==='trainTab'){ // the kabbadeh: an iron bow shaken overhead, its chain rings clinking
    const y0=Math.min(hN[1],hF[1])-1+(fr%2), a0=hF[0]-1, a1=hN[0]+2, mid=(a0+a1)/2, hw=(a1-a0)/2;
    for(let xx=a0;xx<=a1;xx++){ const u=(xx-mid)/hw; D1(xx,Math.round(y0-3*(1-u*u)),xx%3?'#96a1b4':'#c6cedb'); }
    for(let xx=a0+2;xx<=a1-2;xx+=2) D1(xx,y0+2+((xx>>1)&1)-(fr%2),'#5a6479'); }
  if(pose==='kneel' && armN===SPR_ARM_N.plea){ L(hN[0],hN[1]-3,1,3,SK[3]); }        // the raised finger of aman
  if(cls==='kamandgir' && !o.noWeapon){ // the coiled kamand at the hip
    const C=['#5e4424','#9a7a44','#c9a664']; const cx0=-8, cy0=-16+yo;
    L(cx0,cy0,5,5,C[1]); L(cx0+1,cy0+1,3,3,C[0]); D1(cx0,cy0,C[2]); D1(cx0+2,cy0,C[2]); D1(cx0+4,cy0+2,C[2]); L(cx0+1,cy0+5,1,2,C[1]); }
  if(shieldOn){
    const st=clamp(g.shield|0,0,4), R=TIER_RAMP[st], big=st>=3, rr=big?5:4;
    const c=pose==='block'?[hF[0]+2,hF[1]]:[hF[0]-2,hF[1]-1];
    for(let dy=-rr;dy<=rr;dy++){ const w=ellW(rr+0.4,rr+0.4,dy); for(let dx=-w;dx<=w;dx++){
      const d=Math.hypot(dx,dy)/rr; let col=R[2];
      if(d>0.82) col=(dx+dy<0)?R[3]:R[1];
      else if(st===0) col=(Math.round(d*4)%2)?R[1]:R[2];
      else if(d<0.34) col=st>=2?R[4]:R[3];
      else if(st===4 && (dx===0||dy===0)) col=R[4];
      else if(dx+dy<-2) col=R[3];
      D1(c[0]+dx,c[1]+dy,col); } }
    if(st===1){ D1(c[0],c[1]-rr+1,R[4]); D1(c[0],c[1]+rr-1,R[4]); D1(c[0]-rr+1,c[1],R[4]); D1(c[0]+rr-1,c[1],R[4]); }
    if(st===3){ for(let k=0;k<8;k++){ const aa=k*Math.PI/4; D1(c[0]+Math.round(Math.cos(aa)*(rr-1)),c[1]+Math.round(Math.sin(aa)*(rr-1)),R[4]); } }
    if(st===4){ D1(c[0],c[1],PAL_TURQ[2]); D1(c[0]-1,c[1],PAL_TURQ[1]); }
    if(pose!=='block') hand([c[0]+rr-1,c[1]],true);
  }
}
function paintDead(x,y,o,dir,SK,TU,HA,RK){
  const g=o.gear||{};
  const L=(ox,oy,w,h,c)=>{ CTX.fillStyle=c; CTX.fillRect(dir>0?x+ox:x-ox-w, y+oy, w, h); };
  L(-13,-4,9,3,TU[2]); L(-13,-4,9,1,TU[3]); L(-15,-3,3,2,SK[1]);          // legs
  L(-4,-6,11,5,TU[2]); L(-4,-6,11,1,TU[3]); L(-4,-2,11,1,TU[1]);          // torso
  L(-5,-6,2,5,RK[2]);                                                      // sash
  if(g.chest){ const R=TIER_RAMP[clamp(g.chest,0,4)]; L(-2,-6,8,4,R[2]); L(-2,-6,8,1,R[3]); }
  L(7,-6,7,5,SK[2]); L(7,-6,7,1,SK[3]); L(12,-6,2,5,HA[2]); L(8,-3,5,2,HA[1]);
  if(g.helmet){ const R=TIER_RAMP[clamp(g.helmet,0,4)]; L(11,-7,4,6,R[2]); L(11,-7,4,1,R[3]); }
  L(0,-8,6,2,SK[1]); L(-2,-1,5,1,SK[1]);                                  // an arm flung out
}

/* ---- sprite cache: paint once, then add a selective outline (a darker shade of the neighbour
   colour, never pure black) and a warm rim light on the top-left edge ---- */
const _sprTmp={};
function sprTmp(k){ let c=_sprTmp[k]; if(!c){ c=_sprTmp[k]=mkCanvas(SPRBOX.W,SPRBOX.H); } return c; }
function spriteKey(o){
  const g=o.gear||{}, nf=SPR_POSEFR[o.pose]||1;
  return [o.skin,o.tunic,o.houseCol||'',o.hair,o.beard,o.cls,g.helmet|0,g.shoulderR|0,g.shoulderL|0,g.chest|0,g.shinR|0,g.shinL|0,g.weapon|0,g.shield|0,
    o.pose||'idle',(o.frame|0)%nf,o.dir||1,o.noWeapon?1:0,o.hideShield?1:0,o.bandage?1:0,o.rank|0,o.temp||'',o.robe||'',o.hat||'',o.apron||'',o.hairCol||''].join(',');
}
function postProcess(c){
  const w=c.width, h=c.height;
  const dil=sprTmp('dil'), dg=ctxOf(dil); dg.clearRect(0,0,w,h); dg.globalCompositeOperation='source-over';
  dg.drawImage(c,-1,0); dg.drawImage(c,1,0); dg.drawImage(c,0,-1); dg.drawImage(c,0,1);
  const ol=sprTmp('ol'), og=ctxOf(ol); og.globalCompositeOperation='source-over'; og.clearRect(0,0,w,h); og.drawImage(dil,0,0);
  og.globalCompositeOperation='multiply'; og.fillStyle='#4a3446'; og.fillRect(0,0,w,h);
  og.globalCompositeOperation='destination-in'; og.drawImage(dil,0,0); og.globalCompositeOperation='source-over';
  const rim=sprTmp('rim'), rg=ctxOf(rim); rg.globalCompositeOperation='source-over'; rg.clearRect(0,0,w,h); rg.drawImage(c,0,0);
  rg.globalCompositeOperation='destination-out'; rg.drawImage(c,1,1);
  rg.globalCompositeOperation='source-atop'; rg.fillStyle='rgba(255,238,196,.42)'; rg.fillRect(0,0,w,h); rg.globalCompositeOperation='source-over';
  const base=sprTmp('base'), bg=ctxOf(base); bg.globalCompositeOperation='source-over'; bg.clearRect(0,0,w,h); bg.drawImage(c,0,0);
  const g=ctxOf(c); g.clearRect(0,0,w,h); g.drawImage(ol,0,0); g.drawImage(base,0,0); g.drawImage(rim,0,0);
}
function getSprite(o){
  const key=spriteKey(o), C=SPRBOX.cache;
  let c=C.get(key);
  if(c){ C.delete(key); C.set(key,c); return c; }
  c=mkCanvas(SPRBOX.W,SPRBOX.H); const g=ctxOf(c);
  const old=CTX; CTX=g;
  try{ paintFighter(SPRBOX.AX,SPRBOX.AY,o); } finally { CTX=old; }
  postProcess(c);
  c.key=key; C.set(key,c);
  if(C.size>520){ const k=C.keys().next().value; C.delete(k); }
  return c;
}
function tintedSprite(c,col){
  c.tints=c.tints||{};
  let t=c.tints[col]; if(t) return t;
  t=mkCanvas(c.width,c.height); const g=ctxOf(t); g.drawImage(c,0,0); g.globalCompositeOperation='source-in'; g.fillStyle=col; g.fillRect(0,0,t.width,t.height);
  c.tints[col]=t; return t;
}
/* drawBig: x,y = feet centre. opts: skin,tunic,houseCol,hair,beard,cls,gear,pose,frame,dir,noWeapon,hideShield,bandage,temp,
   rank (0..4 sash colour), tint (hit-flash colour or true = white), tintA, sx/sy (squash & stretch), alpha, kind (SPRITES dispatch) */
function drawBig(x,y,o){
  o=o||{};
  if(o.kind && SPRITES[o.kind]){ try{ return SPRITES[o.kind](x,y,o); }catch(e){ console.error('SPRITES.'+o.kind+':', e); return; } }
  const c=getSprite(o), sx=o.sx||1, sy=o.sy||1;
  CTX.imageSmoothingEnabled=false;
  const ga=CTX.globalAlpha; if(o.alpha!=null) CTX.globalAlpha=ga*o.alpha;
  const draw=img=>{ if(sx===1&&sy===1) CTX.drawImage(img,Math.round(x)-SPRBOX.AX,Math.round(y)-SPRBOX.AY);
    else CTX.drawImage(img,Math.round(x-SPRBOX.AX*sx),Math.round(y-SPRBOX.AY*sy),Math.round(SPRBOX.W*sx),Math.round(SPRBOX.H*sy)); };
  draw(c);
  if(o.tint){ const a=CTX.globalAlpha; CTX.globalAlpha=a*(o.tintA==null?1:o.tintA); draw(tintedSprite(c,o.tint===true?'#FFFFFF':o.tint)); CTX.globalAlpha=a; }
  CTX.globalAlpha=ga;
}
/* training props drawn at the post */
function meel(x,y,up){ // a zurkhaneh club: bottle-shaped, heavy end up
  const R=PAL_WOOD; px(x,y,3,3,R[1]); px(x-1,y-6,5,6,R[2]); px(x-1,y-6,1,6,R[3]); px(x+3,y-6,1,6,R[1]); px(x,y-8,3,2,R[2]); px(x,y-8,1,1,R[4]); px(x-1,y-3,5,1,'#B7842B');
}
function drawTrainProps(x,y,f,frame){
  x=Math.round(x); y=Math.round(y);
  // (meels and the kabbadeh are drawn in the fists by the sprite painter itself)
  if(f.training==='charkh'){ pxEllipse(x,y,13,4,'rgba(185,136,80,.5)',false); const s=frame%2; px(x+(s?10:-12),y-3,3,1,'rgba(246,236,201,.6)'); px(x+(s?-13:10),y-1,3,1,'rgba(246,236,201,.5)'); }
  if(f.training==='rest'){ const sm=(S.t/500|0)%3; px(x+9,y-8,3,2,'#6e4a2a'); px(x+10,y-9,1,1,'#c4843a'); px(x+10,y-12-sm,1,2,'rgba(240,240,230,.35)'); }
}
