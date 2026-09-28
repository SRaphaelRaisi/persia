'use strict';
/* ============================================================
   AUDIO — synthesized
   ============================================================ */
const AU = {
  ctx:null, master:null, mg:null, sg:null, noise:null,
  vols:{ master:.8, music:.6, sfx:.85, mute:false },
  state:'off', step:0, nextT:0, tempo:96, ney:null, drone:null,
  ROOT:220, CENTS:[0,135,300,500,700,835,1000], mel:{deg:0,n:0}, ksBuf:null, ksBase:220,
  init(){
    if(this.ctx){ if(this.ctx.state==='suspended') this.ctx.resume(); return; }
    try{
      const AC=window.AudioContext||window.webkitAudioContext; if(!AC) return;
      this.ctx=new AC();
      this.master=this.ctx.createGain(); this.master.connect(this.ctx.destination);
      this.mg=this.ctx.createGain(); this.mg.connect(this.master);
      this.sg=this.ctx.createGain(); this.sg.connect(this.master);
      const n=this.ctx.sampleRate*1.2, b=this.ctx.createBuffer(1,n,this.ctx.sampleRate), d=b.getChannelData(0);
      for(let i=0;i<n;i++) d[i]=Math.random()*2-1;
      this.noise=b; this.ksBuf=this.makeKS(this.ksBase); this.apply();
      setInterval(()=>this.tick(),30);
    }catch(e){ this.ctx=null; }
  },
  apply(){ if(!this.ctx)return; this.master.gain.value=this.vols.mute?0:this.vols.master; this.mg.gain.value=this.vols.music; this.sg.gain.value=this.vols.sfx; },
  note(deg){ const len=this.CENTS.length, oc=Math.floor(deg/len), idx=((deg%len)+len)%len; return this.ROOT*Math.pow(2,(this.CENTS[idx]+1200*oc)/1200); },
  nextDeg(){ const m=this.mel; m.n=(m.n||0)+1;
    if(m.n%14===0){ m.deg=0; return 0; }
    const r=Math.random(); let mv;
    if(r<0.55) mv=(Math.random()<0.5?1:-1);
    else if(r<0.78) mv=0;
    else if(r<0.93) mv=(Math.random()<0.5?2:-2);
    else mv=(Math.random()<0.5?-3:3);
    m.deg=(m.deg||0)+mv; if(m.deg>8) m.deg-=4; if(m.deg<-2) m.deg+=3; return m.deg; },
  makeKS(base){ const sr=this.ctx.sampleRate, N=Math.max(2,Math.round(sr/base)), len=Math.round(sr*1.5);
    const buf=this.ctx.createBuffer(1,len,sr), d=buf.getChannelData(0), ring=new Float32Array(N);
    for(let i=0;i<N;i++) ring[i]=Math.random()*2-1;
    let idx=0, prev=0;
    for(let i=0;i<len;i++){ const cur=ring[idx], out=(cur+prev)*0.5*0.997; ring[idx]=out; prev=out; d[i]=out*Math.exp(-i/(sr*0.85)); idx=(idx+1)%N; }
    return buf; },
  santur(t,freq,vol=0.3,dest){ if(!this.ctx||!this.ksBuf)return; dest=dest||this.mg;
    const s=this.ctx.createBufferSource(); s.buffer=this.ksBuf; s.playbackRate.value=clamp(freq/this.ksBase,0.25,4);
    const f=this.ctx.createBiquadFilter(); f.type='highpass'; f.frequency.value=360;
    const g=this.ctx.createGain(); g.gain.setValueAtTime(.0001,t); g.gain.linearRampToValueAtTime(vol,t+.005); g.gain.exponentialRampToValueAtTime(.0001,t+.95);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t); s.stop(t+1.0); },
  startDrone(){ if(!this.ctx||this.drone)return;
    const o=this.ctx.createOscillator(),o2=this.ctx.createOscillator(),f=this.ctx.createBiquadFilter(),g=this.ctx.createGain();
    o.type='sawtooth'; o2.type='sawtooth'; o.frequency.value=this.ROOT/2; o2.frequency.value=this.ROOT/2; o2.detune.value=7;
    f.type='lowpass'; f.frequency.value=360;
    g.gain.setValueAtTime(.0001,this.ctx.currentTime); g.gain.linearRampToValueAtTime(.05,this.ctx.currentTime+1.6);
    o.connect(f); o2.connect(f); f.connect(g); g.connect(this.mg); o.start(); o2.start();
    this.drone={o,o2,g}; },
  stopDrone(){ if(!this.drone)return; const d=this.drone, t=this.ctx.currentTime; d.g.gain.linearRampToValueAtTime(.0001,t+.7); setTimeout(()=>{try{d.o.stop();d.o2.stop();}catch(e){}},800); this.drone=null; },
  env(g,t,a,p,d){ g.gain.setValueAtTime(.0001,t); g.gain.linearRampToValueAtTime(p,t+a); g.gain.exponentialRampToValueAtTime(.0001,t+a+d); },
  tom(t,v=.8,dest){ if(!this.ctx)return; dest=dest||this.mg;
    const o=this.ctx.createOscillator(),g=this.ctx.createGain();
    o.type='sine'; o.frequency.setValueAtTime(165,t); o.frequency.exponentialRampToValueAtTime(60,t+.09);
    this.env(g,t,.004,v,.26); o.connect(g); g.connect(dest); o.start(t); o.stop(t+.33); },
  bak(t,v=.6,dest){ if(!this.ctx)return; dest=dest||this.mg;
    const n=this.ctx.createBufferSource(); n.buffer=this.noise;
    const f=this.ctx.createBiquadFilter(); f.type='bandpass'; f.frequency.value=2700; f.Q.value=1.3;
    const g=this.ctx.createGain(); this.env(g,t,.001,v*.6,.05);
    n.connect(f); f.connect(g); g.connect(dest); n.start(t); n.stop(t+.09); },
  daf(t,v=.35){ if(!this.ctx)return;
    const n=this.ctx.createBufferSource(); n.buffer=this.noise;
    const f=this.ctx.createBiquadFilter(); f.type='highpass'; f.frequency.value=6000;
    const g=this.ctx.createGain(); this.env(g,t,.001,v*.5,.045);
    n.connect(f); f.connect(g); g.connect(this.mg); n.start(t); n.stop(t+.07); },
  zang(t,v=.7,dest){ if(!this.ctx)return; dest=dest||this.sg;
    const c=this.ctx.createOscillator(),m=this.ctx.createOscillator(),mg=this.ctx.createGain(),g=this.ctx.createGain();
    c.frequency.value=1240; m.frequency.value=1240*1.41; mg.gain.value=600; m.connect(mg); mg.connect(c.frequency);
    g.gain.setValueAtTime(.0001,t); g.gain.linearRampToValueAtTime(v*.6,t+.005); g.gain.exponentialRampToValueAtTime(.0001,t+2.6);
    c.connect(g); g.connect(dest); c.start(t); m.start(t); c.stop(t+2.7); m.stop(t+2.7); },
  neyStart(){ if(!this.ctx||this.ney)return;
    const o=this.ctx.createOscillator(); o.type='sawtooth'; o.frequency.value=146;
    const f=this.ctx.createBiquadFilter(); f.type='bandpass'; f.frequency.value=680; f.Q.value=2.6;
    const g=this.ctx.createGain(); g.gain.setValueAtTime(.0001,this.ctx.currentTime); g.gain.linearRampToValueAtTime(.1,this.ctx.currentTime+1.4);
    const l=this.ctx.createOscillator(); l.frequency.value=4.4; const lg=this.ctx.createGain(); lg.gain.value=3.4;
    l.connect(lg); lg.connect(o.frequency);
    o.connect(f); f.connect(g); g.connect(this.mg); o.start(); l.start();
    this.ney={stop:()=>{const t=this.ctx.currentTime; g.gain.linearRampToValueAtTime(.0001,t+.7); setTimeout(()=>{try{o.stop();l.stop();}catch(e){}},800);}}; },
  neyStop(){ if(this.ney){this.ney.stop(); this.ney=null;} },
  PATS:{
    title:{tempo:56, drone:true, ney:true, tom:[], bak:[], mel:[0,5], dens:0.55, oct:0},
    ludus:{tempo:82, drone:true, tom:[0,6], bak:[3,9], mel:[0,3,6,9], dens:0.6, oct:0},
    fight:{tempo:120, drone:true, tom:[0,3,6,9], bak:[2,5,8,11], daf:[0,2,4,6,8,10], mel:[0,2,4,6,8,10], dens:0.78, oct:7},
    doom:{tempo:50, drone:true, ney:true, tom:[0], bak:[], mel:[0,7], dens:0.4, oct:0}
  },
  music(name){
    if(!this.ctx){ this.pend=name; return; }
    if(this.state===name) return;
    this.state=name; this.step=0; this.mel.n=0; this.mel.deg=0;
    const p=this.PATS[name]; if(!p){ this.stopDrone(); this.neyStop(); return; }
    this.tempo=p.tempo + (S&&S.staff.morshed.hired ? (S.staff.morshed.lvl-1)*4 : 0) + (S&&S.flags.humbleName?1:0);
    this.nextT=this.ctx.currentTime+.06;
    if(p.drone) this.startDrone(); else this.stopDrone();
    if(p.ney) this.neyStart(); else this.neyStop();
  },
  tick(){
    if(!this.ctx||this.vols.mute) return;
    if(this.pend){ const q=this.pend; this.pend=null; this.music(q); }
    const p=this.PATS[this.state]; if(!p) return;
    const sd=(60/this.tempo)/2;
    while(this.nextT<this.ctx.currentTime+.12){
      const st=this.step%12;
      if(p.tom&&p.tom.includes(st)) this.tom(this.nextT,.7);
      if(p.bak&&p.bak.includes(st)) this.bak(this.nextT,.5);
      if(p.daf&&p.daf.includes(st)) this.daf(this.nextT,.3);
      if(p.mel&&p.mel.includes(st) && Math.random()<(p.dens||0.6)) this.santur(this.nextT, this.note(this.nextDeg()+(p.oct||0)), 0.30);
      this.step++; this.nextT+=sd;
    }
  },
  sfx(n){
    if(!this.ctx||this.vols.mute) return;
    const t=this.ctx.currentTime+.005;
    if(n==='click'){ this.bak(t,.35,this.sg); }
    if(n==='coin'){ const o=this.ctx.createOscillator(),g=this.ctx.createGain(); o.type='triangle'; o.frequency.value=1180; this.env(g,t,.002,.4,.18); o.connect(g);g.connect(this.sg); o.start(t);o.stop(t+.2);
      const o2=this.ctx.createOscillator(),g2=this.ctx.createGain(); o2.type='triangle'; o2.frequency.value=1560; this.env(g2,t+.06,.002,.3,.2); o2.connect(g2);g2.connect(this.sg); o2.start(t+.06);o2.stop(t+.3); }
    if(n==='clang'){ const o=this.ctx.createOscillator(),g=this.ctx.createGain(); o.type='square'; o.frequency.setValueAtTime(2200+rnd()*900,t); o.frequency.exponentialRampToValueAtTime(900,t+.08);
      this.env(g,t,.001,.22,.12); const f=this.ctx.createBiquadFilter(); f.type='highpass'; f.frequency.value=900;
      o.connect(f);f.connect(g);g.connect(this.sg); o.start(t);o.stop(t+.16);
      const nz=this.ctx.createBufferSource(); nz.buffer=this.noise; const nf=this.ctx.createBiquadFilter(); nf.type='bandpass'; nf.frequency.value=4200;
      const ng=this.ctx.createGain(); this.env(ng,t,.001,.3,.07); nz.connect(nf);nf.connect(ng);ng.connect(this.sg); nz.start(t);nz.stop(t+.1); }
    if(n==='thud'){ this.tom(t,.9,this.sg); }
    if(n==='hit'){ this.tom(t,.7,this.sg); const nz=this.ctx.createBufferSource(); nz.buffer=this.noise; const f=this.ctx.createBiquadFilter(); f.type='lowpass'; f.frequency.value=700;
      const g=this.ctx.createGain(); this.env(g,t,.002,.4,.1); nz.connect(f);f.connect(g);g.connect(this.sg); nz.start(t);nz.stop(t+.13); }
    if(n==='scream'){ const o=this.ctx.createOscillator(),g=this.ctx.createGain(); o.type='sawtooth'; o.frequency.setValueAtTime(640+rnd()*200,t); o.frequency.exponentialRampToValueAtTime(160,t+.28);
      const f=this.ctx.createBiquadFilter(); f.type='bandpass'; f.frequency.value=900; this.env(g,t,.01,.16,.3); o.connect(f);f.connect(g);g.connect(this.sg); o.start(t);o.stop(t+.34); }
    if(n==='roarup'){ const nz=this.ctx.createBufferSource(); nz.buffer=this.noise; nz.loop=true; const f=this.ctx.createBiquadFilter(); f.type='lowpass'; f.frequency.value=900;
      const g=this.ctx.createGain(); g.gain.setValueAtTime(.0001,t); g.gain.linearRampToValueAtTime(.35,t+.25); g.gain.exponentialRampToValueAtTime(.0001,t+1.8);
      nz.connect(f);f.connect(g);g.connect(this.sg); nz.start(t); nz.stop(t+2); }
    if(n==='bell'){ this.zang(t,.6); }
    if(n==='sting'){ this.tom(t,.95,this.sg); this.tom(t+.17,.85,this.sg); this.bak(t+.34,.6,this.sg); this.tom(t+.5,1,this.sg); this.zang(t+.68,.35); }
    if(n==='whoosh'){ const nz=this.ctx.createBufferSource(); nz.buffer=this.noise; const f=this.ctx.createBiquadFilter(); f.type='bandpass'; f.frequency.setValueAtTime(600,t); f.frequency.exponentialRampToValueAtTime(2400,t+.12);
      const g=this.ctx.createGain(); this.env(g,t,.01,.18,.12); nz.connect(f);f.connect(g);g.connect(this.sg); nz.start(t);nz.stop(t+.16); }
    if(n==='hammer'){ this.bak(t,.7,this.sg); const o=this.ctx.createOscillator(),g=this.ctx.createGain(); o.type='square'; o.frequency.value=1600; this.env(g,t,.001,.18,.08); o.connect(g);g.connect(this.sg); o.start(t);o.stop(t+.1); }
    if(n==='gain'){ // soft two-note rise when a fighter improves
      [0,0.07].forEach((d,i)=>{ const o=this.ctx.createOscillator(),g=this.ctx.createGain(); o.type='triangle'; o.frequency.value=i?784:587; this.env(g,t+d,.004,.16,.16); o.connect(g);g.connect(this.sg); o.start(t+d);o.stop(t+d+.2); }); }
    if(n==='warn'){ const o=this.ctx.createOscillator(),g=this.ctx.createGain(); o.type='sine'; o.frequency.setValueAtTime(330,t); o.frequency.linearRampToValueAtTime(247,t+.25); this.env(g,t,.01,.18,.3); o.connect(g);g.connect(this.sg); o.start(t);o.stop(t+.4); }
  }
};
['pointerdown','keydown'].forEach(ev=>document.addEventListener(ev,()=>AU.init(),{passive:true}));
const Crowd = {
  node:null, gain:null, level:0,
  ensure(){ if(!AU.ctx||this.node) return;
    const nz=AU.ctx.createBufferSource(); nz.buffer=AU.noise; nz.loop=true;
    const f=AU.ctx.createBiquadFilter(); f.type='lowpass'; f.frequency.value=620;
    const g=AU.ctx.createGain(); g.gain.value=0;
    nz.connect(f); f.connect(g); g.connect(AU.sg); nz.start();
    this.node=nz; this.gain=g; },
  set(v){ this.level=v; if(this.gain&&AU.ctx) this.gain.gain.linearRampToValueAtTime(clamp(v,0,.5)*.36, AU.ctx.currentTime+.3); },
  burst(){ if(this.gain&&AU.ctx){ this.gain.gain.cancelScheduledValues(AU.ctx.currentTime); this.gain.gain.setValueAtTime(clamp(this.level+0.35,0,.85)*.36,AU.ctx.currentTime); this.gain.gain.linearRampToValueAtTime(clamp(this.level,0,.5)*.36, AU.ctx.currentTime+1.2);} }
};
/* rain ambience — soft hiss for rainy seasons, with occasional thunder */
const Rain = {
  node:null, gain:null, level:0,
  ensure(){ if(!AU.ctx||this.node) return;
    const nz=AU.ctx.createBufferSource(); nz.buffer=AU.noise; nz.loop=true;
    const hp=AU.ctx.createBiquadFilter(); hp.type='highpass'; hp.frequency.value=1700;
    const lp=AU.ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=7200;
    const g=AU.ctx.createGain(); g.gain.value=0;
    nz.connect(hp); hp.connect(lp); lp.connect(g); g.connect(AU.sg); nz.start();
    this.node=nz; this.gain=g; },
  set(v){ this.ensure(); this.level=v; if(this.gain&&AU.ctx) this.gain.gain.linearRampToValueAtTime(clamp(v,0,1)*.13, AU.ctx.currentTime+1.2); },
  thunder(){ if(!AU.ctx||AU.vols.mute) return; const t=AU.ctx.currentTime;
    const nz=AU.ctx.createBufferSource(); nz.buffer=AU.noise; nz.playbackRate.value=0.18;
    const lp=AU.ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=320;
    const g=AU.ctx.createGain(); g.gain.setValueAtTime(.0001,t); g.gain.linearRampToValueAtTime(.22,t+.12); g.gain.exponentialRampToValueAtTime(.0001,t+2.4);
    nz.connect(lp); lp.connect(g); g.connect(AU.sg); nz.start(t); nz.stop(t+2.6); }
};
