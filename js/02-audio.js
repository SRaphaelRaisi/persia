'use strict';
/* ============================================================
   AUDIO — everything synthesized with Web Audio (no files, no samples)
   ------------------------------------------------------------
   MUSIC   Persian dastgah/avaz modes as cents tables with their functional notes
           (finalis, shahed, ist, aqaz, moteghayyer); a gusheh-style phrase grammar
           (stepwise motifs -> phrases centred on the shahed -> forud cadences, with a
           daramad -> owj -> forud form, heterophony and tahrir ornaments); authored
           leitmotifs for the arena, the title and each of the Haft Khan; adaptive
           intensity layers 0..3; the Morshed's zurkhaneh session in the hall.
   VOICES  santur + tar (pre-rendered Karplus-Strong string banks), kamancheh (bowed),
           ney (breath), sorna, karna, zarb/tombak strokes, daf, naqqareh, zang.
   MIX     per-instrument pan + reverb send, generated impulse responses (hall/arena),
           glue compressor + limiter, music / sfx / ambience buses, visibility mute.
   PERF    strings render lazily (idle time, <=2 per tick, LRU bank); drum strokes, the zang, claps
           and the busiest combat/UI sounds are baked once into buffers (2 nodes per hit); voice caps.
   PUBLIC  AU.init() AU.apply() AU.vols{master,music,sfx,mute} AU.music(scene)
           AU.setIntensity(0..3|null) AU.sfx(name) AU.tempo (bpm, always a number)
           AU.bossPhase(1..3) AU.warp(cents) AU.MODES AU.SCENES AU.RHYTHMS AU.scene
           Crowd.ensure/set/burst  Rain.ensure/set/thunder
   Scheduling uses the audio clock (lookahead), never gameplay timers.
   ============================================================ */
const AU = (function(){
'use strict';
const A = {
  ctx:null, master:null, mg:null, sg:null, amb:null, noise:null,
  vols:{ master:.8, music:.6, sfx:.85, mute:false },
  state:'off', scene:null, want:null, pend:null, tempo:96, intensity:0, hidden:false, warpC:0, debug:false,
};
try{ const v=JSON.parse(localStorage.getItem('persia_vols')||'null');   // per-player convenience only
  if(v&&typeof v==='object'){ for(const k of ['master','music','sfx']) if(typeof v[k]==='number'&&isFinite(v[k])) A.vols[k]=Math.min(1,Math.max(0,v[k]));
    if(typeof v.mute==='boolean') A.vols.mute=v.mute; } }catch(e){}

/* ---------- small helpers ---------- */
const LOOK=.25, TICK=25, SR_S=32000, MAXM=44, MAXS=26;
const cl=(v,a,b)=>v<a?a:(v>b?b:v), rn=Math.random, rr=(a,b)=>a+rn()*(b-a), pick=a=>a[Math.floor(rn()*a.length)];
const fin=(v,d)=>(typeof v==='number'&&isFinite(v))?v:d;
function wpick(arr,wf){ let s=0; const w=arr.map(x=>{ const v=Math.max(0,wf(x)); s+=v; return v; });
  let r=rn()*s; for(let i=0;i<arr.length;i++){ r-=w[i]; if(r<=0) return arr[i]; } return arr[arr.length-1]; }

/* ============================================================
   MODES — cents above the finalis (degree 0); degrees outside 0..6 wrap by octaves.
   Sources: Farhat's flexible intervals (90/135/165/204/270 c), Abdoli ISMIR 2011 Table 1
   (measured radif), Darabi/Azimi/Nojumi 60-EDO tables; koron = -60 c (LilyPond Persian spec).
   shahed = pivot/dominant, ist = stopping notes, aqaz = opening note, owj = climax centre,
   mot = moteghayyer {deg:{c:altCents, p:prob, w:'desc'|'below'|'any'}}, forud = cadence to the finalis,
   gus = gushehs for modulation (a sibling avaz, or a new centre / altered degrees).
   ============================================================ */
const MODES={
  shur:     {cents:[0,140,300,500,700,800,1000], shahed:0, ist:[3,-1], aqaz:0, owj:4, mot:{4:{c:640,p:.5,w:'desc'}}, forud:[3,2,1,0,-1,0],
             gus:[{mode:'dashti'},{mode:'abuata'},{n:'shahnaz',shahed:5,ist:[4]},{n:'razavi',shahed:3,ist:[2]}]},
  dashti:   {cents:[0,140,300,500,700,800,1000], shahed:4, ist:[2], aqaz:2, owj:7, mot:{4:{c:640,p:.75,w:'any'}}, forud:[4,3,2,1,0]},
  abuata:   {cents:[0,140,300,500,700,800,1000], shahed:3, ist:[1], aqaz:1, owj:5, forud:[3,2,1,2,1,0]},
  bayatTork:{cents:[0,200,400,500,700,900,1040], shahed:2, ist:[0,3], aqaz:0, owj:5, forud:[3,2,1,0], gus:[{n:'ruh-afza',shahed:4,ist:[3]}]},
  afshari:  {cents:[0,200,320,500,700,900,1000], shahed:3, ist:[2], aqaz:0, owj:5, forud:[3,2,1,0]},
  homayun:  {cents:[0,130,400,500,700,800,1000], shahed:1, ist:[3], aqaz:0, owj:5, forud:[3,2,1,0,-1,0],
             gus:[{n:'chakavak',shahed:3,ist:[2]},{n:'bidad',shahed:4,ist:[3]}]},
  esfahan:  {cents:[0,200,300,500,700,820,1100], shahed:2, ist:[3], aqaz:0, owj:5, mot:{6:{c:1000,p:.6,w:'desc'}}, forud:[2,1,0,-1,0],
             gus:[{n:'bayat-e rajeh',shahed:4,ist:[3]}]},
  chahargah:{cents:[0,140,390,500,700,840,1090], shahed:0, ist:[2], aqaz:-3, owj:7, forud:[3,2,1,0],
             gus:[{n:'zabol',shahed:2,ist:[2]},{n:'mouyeh',shahed:3,ist:[2]},{n:'hesar',shahed:4,ist:[4],alts:{5:800}},{n:'mokhalef',shahed:5,ist:[4]}]},
  segah:    {cents:[0,150,350,500,650,850,1000], shahed:0, ist:[0], aqaz:-1, owj:5, forud:[1,0,-1,0],
             gus:[{n:'zabol',shahed:2,ist:[1]},{n:'mouyeh',shahed:3,ist:[2]},{n:'mokhalef',shahed:5,ist:[3]}]},
  mahur:    {cents:[0,204,400,500,702,900,1100], shahed:0, ist:[2,4], aqaz:0, owj:7, mot:{6:{c:1000,p:1,w:'below'}}, forud:[2,1,0,-1,0],
             gus:[{n:'daad',shahed:2,ist:[1]},{n:'delkash',shahed:4,ist:[4],alts:{5:840}},{n:'shekasteh',shahed:4,ist:[3],alts:{5:840,6:1000}}]},
  nava:     {cents:[0,200,300,500,700,820,1000], shahed:3, ist:[2], aqaz:0, owj:5, forud:[2,1,0,-1,0], gus:[{n:'naghmeh',shahed:4,ist:[3]}]},
};
/* functional context: the mode (or a gusheh of it) the grammar is currently working in */
function mkFC(key,gus){ const base=MODES[key]||MODES.shur, g=gus||{}, m=g.mode?MODES[g.mode]:base;
  return { key, cents:m.cents, mot:m.mot||null, alts:g.alts||null,
    sh: g.shahed!=null?g.shahed:m.shahed, ist: g.ist||m.ist, aqaz: g.aqaz!=null?g.aqaz:m.aqaz,
    owj: g.owj!=null?g.owj:m.owj, forud: base.forud, gus: g.n||g.mode||null }; }
function centsOf(fc,deg,alt){ deg=Math.round(fin(deg,0)); const o=Math.floor(deg/7), i=deg-o*7;
  let c=fc.cents[i]; if(fc.alts&&fc.alts[i]!=null) c=fc.alts[i]; if(alt&&fc.mot&&fc.mot[i]) c=fc.mot[i].c; return c+1200*o; }
function altFor(fc,deg,prev,formula){ const o=Math.floor(deg/7), i=deg-o*7, mo=fc.mot&&fc.mot[i]; if(!mo) return 0;
  if(mo.w==='below') return deg<0?1:0; if(formula) return 0;
  if(mo.w==='desc') return (prev!=null&&prev>deg&&rn()<mo.p)?1:0; return rn()<mo.p?1:0; }

/* ============================================================
   RHYTHMS — one bar on a 16th grid (tempo = quarter-note bpm).
   zarb/tombak: T tom (bass)  B bak (rim)  M meyaneh (middle)  P pelang (snap)  R riz (roll)
   lowercase = soft, '.' = rest.  daf: D dum (centre)  K tak (edge)  S ring shimmer.
   ost = chaharmezrab santur ostinato (A = paye pedal, V = vakhan melody note).
   groups = beat groups the melody grammar fills (e.g. 7/8 = 3+2+2 eighths = 6+4+4 steps).
   ============================================================ */
const RHY={
  reng:  {name:'reng 6/8', steps:12, groups:[6,6], unit:2, beats:[0,6], zarb:'T..mB.T.B.BP', fill:'T..mB.T.RRRR', daf:'D.....D.....', dafX:'D..S.KD.SKS.', ost:'AAVAAVAAVAAV'},
  zarbi: {name:'zarbi 2/4', steps:8, groups:[4,4], unit:2, beats:[0,4], zarb:'T.BBT.BM', fill:'T.BBRRRR', daf:'D...D...', dafX:'D.S.DKSS', ost:'AAVAAVAV'},
  seven: {name:'7/8 (3+2+2)', steps:14, groups:[6,4,4], unit:2, beats:[0,6,10], zarb:'T...B.T.B.T.B.', fill:'T...B.T.B.RRRR', daf:'D.....D...D...', dafX:'D..S..D.SKD.S.', ost:'AAVAAVAVAVAVAV'},
  pish:  {name:'pishdaramad 6/4', steps:24, groups:[12,12], unit:4, beats:[0,12], zarb:'T...m...B...T...B...m.B.', fill:'T...m...B...T...B.RRRRRR', daf:'D...........D...........', dafX:'D.....S.....D.....S..K..', ost:'A.A.V.A.A.V.A.A.V.A.A.V.'},
  chahar:{name:'chaharmezrab 6/16', steps:6, groups:[3,3], unit:1, beats:[0,3], zarb:'T..B..', fill:'T..RRR', daf:'D.....', dafX:'D..S..', ost:'AAVAAV'},
};
/* rhythm cells: durations (16th steps) for n notes inside one beat group of length L */
const CELLS={
  3:{1:[[3]],2:[[2,1],[1,2]],3:[[1,1,1]]},
  4:{1:[[4]],2:[[2,2],[3,1]],3:[[2,1,1],[1,1,2]],4:[[1,1,1,1]]},
  6:{1:[[6]],2:[[4,2],[3,3]],3:[[2,2,2],[3,1,2],[2,1,3]],4:[[2,1,1,2],[1,1,2,2],[3,1,1,1]],5:[[1,1,1,1,2],[2,1,1,1,1]],6:[[1,1,1,1,1,1]]},
  8:{1:[[8]],2:[[4,4],[6,2]],3:[[4,2,2],[2,2,4],[3,1,4]],4:[[2,2,2,2],[3,1,2,2]],5:[[2,1,1,2,2],[2,2,1,1,2]],6:[[1,1,2,1,1,2]]},
  12:{1:[[12]],2:[[8,4],[6,6]],3:[[4,4,4],[6,2,4],[4,2,6]],4:[[4,2,2,4],[2,2,4,4],[3,1,4,4]],5:[[2,2,2,2,4],[4,2,2,2,2]],6:[[2,2,2,2,2,2]]},
};
function maxN(L){ const c=CELLS[L]; return c? Math.max(...Object.keys(c).map(Number)) : 1; }
function cellFor(L,n){ const c=CELLS[L]; if(c&&c[n]) return pick(c[n]).slice();
  const d=[], b=Math.max(1,Math.floor(L/n)); for(let i=0;i<n;i++) d.push(i<n-1?b:L-b*(n-1)); return d.map(x=>Math.max(1,x)); }

/* ============================================================
   GRAMMAR — gusheh-style melody. Motifs are stepwise cells (degrees relative to their first note).
   ============================================================ */
const MOTIFS=[
  {k:'turn', d:[0,1,0,-1,0], dir:0, w:3},     // neighbour turn
  {k:'turnD',d:[0,-1,0,1,0], dir:0, w:1.4},
  {k:'rise', d:[0,1,2,1], dir:1, w:3},
  {k:'fall', d:[0,-1,-2], dir:-1, w:3},       // (+2,+1,0)
  {k:'rep',  d:[0,0,1,0], dir:0, w:2},        // repeated note
  {k:'step', d:[0,1], dir:1, w:1.2},
  {k:'stepD',d:[0,-1], dir:-1, w:1.2},
  {k:'run',  d:[0,-1,-2,-3], dir:-1, w:1},
  {k:'appr', d:[0,1,1], dir:1, w:1},
];
function nearestIst(fc,c,other){ const cands=fc.ist.concat([fc.sh]); let best=cands[0], bd=99;
  for(const x of cands){ for(const o of [-7,0,7]){ const d=x+o, dd=Math.abs(d-c)+(other&&x===fc.sh?-.5:0); if(dd<bd){ bd=dd; best=d; } } } return best; }
/* build one phrase: o={sec:'daramad'|'rise'|'owj'|'forud', first, dens 0..1, bars, prev, hi (owj register)} */
function phrase(fc,R,o){
  const g=R.groups, gpb=g.length, u=R.unit, forud=o.sec==='forud';
  // centre: the opening phrase rises from the aqaz toward the shahed; the forud hovers just under its formula
  let c=o.sec==='daramad'?(o.first?Math.round((fc.aqaz+fc.sh)/2):fc.sh) : o.sec==='rise'?fc.sh+2 : o.sec==='owj'?fc.owj : fc.forud[0]-1+(o.hi?7:0);
  if(o.hi&&!forud) c=Math.min(c+5, fc.owj+3);                 // intensity 3: the owj register
  const lo=c-2, hi=c+2;                                        // keep each phrase inside a 5-note window
  if(o.first&&o.prev==null) o=Object.assign({},o,{prev:fc.aqaz+1});
  let cad=[], target;
  if(forud){ const base=o.hi?7:0; cad=fc.forud.slice(0,-1).map(d=>d+base); target=fc.forud[fc.forud.length-1]+base; }
  else target=nearestIst(fc,c,o.alt);
  // how many beat groups the cadence needs (approach + formula + a long final note)
  let bars=Math.max(2,o.bars|0), totG=bars*gpb, cadG=0, cs=0;
  const need=(cad.length+1)*u+Math.max(R.steps/2,2*u);
  const grpLen=i=>g[i%gpb];
  for(;;){ cadG=0; cs=0; while(cs<need&&cadG<totG-1){ cadG++; cs+=grpLen(totG-cadG); } if(totG-cadG>=gpb||bars>=6) break; bars++; totG=bars*gpb; }
  const ev=[]; let s=0, gi=0, prev=o.prev!=null?cl(o.prev,lo-1,hi+1):c, last=null;
  const motG=totG-cadG, dens=cl(fin(o.dens,.6),0,1);
  while(gi<motG){
    // choose a motif: short cells when sparse, avoid running out of the window, sometimes a sequence
    let degs;
    const seqOK=last&&rn()<.22;
    if(seqOK){ const sh=(c>last[0]?1:c<last[0]?-1:(rn()<.5?1:-1)); degs=last.map(d=>d+sh); }
    else {
      const m=wpick(MOTIFS,x=>x.w*(dens<.45?(x.d.length<=3?1.7:.5):dens>.72?(x.d.length>=4?1.5:.8):1)
        *(x.dir>0&&prev>=hi-1?.12:1)*(x.dir<0&&prev<=lo+1?.12:1));
      let first; const r=rn();
      if(Math.abs(fc.sh-prev)===3&&r<.1) first=fc.sh;          // a 4th leap is allowed only onto the shahed
      else first=prev+(r<.7?(rn()<.5?1:-1):r<.9?0:(rn()<.5?2:-2)); // 70% step, 20% repeat, 10% third
      degs=m.d.map(d=>d+first);
    }
    const mx=Math.max(...degs), mn=Math.min(...degs);
    if(mx>hi) degs=degs.map(d=>d-(mx-hi)); else if(mn<lo) degs=degs.map(d=>d+(lo-mn));
    // rhythm: fit the motif to one beat group (two if it has too many notes and room remains)
    const L1=grpLen(gi);
    let n=degs.length, span=1;
    if(n>maxN(L1)){ if(gi+1<motG) span=2; else { degs=degs.slice(0,maxN(L1)); n=degs.length; } }
    let durs;
    if(span===1) durs=cellFor(L1,n);
    else { const n1=Math.ceil(n/2); durs=cellFor(L1,n1).concat(cellFor(grpLen(gi+1),n-n1)); }
    for(let i=0;i<degs.length;i++){ const e={s, deg:degs[i], dur:durs[i], alt:altFor(fc,degs[i],prev)};
      if(durs[i]>=2*u&&rn()<.15) e.orn='grace'; ev.push(e); s+=durs[i]; prev=degs[i]; }
    last=degs; gi+=span;
  }
  // cadence: stepwise approach to the formula / target, then the long final note (tahrir / tremolo)
  const head=cad.length?cad[0]:target, appr=[]; let p=prev;
  while(Math.abs(head-p)>1&&appr.length<2){ p+=Math.sign(head-p); appr.push(p); }
  if(!cad.length&&p===target) appr.push(target+(rn()<.6?1:-1)); // neighbour note into a repeated goal
  let notes=appr.concat(cad);
  while(notes.length&&cs-notes.length*u<Math.max(2*u,R.steps/3)) notes.shift();
  for(const d of notes){ ev.push({s, deg:d, dur:u, alt:altFor(fc,d,prev,!!cad.length)}); s+=u; prev=d; }
  const fd=cs-notes.length*u;
  ev.push({s, deg:target, dur:fd, alt:altFor(fc,target,prev,true), fin:1, orn:'tahrir'}); s+=fd;
  return {ev, len:s, bars:Math.round(s/R.steps), c, sec:o.sec};
}
/* A' — the same phrase with one or two inner notes turned to neighbours (heterophonic variation) */
function vary(ph){ const ev=ph.ev.map(e=>Object.assign({},e)), inner=ev.filter(e=>!e.fin);
  for(let k=0;k<1+(rn()<.5?1:0);k++){ const e=pick(inner); if(e){ e.deg+=rn()<.5?1:-1; e.alt=0; } }
  return {ev, len:ph.len, bars:ph.bars, c:ph.c, sec:ph.sec}; }
/* authored leitmotif -> phrase */
function themePh(th,fc,up){ let s=0, prev=null;
  const ev=th.map(n=>{ const deg=n[0]+(up||0), e={s, deg, dur:n[1], alt:n[2]!=null?n[2]:altFor(fc,deg,prev)}; s+=n[1]; prev=deg; return e; });
  const L=ev[ev.length-1]; L.fin=1; L.orn='tahrir'; return {ev, len:s, bars:0, sec:'theme'}; }
/* heterophony: a second player's looser version — short notes merged into held ones, a few neighbour swaps */
function hetero(ev,minDur,div){ const out=[];
  for(const e of ev){ const last=out[out.length-1];
    if(last&&e.dur<minDur&&!e.fin&&rn()<.75){ last.dur+=e.dur; continue; }
    const x=Object.assign({},e); delete x.orn; if(e.fin) x.orn='tahrir';
    if(!e.fin&&rn()<div){ x.deg+=rn()<.5?1:-1; x.alt=0; } out.push(x); }
  return out; }
const Mel={ fc:mkFC, phrase, vary, theme:themePh, hetero, centsOf, altFor, MOTIFS, CELLS };

/* ============================================================
   LEITMOTIFS — [degree, 16th steps, (moteghayyer 1)] ; each bar sums to the meter's steps
   ============================================================ */
const THEMES={
  title:   [[0,8],[1,4],[2,4],[1,8], [1,4],[2,4],[3,8],[2,4],[1,4], [2,4],[1,4],[0,8],[1,8], [1,6],[0,2],[-1,4],[0,12]],   // homayun, 6/4
  arena:   [[-3,2],[0,2],[0,2],[1,1],[2,1],[1,2],[0,2], [2,3],[3,1],[4,2],[3,2],[2,2],[1,2], [2,2],[3,2],[4,2],[5,3],[4,1],[3,2], [2,2],[1,2],[0,2],[0,6]], // chahargah reng
  boss:    [[0,6],[1,4],[2,4], [3,4],[2,2],[1,4],[0,4], [0,2],[1,2],[3,2],[4,4],[3,4], [2,2],[1,2],[0,2],[-1,4],[0,4]],  // shur 7/8
  lion:    [[0,3],[0,1],[1,2],[2,4],[1,2], [3,3],[2,1],[1,2],[0,6], [3,3],[4,1],[3,2],[2,2],[3,2],[4,2], [3,2],[2,2],[1,2],[0,6]],  // shur reng — the prowl
  thirst:  [[2,4],[4,10,1],[3,2],[4,4,1],[5,4], [4,6,1],[3,2],[2,4],[3,4],[2,8]],                                    // dashti 6/4 — the desert
  azhdaha: [[0,6],[1,2],[2,2],[3,4], [2,2],[1,2],[0,2],[-1,4],[0,4], [0,2],[2,2],[3,2],[4,4],[3,2],[2,2], [1,4],[0,10]], // nava 7/8 — night
  peri:    [[2,2],[3,2],[4,2],[3,2],[2,2],[1,2], [0,2],[-1,1],[0,1],[2,2],[1,6], [2,2],[4,2],[5,2],[4,3],[3,1],[2,2], [1,2],[0,2],[-1,2],[0,6]], // esfahan — the feast
  owlad:   [[3,2],[3,1],[3,1],[4,2],[3,2], [2,2],[1,2],[3,4], [3,1],[4,1],[5,2],[4,2],[3,2], [2,2],[1,2],[1,4]],          // abuata 2/4 — the march
  arzhang: [[0,6],[-1,2],[0,2],[1,4], [2,4],[1,2],[0,4],[-1,4], [0,6],[1,2],[2,2],[3,4], [2,2],[1,2],[0,10]],          // segah 7/8
  whitediv:[[0,4],[1,2],[2,4],[1,4], [3,6],[2,4],[1,4], [0,2],[-1,2],[0,2],[1,4],[0,4], [1,4],[0,10]],                  // homayun 7/8
  victory: [[0,2],[2,2],[4,2],[7,4],[6,1],[5,1], [4,2],[5,2],[4,2],[2,2],[3,2],[4,2], [5,3],[4,1],[3,2],[2,2],[1,2],[2,2], [1,2],[0,2],[-1,2],[0,6]], // mahur
  nowruz:  [[4,2],[4,1],[5,1],[4,2],[2,2],[3,2],[4,2], [5,2],[4,2],[3,2],[2,6], [2,2],[3,2],[4,2],[5,2],[6,2],[7,2], [6,1],[5,1],[4,2],[2,2],[0,6]], // mahur reng
  defeat:  [[4,8,1],[3,4],[2,4],[1,4],[2,4], [1,6],[0,2],[-1,4],[0,12]],                                              // dashti forud lament
  doom:    [[0,8],[1,4],[0,4],[-1,8], [0,4],[1,4],[2,8],[1,4],[0,4], [1,6],[0,2],[-1,4],[0,12]],                        // segah lament
};

/* ============================================================
   SCENES — mode, root (finalis Hz), rhythm, tempo, space, kit, voices and layer rules.
   lead: voices alternating per phrase (javab: call & answer); lead2: lead while the santur plays ostinato;
   echo: heterophonic second voice at every intensity; het: second voice added at intensity 3;
   ost: intensity at which the santur switches to a chaharmezrab ostinato; auto: 'crowd' | 'day'.
   ============================================================ */
const BOSS={space:'arena', kit:'tombak', het:'kam', auto:'crowd', drone:1, dens:.7, minI:1, naq:1};
const SCENES={
  title:  {mode:'homayun', root:293.66, rhy:'pish', bpm:54, space:'hall', kit:'tombak', lead:['ney','santur'], echo:'santur', defI:1, maxI:1, theme:'title', drone:.8, perc:.55, dens:.4, daf:0},
  ludus:  {mode:'chahargah', root:261.63, rhy:'zarbi', bpm:72, space:'hall', kit:'zarb', lead:['santur','santur','tar'], lead2:'tar', het:'kam', ost:2, auto:'day', session:true, drone:.7, dens:.55, daf:0},
  market: {mode:'bayatTork', root:329.63, rhy:'reng', bpm:112, space:'hall', kit:'tombak', lead:['tar','santur'], lead2:'tar', ost:2, defI:1, maxI:2, drone:.5, dens:.6},
  arena:  {mode:'chahargah', root:261.63, rhy:'reng', bpm:132, space:'arena', kit:'tombak', lead:['santur','santur','tar'], lead2:'tar', het:'kam', ost:3, auto:'crowd', theme:'arena', drone:.9, dens:.7},
  boss:            Object.assign({}, BOSS, {mode:'shur', root:293.66, rhy:'seven', bpm:120, lead:['santur','tar'], theme:'boss'}),
  'boss:lion':     Object.assign({}, BOSS, {mode:'shur', root:293.66, rhy:'reng', bpm:126, lead:['tar','santur'], theme:'lion', naq:0}),
  'boss:thirst':   Object.assign({}, BOSS, {mode:'dashti', root:293.66, rhy:'pish', bpm:84, lead:['ney','kam'], echo:'santur', het:null, theme:'thirst', dens:.5, naq:0}),
  'boss:azhdaha':  Object.assign({}, BOSS, {mode:'nava', root:220, rhy:'seven', bpm:112, lead:['santur','kam'], theme:'azhdaha', drone:1.2}),
  'boss:peri':     Object.assign({}, BOSS, {mode:'esfahan', root:261.63, rhy:'reng', bpm:96, lead:['tar','santur'], het:'ney', theme:'peri', naq:0}),
  'boss:owlad':    Object.assign({}, BOSS, {mode:'abuata', root:293.66, rhy:'zarbi', bpm:128, lead:['kam','santur'], het:'santur', theme:'owlad'}),
  'boss:arzhang':  Object.assign({}, BOSS, {mode:'segah', root:318.4, rhy:'seven', bpm:120, lead:['santur','kam'], theme:'arzhang', drone:1.2}),
  'boss:whitediv': Object.assign({}, BOSS, {mode:'homayun', root:246.94, rhy:'seven', bpm:132, lead:['santur','kam'], theme:'whitediv', drone:1.3}),
  victory:{mode:'mahur', root:261.63, rhy:'reng', bpm:138, space:'arena', kit:'tombak', lead:['santur','tar'], lead2:'tar', ost:2, defI:2, theme:'victory', intro:'fanfare', naq:1, drone:.6, dens:.7},
  defeat: {mode:'dashti', root:293.66, rhy:'pish', bpm:50, space:'arena', kit:'tombak', lead:['kam','ney'], defI:0, maxI:1, theme:'defeat', drone:.9, dens:.3, pre:0, daf:0},
  nowruz: {mode:'mahur', root:261.63, rhy:'reng', bpm:144, space:'hall', kit:'tombak', lead:['santur','tar'], lead2:'tar', ost:2, defI:2, theme:'nowruz', intro:'fanfare', naq:1, drone:.5, dens:.75},
  doom:   {mode:'segah', root:318.4, rhy:'pish', bpm:48, space:'hall', kit:'tombak', lead:['ney','kam'], echo:'santur', defI:0, maxI:1, theme:'doom', drone:1, dens:.3, pre:0, daf:0, perc:.5},
};
const SALIAS={ fight:'arena', pit:'arena', games:'arena', hall:'ludus', yard:'ludus', zurkhaneh:'ludus', gate:'market', bazaar:'market',
  menu:'title', ending:'title', festival:'nowruz', finale:'nowruz', lament:'doom', fallen:'doom', win:'victory', lose:'defeat',
  'boss:ghul':'boss:thirst', 'boss:desert':'boss:thirst', 'boss:dragon':'boss:azhdaha', 'boss:witch':'boss:peri', 'boss:sorceress':'boss:peri',
  'boss:olad':'boss:owlad', 'boss:awlad':'boss:owlad', 'boss:div':'boss:whitediv', 'boss:divesepid':'boss:whitediv', 'boss:white':'boss:whitediv',
  'boss:1':'boss:lion', 'boss:2':'boss:thirst', 'boss:3':'boss:azhdaha', 'boss:4':'boss:peri', 'boss:5':'boss:owlad', 'boss:6':'boss:arzhang', 'boss:7':'boss:whitediv' };
function resolveScene(n){ if(n==null) return null; n=String(n); if(n==='off'||n==='none'||n==='silence') return null;
  if(SCENES[n]) return n; if(SALIAS[n]) return SALIAS[n]; if(n.indexOf('boss')===0) return 'boss'; return 'arena'; }

/* ============================================================
   GRAPH
   ============================================================ */
const INS={};           // instrument buses: {in, pan, send}
let FC0=mkFC('shur'), CURVE=null, WAVES={}, DR=null;
const G=v=>{ const g=A.ctx.createGain(); g.gain.value=v; return g; };
const F=(type,f,q)=>{ const b=A.ctx.createBiquadFilter(); b.type=type; b.frequency.value=f; if(q!=null) b.Q.value=q; return b; };
const O=(type,f)=>{ const o=A.ctx.createOscillator(); o.type=type; o.frequency.value=f; return o; };
function PK(f,db,q){ const b=F('peaking',f,q); b.gain.value=db; return b; }
function PAN(v){ const c=A.ctx; if(c.createStereoPanner){ const p=c.createStereoPanner(); p.pan.value=cl(v,-1,1); return p; } return G(1); }
function env(g,t,a,peak,d){ const p=g.gain; p.setValueAtTime(.0001,t); p.linearRampToValueAtTime(Math.max(.0002,fin(peak,.1)),t+a); p.exponentialRampToValueAtTime(.0001,t+a+Math.max(.005,d)); }
function mkIR(sec,tau,pre,f0,f1){ const c=A.ctx, sr=c.sampleRate, len=Math.floor(sr*sec), b=c.createBuffer(2,len,sr), p0=Math.floor(pre*sr);
  const kd=Math.exp(-1/(tau*sr));                 // per-sample decay, applied multiplicatively
  for(let ch=0;ch<2;ch++){ const d=b.getChannelData(ch); let lp=0, a=0, e=1;
    for(let i=p0;i<len;i++){ if(((i-p0)&127)===0) a=Math.exp(-2*Math.PI*(f0*Math.pow(f1/f0,(i-p0)/sr/sec))/sr);   // darker tail
      lp=(1-a)*(rn()*2-1)+a*lp; d[i]=lp*e; e*=kd; } }
  return b; }
function mkIns(name,pan,send,lvl,eq){ const inp=G(lvl); let node=inp; for(const f of (eq||[])){ node.connect(f); node=f; }
  const pn=PAN(pan); node.connect(pn); pn.connect(A.musDry); const sg=G(send); pn.connect(sg); sg.connect(A.musWet); INS[name]={in:inp,pan:pn,send:sg}; }
function wave(fn,n){ const re=new Float32Array(n+1), im=new Float32Array(n+1); for(let k=1;k<=n;k++) im[k]=fn(k); return A.ctx.createPeriodicWave(re,im); }
function build(c){
  A.ctx=c; const sr=c.sampleRate;
  const n=Math.floor(sr*2), b=c.createBuffer(1,n,sr), d=b.getChannelData(0); for(let i=0;i<n;i++) d[i]=rn()*2-1; A.noise=b;
  CURVE=new Float32Array(1024); for(let i=0;i<1024;i++){ const x=i/511.5-1; CURVE[i]=Math.tanh(3*x)/Math.tanh(3); }
  A.vis=G(1); A.vis.connect(c.destination);
  A.master=G(A.vols.mute?0:A.vols.master); A.master.connect(A.vis);
  const glue=c.createDynamicsCompressor(); glue.threshold.value=-18; glue.knee.value=10; glue.ratio.value=3; glue.attack.value=.012; glue.release.value=.22;
  const lim=c.createDynamicsCompressor(); lim.threshold.value=-2.5; lim.knee.value=0; lim.ratio.value=20; lim.attack.value=.002; lim.release.value=.12;
  glue.connect(lim); lim.connect(A.master); A.out=glue;
  // reverb: generated impulse responses — domed hall 2.4 s, open arena 0.9 s
  A.revIn=G(1); A.hallG=G(1); A.arenaG=G(0);
  const ch=c.createConvolver(); ch.buffer=mkIR(2.4,.5,.025,8000,2000);
  const ca=c.createConvolver(); ca.buffer=mkIR(.9,.22,.012,9000,3000);
  A.revIn.connect(A.hallG); A.hallG.connect(ch); A.revIn.connect(A.arenaG); A.arenaG.connect(ca);
  const ro=G(.9); ch.connect(ro); ca.connect(ro); ro.connect(glue);
  A.rev={hall:{g:A.hallG,conv:ch,on:true}, arena:{g:A.arenaG,conv:ca,on:true}, space:'hall', t:0};
  // buses (volume sliders act on dry and wet alike; duck lets big stingers push the music back)
  // (the trims sit the music ~5 dB under the effects so hits and alerts always cut through)
  A.musVol=G(A.vols.music); A.duck=G(1); A.musVol.connect(A.duck); A.duck.connect(glue);
  A.musWetVol=G(A.vols.music); A.duckW=G(1); A.musWetVol.connect(A.duckW); A.duckW.connect(A.revIn);
  A.musDry=G(.55); A.musDry.connect(A.musVol); A.musWet=G(.55); A.musWet.connect(A.musWetVol);
  A.sfxVol=G(A.vols.sfx); A.sfxVol.connect(glue); A.sfxWetVol=G(A.vols.sfx); A.sfxWetVol.connect(A.revIn);
  A.sfxDry=G(.8); A.sfxDry.connect(A.sfxVol); A.sfxWet=G(.8); A.sfxWet.connect(A.sfxWetVol);
  A.ambVol=G(A.vols.sfx*.9); A.ambVol.connect(glue); A.amb=G(1); A.amb.connect(A.ambVol);
  A.mg=A.musDry; A.sg=A.sfxDry;            // legacy names: music / sfx inputs
  // instruments: pan, reverb send, level, colour
  mkIns('san',-.25,.28,1,[F('highpass',95,.7),PK(2600,2.5,1)]);
  mkIns('tar',.22,.22,.95,[F('highpass',120,.7),PK(1100,5,1.3)]);
  mkIns('kam',.3,.35,1,[]);
  mkIns('ney',.1,.35,1,[]);
  mkIns('perc',0,.15,.85,[]);
  mkIns('daf',.15,.15,.6,[]);
  mkIns('naq',-.12,.2,.62,[]);
  mkIns('zang',-.05,.4,.75,[]);
  mkIns('drone',0,.25,1,[]);
  mkIns('brass',.05,.3,.8,[]);
  WAVES.kam=wave(k=>Math.pow(k,-.9)*(k%2?1:.85),24);
  WAVES.ney=wave(k=>[0,1,.32,.12,.07,.035,.02][k]||0,6);
  bakeCommon();
}

/* ============================================================
   STRINGS — Karplus-Strong rendered into AudioBuffers (a DelayNode loop cannot go above ~E4).
   Extended KS: fractional delay (linear interpolation), stretch factor S, loop gain from T60,
   Hann-windowed low-passed noise hammer, pluck-position comb, 3 (santur) / 2 (tar) detuned strings.
   ============================================================ */
const SPEC={
  san:{det:[-2.5,0,2.8], t60:f=>3.2*Math.pow(f/150,-.436), S:f=>f<400?.5:.42, fc:5200, pos:1/7.5, knock:.25, hl:.003},
  tar:{det:[-1.6,1.6], t60:f=>1.25*Math.pow(f/150,-.35), S:()=>.46, fc:7000, pos:.13, knock:.45, hl:.0015},
};
const STR={}; let strN=0, rBudget=2; const STRQ=[];
function renderStr(kind,f){
  const sp=SPEC[kind]; if(!A.ctx||!sp||!(f>30&&f<4000)) return null;
  const sr=SR_S, t60=cl(sp.t60(f),.35,4), len=Math.floor(sr*Math.min(3,.7*t60+.18));
  const bufOut=A.ctx.createBuffer(1,len,sr), out=bufOut.getChannelData(0);          // render straight into the buffer
  const S=sp.S(f), hl=Math.max(8,Math.floor(sp.hl*sr)), a=Math.exp(-2*Math.PI*sp.fc/sr);
  for(const dc of sp.det){
    const fr=f*Math.pow(2,dc/1200), P=sr/fr, g=Math.pow(10,-3/(t60*fr));
    const D=P-S, Nd=Math.max(1,Math.floor(D)), fd=D-Nd, M=Nd+3, buf=new Float32Array(M);
    const ex=new Float32Array(hl); let lp=0;
    for(let i=0;i<hl;i++){ const w=.5-.5*Math.cos(2*Math.PI*i/(hl-1)); lp=(1-a)*(rn()*2-1)*w+a*lp; ex[i]=lp; }
    const pd=Math.max(1,Math.round(sp.pos*P));
    let w=0, prev=0;
    for(let n=0;n<len;n++){
      const x=(n<hl?ex[n]:0)-(n>=pd&&n-pd<hl?ex[n-pd]:0);
      let i1=w-Nd; if(i1<0) i1+=M; let i2=i1-1; if(i2<0) i2+=M;
      const yd=buf[i1]*(1-fd)+buf[i2]*fd, y=x+g*((1-S)*yd+S*prev); prev=yd;
      buf[w]=y; if(++w===M) w=0;
      out[n]+=y+(n<hl?ex[n]*sp.knock:0);
    }
  }
  let pk=0; for(let n=0;n<len;n++){ const v=Math.abs(out[n]); if(v>pk) pk=v; }
  const k=pk>0?.8/pk:0, fade=Math.floor(sr*.05);
  for(let n=0;n<len;n++) out[n]*=k*(n>len-fade?(len-n)/fade:1);
  return bufOut;
}
/* string bank: exact renders are cached (LRU 72). A tick renders at most 2 missing notes; beyond that a
   cached neighbour is resampled for that one stroke and the exact note is queued for idle time. */
function getStr(kind,f,o){ const key=kind+':'+Math.round(f*20), e=STR[key]; if(e){ e.u=++strN; return e.b; }
  if(rBudget<=0){ let best=null, br=9;
    for(const k in STR){ const x=STR[k]; if(x.kind!==kind) continue; const r=Math.abs(Math.log2(f/x.f)); if(r<br){ br=r; best=x; } }
    if(best&&br<.35){ STRQ.unshift([kind,f]); if(o) o.rate=f/best.f; best.u=++strN; return best.b; } }
  rBudget--;
  const b=renderStr(kind,f); if(!b) return null; STR[key]={b,u:++strN,f,kind};
  const ks=Object.keys(STR); if(ks.length>72){ ks.sort((x,y)=>STR[x].u-STR[y].u); for(let i=0;i<ks.length-72;i++) delete STR[ks[i]]; }
  return b; }
/* warm-up in idle time: pre-render the scene's strings and bake percussion, at most ~8 ms per callback */
function warm(){ if((!STRQ.length&&!BAKEQ.length)||A.idleReq) return;
  const step=d=>{ A.idleReq=0; if(!A.ctx) return; const t0=perfNow(); let n=0;
    while((STRQ.length||BAKEQ.length)&&(n<1||(perfNow()-t0<8&&(!d||d.timeRemaining()>4)))){
      if(BAKEQ.length) BAKEQ.shift()(); else { const q=STRQ.shift(); rBudget=1; getStr(q[0],q[1]); } n++; } };
  if(typeof requestIdleCallback==='function') A.idleReq=requestIdleCallback(step,{timeout:400}); else step(null); }
const perfNow=()=>(typeof performance!=='undefined'&&performance.now)?performance.now():Date.now();

/* ============================================================
   BAKED ONE-SHOTS — drum strokes, the zang, claps and the busiest combat/UI sounds are synthesized once
   in JS into AudioBuffers (a few random variants each). Playing one costs 2 nodes instead of ~9, which
   keeps Chrome's audio-graph lock quiet when the arena is busy.
   ============================================================ */
const DSP={
  make:s=>new Float32Array(Math.max(1,Math.ceil(s*SR_S))),
  env:(t,a,d,pk)=>t<a?pk*t/Math.max(a,1e-4):pk*Math.exp(-9.21*(t-a)/Math.max(d,.005)),
  // sine with an exponential pitch drop f0->f1 over max(10 ms, 60% of d), linear attack a, -80 dB over d
  tone(o,f0,f1,d,pk,a,t0){ const sr=SR_S, T=Math.max(.01,d*.6), k=(f1&&f1!==f0)?Math.log(Math.max(1,f1)/f0)/T:0, i0=Math.floor((t0||0)*sr), n=Math.min(o.length,i0+Math.ceil((a+d)*sr)); let ph=0;
    for(let i=i0;i<n;i++){ const t=(i-i0)/sr; ph+=6.2831853*(k?f0*Math.exp(k*Math.min(t,T)):f0)/sr; o[i]+=Math.sin(ph)*DSP.env(t,a,d,pk); } },
  // white noise through an RBJ biquad (lowpass/highpass Q in dB like Web Audio, bandpass Q linear); optional sweep to f2
  noise(o,type,f,q,pk,a,d,t0,f2,clip){ const sr=SR_S, i0=Math.floor((t0||0)*sr), n=Math.min(o.length,i0+Math.ceil((a+d)*sr)); let x1=0,x2=0,y1=0,y2=0,b0,b1,b2,a1,a2;
    const co=fr=>{ fr=Math.min(fr,sr*.45); const w=6.2831853*fr/sr, cs=Math.cos(w), sn=Math.sin(w), Q=type==='bandpass'?q:Math.pow(10,q/20), al=sn/(2*Q), a0=1+al;
      if(type==='lowpass'){ b0=(1-cs)/2/a0; b1=(1-cs)/a0; b2=b0; } else if(type==='highpass'){ b0=(1+cs)/2/a0; b1=-(1+cs)/a0; b2=b0; } else { b0=al/a0; b1=0; b2=-al/a0; }
      a1=-2*cs/a0; a2=(1-al)/a0; };
    co(f);
    for(let i=i0;i<n;i++){ const t=(i-i0)/sr; if(f2&&((i-i0)&15)===0) co(f*Math.pow(f2/f,Math.min(1,t/Math.max(.01,d*.7))));
      const x=rn()*2-1, y=b0*x+b1*x1+b2*x2-a1*y1-a2*y2; x2=x1; x1=x; y2=y1; y1=y;
      o[i]+=(clip?Math.tanh(3*y)/.995:y)*DSP.env(t,a,d,pk); } },
  buf(o){ const b=A.ctx.createBuffer(1,o.length,SR_S); b.getChannelData(0).set(o); return b; },
};
const BAKED={}, BAKEQ=[];
function baked(key,nv,maker){ let v=BAKED[key]; if(!v||!v.length){ v=BAKED[key]=[]; for(let i=0;i<nv;i++) v.push(DSP.buf(maker())); } return pick(v); }
function bakeLater(key,nv,maker){ if(BAKED[key]) return; BAKED[key]=[]; for(let i=0;i<nv;i++) BAKEQ.push(()=>{ BAKED[key].push(DSP.buf(maker())); }); }
function playBuf(b,t,vel,dst,rate){ const c=A.ctx, s=c.createBufferSource(); s.buffer=b; if(rate&&rate!==1) s.playbackRate.value=rate;
  const g=c.createGain(); g.gain.value=cl(fin(vel,.5),0,2); s.connect(g); g.connect(dst); s.start(Math.max(t,c.currentTime)); return s; }
function ringsD(o,pk,t0){ DSP.noise(o,'highpass',7000,.7,pk*.7,.001,.18,t0); DSP.noise(o,'bandpass',rr(6000,6600),5,pk,.001,.14,t0); }   // daf jingles
function bakeStroke(kit,st){ const Z=kit==='zarb', N=kit==='naq', o=DSP.make(kit==='daf'?.62:Z?.62:.45);
  if(kit==='daf'){ if(st==='D'){ DSP.tone(o,96*rr(.97,1.03),56,.5,.9,.004); DSP.noise(o,'lowpass',320,.7,.5,.001,.04); ringsD(o,.3); }
    else if(st==='K'){ DSP.noise(o,'bandpass',1700,1.2,.55,.001,.05); ringsD(o,.3); } else ringsD(o,.55); return o; }
  switch(st){
    case 'T': { const f0=(Z?122:N?165:148)*rr(.98,1.02), f1=Z?54:N?96:64, d=Z?.55:N?.3:.36;          // tom / bam: body, skin overtone, palm thump
      DSP.tone(o,f0,f1,d,1,.003); DSP.tone(o,f0*1.58,f0*1.2,d*.22,.22,.002); DSP.noise(o,'lowpass',Z?420:N?900:600,.7,N?.6:.45,.001,.03); break; }
    case 'B': DSP.noise(o,'bandpass',Z?2100:N?1500:2800,1.3,.6,.001,.06); DSP.tone(o,Z?560:N?330:720,Z?520:N?300:680,.05,.22,.001); break;  // bak / zir
    case 'M': DSP.tone(o,Z?250:290,Z?175:205,.13,.5,.002); DSP.noise(o,'bandpass',1100,1,.3,.001,.04); break;                          // meyaneh
    case 'P': DSP.noise(o,'highpass',3500,.7,.6,.001,.018); DSP.noise(o,'bandpass',1800,2,.3,.001,.03); break;                         // pelang
  }
  return o; }
const ZP=[[.5,.12,2.8],[1,1,2.4],[1.003,.5,2.4],[1.19,.4,1.7],[1.5,.3,1.3],[2,.45,1.1],[2.01,.2,1.1],[2.66,.25,.8],[3.42,.16,.55],[4.2,.1,.4]];
function bakeZang(){ const f0=rr(600,650), o=DSP.make(2.85); for(const [r,am,d] of ZP) DSP.tone(o,f0*r,0,d,am*.22,.002); DSP.noise(o,'highpass',3000,.7,.3,.001,.012); return o; }
function bakeClap(){ const o=DSP.make(.07); for(let i=0;i<3;i++) DSP.noise(o,'bandpass',rr(1100,1800),1.2,.035,.001,.006,i*.007); return o; }
/* frequent sfx, baked at nominal pitch; played with ±8% rate and ±15% gain */
const SFXB={
  hit(){ const o=DSP.make(.2); DSP.noise(o,'highpass',5000,.7,.35,.001,.004); DSP.tone(o,140,55,.14,.8,.002); DSP.noise(o,'lowpass',700,.8,.45,.001,.1); DSP.noise(o,'bandpass',1200,1,.3,.001,.03); return o; },
  clang(){ const o=DSP.make(.65); DSP.noise(o,'highpass',5000,.7,.45,.001,.003); DSP.tone(o,1240,0,.6,.16,.001); DSP.tone(o,1747,0,.45,.11,.001);
    DSP.tone(o,2760,0,.3,.06,.001); DSP.noise(o,'bandpass',4200,2,.22,.001,.07); DSP.tone(o,220,140,.08,.2,.001); return o; },
  block(){ const o=DSP.make(.2); DSP.noise(o,'bandpass',400,2,.6,.001,.06); DSP.tone(o,180,120,.08,.5,.001); DSP.tone(o,2100,0,.15,.06,.001); return o; },
  thud(){ const o=DSP.make(.26); DSP.tone(o,110,48,.22,.8,.002); DSP.noise(o,'lowpass',300,.7,.35,.001,.12); return o; },
  whoosh(){ const o=DSP.make(.22); DSP.noise(o,'bandpass',500,1.2,.4,.02,rr(.13,.2),0,2600); return o; },
  click(){ const o=DSP.make(.05); DSP.noise(o,'bandpass',2300,3,.14,.001,.022); DSP.tone(o,950,900,.02,.045,.001); return o; },
  crack(){ const o=DSP.make(.03); DSP.noise(o,'bandpass',1800,8,.5,.001,.02,0,0,true); return o; },
};
function sfxB(name,t,d,g,p){ return playBuf(baked('sfx:'+name,4,SFXB[name]),t,g,d,p); }
function bakeCommon(){ for(const n in SFXB) bakeLater('sfx:'+n,4,SFXB[n]); bakeLater('zang',2,bakeZang); bakeLater('clap',3,bakeClap); }

/* ---------- voice bookkeeping ---------- */
const VM=[], VS=[], LAST={};
function cullM(now){ for(let i=VM.length-1;i>=0;i--) if(VM[i].end<now) VM.splice(i,1);
  while(VM.length>MAXM){ const v=VM.shift(); try{ v.g.gain.cancelScheduledValues(now); v.g.gain.setTargetAtTime(0,now,.02); v.s.stop(now+.15); }catch(e){} } }
function busyS(now){ for(let i=VS.length-1;i>=0;i--) if(VS[i]<now) VS.splice(i,1); return VS.length; }

/* ---------- plucked strings ---------- */
function pluck(k,t,f,vel,o){ o=o||{}; const c=A.ctx; if(!c) return;
  f=fin(f,0); if(!(f>20)) return; while(f<140) f*=2; while(f>1900) f/=2;
  const go={}, b=getStr(k,f,go); if(!b) return;
  const s=c.createBufferSource(); s.buffer=b; t=Math.max(t,c.currentTime);
  let rate=go.rate||1; if(A.warpC) rate*=Math.pow(2,rr(-A.warpC,A.warpC)/1200);
  if(k==='tar'){ s.playbackRate.setValueAtTime(rate*1.006,t); s.playbackRate.setTargetAtTime(rate,t+.004,.025); }   // plectrum twang
  else if(rate!==1) s.playbackRate.value=rate;
  const g=c.createGain(); g.gain.setValueAtTime(cl(fin(vel,.5),0,1.5),t);
  s.connect(g); g.connect(o.dst||INS[k].in);
  const end=t+b.duration/rate; s.start(t); s.stop(end+.05);
  if(!o.dst){ // a re-struck course restarts: fade the previous stroke of the same pitch
    const key=k+(f|0), L=LAST[key];
    if(L&&L.end>t){ L.g.gain.setTargetAtTime(0,t+.012,o.trem?.03:.09); try{ L.s.stop(t+.45); }catch(e){} }
    LAST[key]={s,g,end}; VM.push({s,g,end}); if(VM.length>MAXM) cullM(c.currentTime); }
}
function trem(k,t,f,vel,dur,dst){ const rate=rr(13,16), n=Math.max(2,Math.floor(dur*rate));  // alternating-wrist tremolo
  for(let i=0;i<n;i++){ const x=i/(n-1); pluck(k,t+i/rate,f,vel*(.5+.38*Math.sin(Math.PI*Math.min(1,x*1.25)))*(i%2?.86:1),{dst,trem:1}); } }

/* ---------- sustained mono voices: kamancheh, ney, sorna ---------- */
const MV={};
function lfoTo(param,rate,depth,t0,t1){ const l=O('sine',rate), g=G(depth); l.connect(g); g.connect(param); l.start(t0||0); if(t1) l.stop(t1); return g; }
function mkKam(){ const c=A.ctx, o=c.createOscillator(); o.setPeriodicWave(WAVES.kam); o.frequency.value=220;
  const vg=lfoTo(o.detune,5.5,0), wg=lfoTo(o.detune,.9,0), sum=G(1);
  for(const [f,q,gv] of [[480,3,1],[1450,5,.6],[3100,6,.35]]){ const b=F('bandpass',f,q), bg=G(gv*2.4); o.connect(b); b.connect(bg); bg.connect(sum); }
  const nz=c.createBufferSource(); nz.buffer=A.noise; nz.loop=true; const nb=F('bandpass',3000,1.2), ng=G(.035); nz.connect(nb); nb.connect(ng); ng.connect(sum);  // bow noise
  const lp=F('lowpass',5000,.7), amp=G(0); sum.connect(lp); lp.connect(amp); amp.connect(INS.kam.in);
  o.start(); nz.start(); return {o,vg,wg,amp,vib:18,end:0}; }
function mkNey(){ const c=A.ctx, o=c.createOscillator(); o.setPeriodicWave(WAVES.ney); o.frequency.value=392;
  const vg=lfoTo(o.detune,4.8,0), wg=lfoTo(o.detune,.8,0), sum=G(1); o.connect(sum);
  const nz=c.createBufferSource(); nz.buffer=A.noise; nz.loop=true;
  const nb=F('bandpass',400,2.2), breath=G(1.6); nz.connect(nb); nb.connect(breath); breath.connect(sum);    // breath around the pitch
  const hs=F('highpass',2600,.7), hg=G(.07); nz.connect(hs); hs.connect(hg); hg.connect(sum);                 // air hiss
  const lp=F('lowpass',4200,.7), amp=G(0); sum.connect(lp); lp.connect(amp); amp.connect(INS.ney.in);
  o.start(); nz.start(); return {o,vg,wg,amp,nb,breath,bLvl:1.6,vib:12,end:0}; }
function mkSorna(){ const c=A.ctx, o=O('sawtooth',294), sh=c.createWaveShaper(); sh.curve=CURVE;
  const vg=lfoTo(o.detune,6.2,0), wg=lfoTo(o.detune,.7,0);
  const bp=F('bandpass',1250,1.2), pk=PK(2900,4,1.5), amp=G(0); o.connect(sh); sh.connect(bp); bp.connect(pk); pk.connect(amp); amp.connect(INS.brass.in);
  o.start(); return {o,vg,wg,amp,vib:25,end:0}; }
function monoV(v){ if(!MV[v]) MV[v]=v==='kam'?mkKam():v==='ney'?mkNey():mkSorna(); return MV[v]; }
function stepUp(fc,deg,alt){ return cl(centsOf(fc,deg+1,0)-centsOf(fc,deg,alt),80,300); }
/* tahrir: 2-5 tekyeh flicks (up to one scale step, 60 ms each) or the vibrato-like variant */
function tahrir(V,t0,span,up){ const d=V.o.detune; let t=t0;
  if(rn()<.3){ const dep=rr(60,90), n=Math.floor(Math.min(span,.4)*14); d.setValueAtTime(0,t);
    for(let i=0;i<n;i++){ t+=1/14; d.linearRampToValueAtTime(i%2?-dep*.35:dep,t); } d.linearRampToValueAtTime(0,t+.05); return; }
  const N=2+Math.floor(rn()*4), short=rn()<.5; d.setValueAtTime(0,t);
  for(let i=0;i<N&&t+.06<t0+span;i++){ d.linearRampToValueAtTime(up,t+.02); d.setValueAtTime(up,t+.035); d.linearRampToValueAtTime(0,t+.06);
    t+=.06+(short?rr(.03,.05):rr(.07,.13)); d.setValueAtTime(0,t); } }
function mono(v,t,f,dur,vel,e){ const V=monoV(v); if(!V) return; const c=A.ctx; t=Math.max(t,c.currentTime);
  f=fin(f,0); if(!(f>20)) return; if(v==='ney') while(f<250) f*=2; if(v==='kam') while(f<175) f*=2; while(f>1500) f/=2;
  const a=V.amp.gain, fr=V.o.frequency, peak=cl(fin(vel,.2),0,.6);
  if(V.end>t-.02){ fr.setTargetAtTime(f,t,.018); a.setTargetAtTime(peak*.8,t,.015); a.setTargetAtTime(peak,t+.05,.04); }   // legato: glide + bow change
  else { fr.setValueAtTime(f,t); a.setTargetAtTime(peak,t,v==='ney'?.045:.03);
    if(V.breath){ V.breath.gain.setValueAtTime(V.bLvl*2.4,t); V.breath.gain.setTargetAtTime(V.bLvl,t+.03,.07); } }             // ney 'chiff'
  if(V.nb) V.nb.frequency.setTargetAtTime(f,t,.02);
  V.vg.gain.setValueAtTime(0,t); V.vg.gain.linearRampToValueAtTime(V.vib,t+Math.min(.3,dur*.6));   // delayed vibrato
  V.wg.gain.setTargetAtTime(A.warpC*.8,t,.1);
  if(e&&e.fin&&dur>.35) tahrir(V,t+Math.min(dur*.3,.35),dur*.6,stepUp(e.fc||P.fc||FC0,e.deg,e.alt));
  if(e&&e.leg) V.end=t+dur+.05; else { a.setTargetAtTime(0,t+dur,.06); V.end=t+dur; }
}
function releaseMono(t){ for(const k in MV){ const V=MV[k]; try{ V.amp.gain.cancelScheduledValues(t); V.amp.gain.setTargetAtTime(0,t,.08);
  V.o.detune.cancelScheduledValues(t); V.o.detune.setValueAtTime(0,t); }catch(e){} V.end=0; } }

/* ---------- percussion ---------- */
function tone(t,type,f0,f1,d,peak,a,dst){ const o=A.ctx.createOscillator(); o.type=type; o.frequency.setValueAtTime(f0,t);
  if(f1&&f1!==f0) o.frequency.exponentialRampToValueAtTime(Math.max(1,f1),t+Math.max(.01,d*.6));
  const g=A.ctx.createGain(); env(g,t,a,peak,d); o.connect(g); g.connect(dst); o.start(t); o.stop(t+a+d+.03); return o; }
function nz(t,d,type,f,q,peak,dst,rate,a){ const c=A.ctx, s=c.createBufferSource(); s.buffer=A.noise; if(rate) s.playbackRate.value=rate;
  const b=c.createBiquadFilter(); b.type=type; b.frequency.value=f; b.Q.value=q; const g=c.createGain(); env(g,t,a||.001,peak,d);
  s.connect(b); b.connect(g); g.connect(dst); const use=d*(rate||1);
  if(use>A.noise.duration-.2){ s.loop=true; s.start(t); } else s.start(t,rn()*(A.noise.duration-use-.1));
  s.stop(t+(a||.001)+d+.05); return b; }
/* zarb / tombak / naqqareh / daf strokes (baked, see bakeStroke): T tom, B bak, M meyaneh, P pelang; daf D K S */
function drum(kit,st,t,vel,dst){ const c=A.ctx; t=Math.max(t,c.currentTime); vel=cl(fin(vel,.5)*rr(.9,1.07),0,1.4);
  if(!/^[TBMPDKS]$/.test(st)) return;
  dst=dst||INS[kit==='daf'?'daf':kit==='naq'?'naq':'perc'].in;
  playBuf(baked(kit+st,3,()=>bakeStroke(kit,st)),t,vel,dst,rr(.985,1.015)); }
function bakeKit(kit){ for(const st of (kit==='daf'?'DKS':kit==='naq'?'TB':'TBMP')) bakeLater(kit+st,3,()=>bakeStroke(kit,st)); }
function riz(t,L,kit,v0,v1,dst){ const n=Math.max(4,Math.floor(L*18));   // nine-finger roll, crescendo
  if(A.onNote&&!dst) A.onNote('riz',0,t,L,null);
  for(let i=0;i<n;i++){ const x=i/(n-1); drum(kit,i%2?'B':'M',t+x*L,v0+(v1-v0)*Math.pow(x,1.5),dst); } }
function zang(t,vel,dst){ const f0=rr(600,650); if(A.onNote&&!dst) A.onNote('zang',f0,t,2.4,null);   // the Morshed's bell
  dst=dst||INS.zang.in; t=Math.max(t,A.ctx.currentTime);
  const v=BAKED.zang; if(v&&v.length){ playBuf(pick(v),t,vel,dst,rr(.985,1.015)); return; }
  bakeLater('zang',2,bakeZang);                              // live partials until the baked bell is ready
  for(const [r,am,d] of ZP) tone(t,'sine',f0*r,f0*r,d,vel*am*.22,.002,dst);
  nz(t,.012,'highpass',3000,.7,vel*.3,dst); }
function karna(t,f,dur,vel,dst){ const c=A.ctx, lp=F('lowpass',250,2), g=c.createGain();     // long brass horn
  lp.frequency.setValueAtTime(250,t); lp.frequency.linearRampToValueAtTime(2200,t+.12); lp.frequency.setTargetAtTime(1300,t+.15,.3);
  g.gain.setValueAtTime(.0001,t); g.gain.linearRampToValueAtTime(vel,t+.09); g.gain.setTargetAtTime(vel*.8,t+.12,.2); g.gain.setTargetAtTime(.0001,t+dur,.12);
  for(const dc of [-6,5]){ const o=O('sawtooth',f); o.detune.value=dc; o.frequency.setValueAtTime(f*.97,t); o.frequency.linearRampToValueAtTime(f,t+.08);
    o.connect(lp); o.start(t); o.stop(t+dur+.9); }
  lp.connect(g); g.connect(dst); }
function sornaLine(t,notes,vel,dst){ const c=A.ctx, o=O('sawtooth',notes[0][0]), sh=c.createWaveShaper(); sh.curve=CURVE;  // double-reed call
  const bp=F('bandpass',1250,1.2), pk=PK(2900,4,1.5), g=c.createGain(), vib=O('sine',6.2), vg=G(0); vib.connect(vg); vg.connect(o.detune);
  let x=t; g.gain.setValueAtTime(.0001,t); g.gain.linearRampToValueAtTime(vel,t+.05);
  for(const [f,d] of notes){ o.frequency.setTargetAtTime(f,x,.012); x+=d; }
  vg.gain.setValueAtTime(0,t); vg.gain.setValueAtTime(0,x-notes[notes.length-1][1]); vg.gain.linearRampToValueAtTime(28,x-.1);
  g.gain.setValueAtTime(vel,x-.06); g.gain.setTargetAtTime(.0001,x,.07);
  o.connect(sh); sh.connect(bp); bp.connect(pk); pk.connect(g); g.connect(dst); o.start(t); vib.start(t); o.stop(x+.6); vib.stop(x+.6); }

/* ---------- drone (low tanbur-like pedal on the finalis) and the sorna drone for final boss phases ---------- */
function droneSet(level,t){ const c=A.ctx;
  if(!DR){ if(!level) return; DR={o1:O('sawtooth',110),o2:O('sawtooth',110),sub:O('sine',55),lp:F('lowpass',380,.8),g:G(0)};
    DR.o2.detune.value=7; const sg=G(.7); DR.o1.connect(DR.lp); DR.o2.connect(DR.lp); DR.sub.connect(sg); sg.connect(DR.g);
    lfoTo(DR.lp.frequency,.07,110); DR.lp.connect(DR.g); DR.g.connect(INS.drone.in); DR.o1.start(); DR.o2.start(); DR.sub.start(); }
  const f=fin(P.root,261.63)/2; for(const o of [DR.o1,DR.o2]) o.frequency.setTargetAtTime(f,t,.25); DR.sub.frequency.setTargetAtTime(f/2,t,.25);
  DR.g.gain.setTargetAtTime(cl(fin(level,0),0,1.5)*.05,t,.6); }
function sornaDrone(on,t){ if(!on&&!MV.sorna) return; const V=monoV('sorna'); if(on===V.droneOn) return; V.droneOn=on;
  if(on){ V.o.frequency.setTargetAtTime(fin(P.root,261.63),t,.1); V.vg.gain.setTargetAtTime(14,t,.3); V.amp.gain.setTargetAtTime(.055,t,.4); }
  else V.amp.gain.setTargetAtTime(0,t,.3); }

/* ============================================================
   PLAYER — lookahead scheduler on a 16th grid
   ============================================================ */
const VEL={santur:.55,tar:.6,kam:.2,ney:.2,sorna:.1};
const P={ sc:null, key:null, fc:FC0, base:FC0, root:261.63, step:0, pos0:0, nextT:0, sd:.12, q:[], busy:0, restB:0, bar:0,
  pi:0, lead:0, I:0, Iman:null, phase:1, fill:false, burstFill:false, drumsOn:true, melOK:true, hold:0, cur:null, prev:null, mem:{}, sess:{ph:'off'}, ostI:0 };
function mhz(deg,alt,fc){ return fin(P.root,261.63)*Math.pow(2,centsOf(fc||P.fc||FC0,deg,alt)/1200); }
function sessInfo(){ const s=(typeof S!=='undefined')?S:null;
  if(!s||!s.staff) return {on:false,p:0,sp:0,day:0,paused:true,lvl:1,t:0,DAY:24000};
  const m=s.staff.morshed||{}, DAY=(typeof B!=='undefined'&&B.DAY_MS)||24000, rt=(typeof RT!=='undefined')?RT:{};
  return {on:!!m.hired, p:cl(fin(s.t,0)/DAY,0,1), sp:fin(s.speed,0), day:s.day|0, paused:!s.speed||!!rt.modal||!!rt.mustAnswer||rt.mode!=='ludus',
    lvl:fin(m.lvl,1), t:fin(s.t,0), DAY, humble:!!(s.flags&&s.flags.humbleName)}; }
/* the Morshed's bout: 72 bpm at dawn rising exponentially to double by dusk (compressed curve, clamped, at 2x/3x) */
function sessBpm(si){ const base=72+(si.lvl-1)*4+(si.humble?1:0), top=Math.min(160,base*(si.sp>=3?1.6:si.sp>=2?1.8:2));
  return base*Math.pow(top/base,si.p); }
function barSec(){ return RHY[P.sc.rhy].steps*P.sd; }
function stepDur(){ const sc=P.sc; let bpm=sc.bpm;
  if(sc.session){ const si=sessInfo(); bpm=si.on?sessBpm(si):80; } else if(P.I>=3) bpm*=1.08;
  if(P.phase>=3) bpm*=1.15;
  bpm=cl(fin(bpm,96),30,190); A.tempo=bpm; return 60/bpm/4; }
function calcI(){ const sc=P.sc; let I;
  if(P.Iman!=null) I=P.Iman;
  else if(sc.auto==='crowd'){ const v=fin(Crowd.level,0); I=v<.25?1:v<.36?2:3; }
  else if(sc.auto==='day'){ const si=sessInfo(); I=!si.on?0:si.p<.34?1:si.p<.67?2:3; }
  else I=sc.defI|0;
  if(P.phase>=2) I=Math.max(I,2); if(P.phase>=3) I=3;
  return cl(I,sc.minI||0,sc.maxI!=null?sc.maxI:3); }

function startScene(key,o){ const c=A.ctx, now=c.currentTime;
  releaseMono(now); P.q=[]; sornaDrone(false,now);
  if(!key){ P.sc=null; P.key=null; droneSet(0,now); return; }
  const sc=SCENES[key]; P.sc=sc; P.key=key; A.scene=key;
  P.base=mkFC(sc.mode); P.fc=P.base; P.root=sc.root; FC0=P.base;
  Object.assign(P,{step:0,pos0:0,bar:0,busy:0,pi:0,lead:0,prev:null,cur:null,mem:{},fill:false,burstFill:false,drumsOn:true,melOK:true,
    Iman:null,phase:1,hold:sc.intro==='fanfare'?2:0,restB:sc.intro==='fanfare'?2:(sc.pre!=null?sc.pre:1),sess:{ph:'off'}});
  A.warpC=0; P.I=calcI(); A.intensity=P.I; P.sd=stepDur();
  P.nextT=now+.08+fin(o&&o.delay,0);
  setSpace(sc.space==='arena'?'arena':'hall',now);
  droneSet(sc.drone||0,now);
  bakeKit(sc.kit||'tombak'); if(sc.daf!==0) bakeKit('daf'); if(sc.naq||sc.intro) bakeKit('naq');
  STRQ.length=0; const kinds=['san'].concat(sc.lead.indexOf('tar')>=0||sc.lead2==='tar'?['tar']:[]);
  for(let d=-3;d<=12;d++) for(const k of kinds){ STRQ.push([k,mhz(d,0)]); if(P.base.mot&&P.base.mot[((d%7)+7)%7]) STRQ.push([k,mhz(d,1)]); }
  if(sc.intro==='fanfare') fanfare(P.nextT,true);
}
/* reverb space: crossfade hall <-> arena, then unplug the idle convolver so only one runs */
function setSpace(sp,now){ const R=A.rev; if(!R) return;
  for(const k of ['hall','arena']){ const r=R[k]; if(!r.on){ try{ r.g.connect(r.conv); r.on=true; }catch(e){} } r.g.gain.setTargetAtTime(k===sp?1:0,now,.4); }
  R.space=sp; R.t=now; }
function idleSpace(now){ const R=A.rev; if(!R||!R.t||now<R.t+3) return; R.t=0;
  const r=R[R.space==='arena'?'hall':'arena']; if(r.on){ try{ r.g.disconnect(); r.on=false; }catch(e){} } }
function sessStep(t,now){ const ss=P.sess, si=sessInfo();
  if(!si.on){ ss.ph='off'; P.drumsOn=false; P.melOK=true; return; }
  if(ss.ph==='off'){ ss.ph='play'; ss.day=si.day; P.drumsOn=true; P.melOK=true; }
  if(ss.ph==='play'){ P.drumsOn=true;
    if(si.day!==ss.day){ zang(t,.8); endBout(t,si.day); return; }            // the day turned without our roll
    if(!si.paused&&si.sp>0){ const endAt=now+(si.DAY-si.t)/si.sp/1000;
      if(endAt-t<=1.2){ const L=Math.max(.35,endAt-t); riz(t,L,'zarb',.12,.95); drum('zarb','T',t+L,1); zang(t+L,.9); endBout(t+L,si.day); } }
  } else if(ss.ph==='rest'){ P.drumsOn=false;
    if(t>=ss.until&&(si.day!==ss.rollDay||t>ss.until+8*barSec())){            // dawn: zang, then a new bout from the top
      ss.ph='play'; ss.day=si.day; zang(t,.75); P.pos0=P.step; P.q=[]; P.busy=P.step; P.restB=1; P.drumsOn=true; P.melOK=true; } }
}
function endBout(tEnd,day){ const ss=P.sess; ss.ph='rest'; ss.rollDay=day; ss.until=tEnd+barSec(); P.q=[]; P.busy=0; P.melOK=false; P.drumsOn=false; }
function onBar(t){ const sc=P.sc; P.bar++;
  P.I=calcI(); A.intensity=P.I;
  if(P.hold>0){ P.hold--; P.drumsOn=false; } else if(!sc.session) P.drumsOn=true;
  P.fill=(P.I>=3&&P.bar%2===0)||P.burstFill||(P.phase>=2&&P.bar%4===0); P.burstFill=false;
  if(sc.naq&&P.phase>=3) sornaDrone(true,t);
  if(P.melOK&&P.step>=P.busy){ if(P.restB>0) P.restB--; else startPhrase(); }
}
function restBars(I){ const bs=barSec(), sec=I===0?rr(2,4.5):I===1?rr(.5,2):I===2?rr(0,1):(rn()<.7?0:bs); return Math.round(sec/bs); }
function startPhrase(){ const sc=P.sc, R=RHY[sc.rhy], I=P.I;
  const dens=cl((sc.dens||.6)*(I===0?.75:I>=2?1.2:1),.2,1);
  let sec, th=null;
  const pos=P.pi%6;
  if(pos===0&&!sc.theme){ const gs=MODES[sc.mode].gus; P.fc=(gs&&P.pi>0&&rn()<.4)?mkFC(sc.mode,pick(gs)):P.base; }   // a gusheh for this cycle, forud home
  if(sc.session){ const p=sessInfo().p; sec=p<.3?'daramad':p<.55?'rise':p<.85?'owj':'forud'; }   // the bout's form follows the day
  else { const cyc=sc.theme?['T','daramad','rise','T','owj','forud']:['daramad','daramad','rise','owj','owj','forud']; sec=cyc[pos]; if(sec==='T') th=THEMES[sc.theme]; }
  let ph, fc=P.fc;
  if(th){ fc=P.base; ph=themePh(th,fc,(I>=3&&pos===3)?7:0); }                    // the second statement climbs to the owj
  else if(!sc.session&&(pos===1||pos===4)&&P.mem[pos-1]) ph=vary(P.mem[pos-1]); // A A'
  else { const bs=barSec(); ph=phrase(fc,R,{sec,first:pos===0,dens,bars:cl(Math.round(rr(4,8)/bs),2,4),prev:P.prev,hi:I>=3}); P.mem[pos]=ph; }
  P.pi++;
  const ostOn=sc.ost&&I>=sc.ost;
  let lv=sc.lead[P.lead++%sc.lead.length]; if(ostOn&&lv==='santur') lv=sc.lead2||'tar';
  const t0=P.step;
  pushEv(ph.ev,lv,t0,{fc,lead:1,vel:VEL[lv]});
  const hv=(I>=3&&sc.het)||sc.echo;
  if(hv&&hv!==lv){ const plk=hv==='santur'||hv==='tar'; pushEv(hetero(ph.ev,2*R.unit,.15),hv,t0,{fc,lag:plk?.03:.04,vel:VEL[hv]*(plk?.62:.8),het:1}); }
  P.busy=t0+ph.len; P.prev=ph.ev[ph.ev.length-1].deg; P.restB=restBars(I);
}
function pushEv(ev,v,t0,o){ const R=RHY[P.sc.rhy], sus=v==='kam'||v==='ney'||v==='sorna';
  for(let i=0;i<ev.length;i++){ const e=ev[i], nx=ev[i+1];
    P.q.push({at:t0+e.s, v, deg:e.deg, dur:e.dur, alt:e.alt, fin:e.fin, orn:e.orn, fc:o.fc, lead:o.lead, lag:(o.lag||0)*(o.het?rr(.6,1.4):1),
      vel:o.vel*(e.s%R.steps===0?1.12:1)*rr(.9,1.05), leg:sus&&nx&&nx.s===e.s+e.dur}); }
  P.q.sort((a,b)=>a.at-b.at); }
function playEv(e,t){ const f=mhz(e.deg,e.alt,e.fc), dur=e.dur*P.sd;
  if(e.lead) P.cur=e.deg;
  if(A.onNote) A.onNote(e.v,f,t,dur,e);                  // debug/test tap
  if(e.v==='santur'||e.v==='tar'){ const k=e.v==='santur'?'san':'tar';
    t+=rr(0,.008);
    if(e.orn==='grace'&&rn()<.8){ pluck(k,t,mhz(e.deg+1,0,e.fc),e.vel*.42); pluck(k,t+.05,f,e.vel); }   // tekyeh grace
    else if(e.fin&&dur>.5) trem(k,t,f,e.vel,Math.min(dur*.8,1.8));                                    // tremolo on long final notes
    else pluck(k,t,f,e.vel);
  } else mono(e.v,t,f,dur,e.vel,e);
}
function drums(R,pos,t){ const sc=P.sc, I=P.I; if(!P.drumsOn) return;
  const pv=sc.perc!=null?sc.perc:1, kit=sc.kit||'tombak';
  if(sc.session||I>=1){ const ch=(P.fill?R.fill:R.zarb)[pos];
    if(ch&&ch!=='.'){ const up=ch.toUpperCase(), lowv=ch!==up;
      if(up==='R'){ for(let k=0;k<3;k++) drum(kit,k%2?'B':'M',t+k*P.sd/3,(.3+.18*k)*pv); }
      else drum(kit,up,t,({T:1,B:.8,M:.55,P:.6}[up]||.6)*(lowv?.55:1)*(pos===0?1.1:1)*pv); } }
  if(I>=2&&sc.daf!==0){ const ch=(I>=3?R.dafX:R.daf)[pos]; if(ch&&ch!=='.') drum('daf',ch,t,({D:1,K:.6,S:.5}[ch]||.5)*pv*.9); }
  if(sc.naq&&I>=2&&R.beats.indexOf(pos)>=0) drum('naq',pos===0?'T':'B',t,(pos===0?.85:.55)*pv);
  if(sc.space==='arena'&&I>=3&&!sc.intro&&fin(Crowd.level,0)>.3&&R.beats.indexOf(pos)>=0) Crowd.clap(t);
}
function ost(R,pos,t){ const sc=P.sc; if(!sc.ost||P.I<sc.ost||!P.melOK||!P.drumsOn||!R.ost) return;
  const ch=R.ost[pos]; if(!ch||ch==='.') return;
  if(ch==='A') pluck('san',t,mhz(0,0,P.base),.2*rr(.9,1.1));                                        // paye: the pedal
  else { let d=P.cur!=null?P.cur:P.fc.sh+[0,1,0,-1][(P.ostI++)%4]; if(d<1) d+=7; pluck('san',t,mhz(d,0),.3*rr(.9,1.1)); } } // vakhan
function melody(t){ while(P.q.length&&P.q[0].at<=P.step){ const e=P.q.shift(); if(e.at===P.step) playEv(e,t+(e.lag||0)); } }
function schedStep(t,now){ const sc=P.sc, R=RHY[sc.rhy];
  if(sc.session) sessStep(t,now);
  P.sd=stepDur();
  const pos=((P.step-P.pos0)%R.steps+R.steps)%R.steps;
  if(pos===0) onBar(t);
  drums(R,pos,t); ost(R,pos,t); melody(t);
}
function tick(horizon,nowO){ const c=A.ctx; if(!c||!P.sc||A.hidden) return;
  const now=nowO!=null?nowO:c.currentTime;          // nowO: simulated clock for offline tests
  if(A.vols.mute){ P.nextT=now+.05; return; }
  rBudget=2; warm();
  if(P.nextT<now-.1) P.nextT=now+.05;                  // fell behind (throttled tab, long frame): skip ahead, never burst
  const H=horizon!=null?horizon:now+LOOK; let n=0;
  while(P.nextT<H&&n++<4096){ try{ schedStep(P.nextT,now); }catch(e){ if(A.debug) console.warn('AU step',e); } P.step++; P.nextT+=P.sd; }
  if(VM.length>MAXM) cullM(now);
  idleSpace(now);
}

/* ============================================================
   STINGERS & SFX — layered, randomised (±8% pitch, ±15% gain), rate-limited
   ============================================================ */
function sout(pan,wet){ const g=G(1), p=PAN(pan); g.connect(p); p.connect(A.sfxDry); if(wet){ const s=G(wet); p.connect(s); s.connect(A.sfxWet); } return g; }
function duck(t,dur,depth){ for(const p of [A.duck.gain,A.duckW.gain]){ p.cancelScheduledValues(t); p.setTargetAtTime(1-depth,t,.03); p.setTargetAtTime(1,t+dur,.3); } }
const deg0=()=>P.fc?P.fc.sh:0;
function arp(t,degs,gap,vel,d,kind){ degs.forEach((x,i)=>pluck(kind||'san',t+i*gap,mhz(x),vel*(1+i*.05),{dst:d})); }
function voiceShout(t,f0,dst,dur,vw){ const o=O('sawtooth',f0), sum=G(1); o.frequency.setValueAtTime(f0,t); o.frequency.linearRampToValueAtTime(f0*1.25,t+.06); o.frequency.exponentialRampToValueAtTime(f0*.78,t+dur);
  lfoTo(o.detune,rr(6,9),30,t,t+dur+.1); for(const [f,a] of vw){ const b=F('bandpass',f,7), g=G(a*3); o.connect(b); b.connect(g); g.connect(sum); }
  const g=G(0); env(g,t,.025,1,dur); sum.connect(g); g.connect(dst); o.start(t); o.stop(t+dur+.1); return g; }
const VOW=[[[730,1],[1090,.55],[2440,.28]],[[570,1],[840,.6],[2410,.25]],[[660,1],[1720,.4],[2410,.25]]];
function crack(t,v,d){ sfxB('crack',t,d,1,v); }
function fanfare(t,mus){ const dst=mus?INS.brass.in:sout(0,.35), nd=mus?INS.naq.in:sout(-.15,.2), r=fin(P.root,261.63), fc=P.base||FC0, k=mus?.7:1;
  if(!mus) duck(t,3,.45);
  for(let i=0;i<9;i++) drum('naq',i%2?'B':'T',t+i*.06,(.3+.07*i)*k,nd);                                   // naqqareh roll
  karna(t+.5,r/2,2.3,.2*k,dst); karna(t+.5,r/2*Math.pow(2,centsOf(fc,4)/1200),2.3,.14*k,dst);        // karna: finalis + fifth
  const call=[[4,.16],[4,.16],[5,.16],[4,.32],[2,.16],[3,.16],[4,.7]].map(([d,du])=>[r*Math.pow(2,centsOf(fc,d)/1200),du]);
  sornaLine(t+.55,call,.1*k,dst);
  for(const x of [.55,1.03,1.51]) drum('naq','T',t+x,.8*k,nd); drum('naq','T',t+2.2,1.1*k,nd); drum('naq','B',t+2.33,.8*k,nd);
  zang(t+2.25,.6*k,mus?INS.zang.in:dst); }
const SFX={
  click(t){ sfxB('click',t,A.sfxDry,rr(.9,1.1),rr(.95,1.05)); return .05; },
  coin(t){ const d=sout(rr(-.2,.2),.1); const n=rn()<.5?2:3;
    for(let i=0;i<n;i++){ const x=t+i*rr(.045,.065), f=rr(2000,2600); for(const [r,a,dd] of [[1,.2,.12],[2.76,.1,.07],[5.4,.05,.04]]) tone(x,'sine',f*r,f*r,dd,a*(i?.8:1),.001,d); }
    pluck('san',t+.03,mhz(deg0()+7),.34,{dst:d}); return .5; },
  gain(t){ const d=sout(-.1,.2); arp(t,[deg0()+2,deg0()+4],.07,.22,d); return .6; },
  info(t){ const d=sout(.1,.25); pluck('san',t,mhz(deg0()+7),.3,{dst:d}); return .6; },
  good(t){ const d=sout(0,.25), s=deg0(); arp(t,[s+5,s+6,s+7],.06,.3,d); return .8; },
  tax(t){ const d=sout(-.1,.2), fu=(P.fc||FC0).forud.slice(-4); arp(t,fu,.11,.42,d,'tar'); drum('tombak','T',t+.46,.5,d); return .9; },
  warn(t){ const d=sout(0,.3); zang(t,.5,d); drum('tombak','T',t+.02,.8,d); drum('tombak','T',t+.2,.7,d); return 1.2; },
  alertcrit(t){ const d=sout(0,.3); duck(t,2.2,.4); zang(t,.7,d); zang(t+.4,.7,d); for(let i=0;i<17;i++) drum('naq',i%2?'B':'T',t+.8+i/14,.2+.65*i/16,d); return 2.2; },
  levelup(t){ const d=sout(0,.35), s=deg0(); duck(t,1,.35); zang(t,.5,d); arp(t+.05,[0,2,4,7].map(x=>x+Math.min(s,2)),.085,.34,d); trem('san',t+.4,mhz(Math.min(s,2)+7),.3,.55,d); return 1.2; },
  rank(t){ const d=sout(0,.35), r=fin(P.root,261.63); duck(t,1.6,.45); karna(t,r/2,.9,.18,d); drum('naq','T',t,.9,d); drum('naq','T',t+.15,.8,d);
    arp(t+.2,[0,2,4,7,9],.08,.34,d); zang(t+.62,.6,d); return 1.8; },
  fanfare(t){ fanfare(t,false); return 3; },
  zang(t){ zang(t,.7,sout(0,.4)); return 2.4; },
  bell(t){ zang(t,.5,sout(rr(-.1,.1),.3)); return 2; },
  parchment(t){ const d=sout(rr(-.2,.2),.1); for(let i=0,x=t;i<7;i++){ nz(x,rr(.02,.06),'bandpass',rr(1800,5200),rr(.8,2.5),rr(.1,.26),d,0,.003); x+=rr(.035,.07); }
    nz(t,.09,'lowpass',500,.7,.22,d); return .6; },
  sting(t){ const d=sout(0,.25); drum('zarb','T',t,.95,d); drum('zarb','T',t+.17,.85,d); drum('zarb','B',t+.34,.6,d); riz(t+.36,.14,'zarb',.2,.5,d); drum('zarb','T',t+.5,1,d); zang(t+.68,.4,d); return 2.8; },
  hammer(t){ const d=sout(rr(-.3,.3),.15), f=rr(820,900); for(const [r,a,dd] of [[1,.14,.5],[2.1,.1,.3],[3.4,.07,.2],[4.9,.04,.12]]) tone(t,'sine',f*r,f*r,dd,a,.001,d);
    nz(t,.02,'bandpass',3000,1,.35,d); tone(t,'sine',160,90,.08,.3,.001,d); return .5; },
  whoosh(t){ sfxB('whoosh',t,sout(rr(-.35,.35),.05),rr(.85,1.15),rr(.92,1.08)); return .2; },
  thud(t){ sfxB('thud',t,sout(rr(-.2,.2),.08),rr(.85,1.1),rr(.92,1.08)); return .3; },
  hit(t){ sfxB('hit',t,sout(rr(-.25,.25),.08),rr(.85,1.15),rr(.92,1.08)); return .25; },
  crithit(t){ const p=rr(.92,1.08), d=sout(rr(-.2,.2),.12); d.gain.value=.7; SFX.hit(t);           // + bone crack
    sfxB('crack',t+.004,d,1,p); sfxB('crack',t+.035,d,.9,p*1.1); tone(t,'sine',62,40,.25,.35,.002,d); return .35; },
  kill(t){ const d=sout(0,.3); tone(t,'sine',70,32,.6,.9,.003,d); nz(t,.18,'lowpass',1500,.7,.5,d); crack(t+.01,1,d);
    for(const [f,a,dd] of [[110,.12,1.2],[163,.08,.9],[247,.05,.7]]) tone(t+.02,'sine',f,f,dd,a,.004,d); return 1.3; },
  block(t){ sfxB('block',t,sout(rr(-.25,.25),.08),rr(.85,1.15),rr(.92,1.08)); return .2; },
  clang(t){ sfxB('clang',t,sout(rr(-.3,.3),.18),rr(.85,1.15),rr(.92,1.08)); return .6; },          // bronze on bronze
  scream(t){ const d=sout(rr(-.3,.3),.15); d.gain.value=rr(.55,.7); voiceShout(t,rr(140,200),d,.4,pick(VOW)); nz(t,.3,'bandpass',1500,1,.05,d); return .5; },
  roarup(t){ Crowd.ensure(); Crowd.cheer(t,.5); return 1.8; },
  roar(t){ const c=A.ctx, d=sout(0,.3), o=O('square',80*rr(.92,1.08)), sh=c.createWaveShaper(); sh.curve=CURVE;   // div / beast roar
    lfoTo(o.frequency,28,12,t,t+1.5); const lp=F('lowpass',900,1), g=G(0); env(g,t,.08,.5,1.3); o.connect(sh); sh.connect(lp); lp.connect(g); g.connect(d); o.start(t); o.stop(t+1.5);
    const b=nz(t,1.3,'bandpass',600,.7,.35,d,0,.08); b.frequency.setValueAtTime(400,t); b.frequency.linearRampToValueAtTime(900,t+.3); b.frequency.exponentialRampToValueAtTime(300,t+1.3); return 1.5; },
  growl(t){ const o=O('sawtooth',120), d=sout(rr(-.2,.2),.2), am=G(.6), lp=F('lowpass',700,1), g=G(0);            // lion: 120 -> 60 Hz
    o.frequency.setValueAtTime(120*rr(.95,1.05),t); o.frequency.exponentialRampToValueAtTime(60,t+.9); lfoTo(am.gain,22,.4,t,t+1.1);
    env(g,t,.06,.5,.9); o.connect(am); am.connect(lp); lp.connect(g); g.connect(d); o.start(t); o.stop(t+1.1); nz(t,.9,'lowpass',400,.7,.2,d,0,.06); return 1; },
  hiss(t){ const d=sout(rr(-.3,.3),.15), b=nz(t,.8,'bandpass',3500,.8,.35,d,0,.05); b.frequency.setValueAtTime(3500,t); b.frequency.linearRampToValueAtTime(5500,t+.8);
    nz(t,.7,'highpass',6000,.7,.08,d,0,.1); return .9; },
  boom(t){ const d=sout(0,.4); tone(t,'sine',55,28,.8,1,.004,d); nz(t,.5,'lowpass',180,.7,.6,d); return 1.2; },
  whistle(t){ const d=sout(rr(-.4,.4),.2); tone(t,'sine',1800,500,.8,.12,.05,d); nz(t,.8,'bandpass',1400,3,.04,d,0,.1); return .9; },
  boulder(t){ SFX.whistle(t); SFX.boom(t+.8); return 2; },
  neigh(t){ const d=sout(rr(-.6,.6),.3), o=O('sawtooth',500), sum=G(1);                                   // Rakhsh, off in the dark
    o.frequency.setValueAtTime(500,t); o.frequency.linearRampToValueAtTime(950,t+.12); o.frequency.exponentialRampToValueAtTime(380,t+.95);
    const v=lfoTo(o.detune,18,80,t,t+1.1); v.gain.setValueAtTime(80,t); v.gain.linearRampToValueAtTime(15,t+.9);
    for(const [f,a] of [[700,1],[1200,.6],[2600,.25]]){ const b=F('bandpass',f,5), g=G(a*2.5); o.connect(b); b.connect(g); g.connect(sum); }
    const g=G(0); env(g,t,.04,.28,.9); sum.connect(g); g.connect(d); o.start(t); o.stop(t+1.1); return 1.1; },
  song(t){ const d=sout(.2,.4), s=deg0(); [0,1,2,3,4,5,7].forEach((x,i)=>{ const f=mhz(s+x)*Math.pow(2,rr(-40,40)/1200); pluck('tar',t+i*.09,f,.35,{dst:d}); }); return 1; }, // detuned tanbur arpeggio
};
const SFX_ALIAS={ alert:'info', note:'info', farman:'parchment', letter:'parchment', scroll:'parchment', paper:'parchment', heal:'good', success:'good',
  income:'coin', purse:'coin', gold:'coin', expense:'tax', wages:'tax', upgrade:'hammer', build:'hammer', forge:'hammer', death:'kill', bonecrack:'crithit',
  critical:'alertcrit', danger:'alertcrit', level:'levelup', promote:'rank', naqqareh:'fanfare', horn:'fanfare', karna:'fanfare', crowd:'roarup',
  cheer:'roarup', pounce:'growl', venom:'hiss', slam:'boom', impact:'boom', drum:'thud', parry:'block', shield:'block', tanbur:'song' };
const RL={click:.03,hit:.03,crithit:.05,clang:.04,block:.04,whoosh:.05,thud:.05,scream:.2,coin:.05,gain:.1,warn:.7,alertcrit:1.5,fanfare:2.5,
  levelup:.9,rank:1.6,info:.2,good:.25,tax:.7,parchment:.3,zang:.25,bell:.1,roar:.6,growl:.35,hiss:.35,boom:.2,sting:.5,roarup:.8,kill:.15,
  hammer:.06,whistle:.4,neigh:1,song:1,boulder:.5};
const LOWPRI={click:1,whoosh:1,hit:1,clang:1,block:1,thud:1,gain:1,coin:1};
const LASTS={};
function inFight(){ return typeof RT!=='undefined'&&RT.mode==='arena'&&!!RT.fight&&!RT.fight.over; }

/* ============================================================
   PUBLIC API
   ============================================================ */
A.MODES=MODES; A.SCENES=SCENES; A.RHYTHMS=RHY; A.THEMES=THEMES; A.Mel=Mel;
A.init=function(ctxOverride){
  if(A.ctx){ try{ if(A.ctx.state==='suspended'&&A.ctx.resume){ const p=A.ctx.resume(); if(p&&p.catch) p.catch(()=>{}); } }catch(e){} return; }
  if(A.failed&&!ctxOverride) return;                    // one failed attempt: never spin up context after context
  try{
    const AC=(typeof window!=='undefined')&&(window.AudioContext||window.webkitAudioContext);
    if(!ctxOverride&&!AC) return;
    build(ctxOverride||new AC());
    A.hidden=typeof document!=='undefined'&&!!document.hidden; if(A.hidden) A.vis.gain.value=0;
    if(!ctxOverride) A.timer=setInterval(()=>tick(),TICK);
    const q=A.pend!==undefined?A.pend:null; A.pend=undefined; if(q) startScene(q,{});
  }catch(e){ A.ctx=null; A.failed=true; if(A.debug) console.warn('AU init',e); }
};
A.apply=function(){ const v=A.vols;
  try{ localStorage.setItem('persia_vols',JSON.stringify({master:v.master,music:v.music,sfx:v.sfx,mute:!!v.mute})); }catch(e){}
  if(!A.ctx) return; const t=A.ctx.currentTime;
  const set=(p,x)=>{ p.cancelScheduledValues(t); p.setTargetAtTime(cl(fin(x,0),0,1),t,.03); };
  set(A.master.gain,v.mute?0:v.master); set(A.musVol.gain,v.music); set(A.musWetVol.gain,v.music);
  set(A.sfxVol.gain,v.sfx); set(A.sfxWetVol.gain,v.sfx); set(A.ambVol.gain,fin(v.sfx,.85)*.9); };
A.music=function(name,o){ const key=resolveScene(name); A.state=key||'off'; A.want=key;
  if(!A.ctx){ A.pend=key; A.scene=key; return; }
  if(P.key===key&&(P.sc||!key)) return;
  try{ startScene(key,o||{}); }catch(e){ if(A.debug) console.warn('AU music',e); } };
A.setIntensity=function(i){ if(i==null){ P.Iman=null; return; } P.Iman=cl(Math.round(fin(+i,0)),0,3); A.intensity=P.Iman; };
A.bossPhase=function(p){ P.phase=cl(Math.round(fin(+p,1)),1,3); };
A.warp=function(c){ A.warpC=cl(fin(+c,0),0,80); };
A.sfx=function(name,o){ if(!A.ctx||A.vols.mute||A.hidden) return;
  let n=SFX_ALIAS[name]||name; if(n==='crit') n=inFight()?'crithit':'alertcrit';   // 'crit' = bone crack in a fight, alert elsewhere
  const f=SFX[n]; if(!f) return;
  const now=A.ctx.currentTime; if(now-(LASTS[n]||-9)<(RL[n]||.03)) return; LASTS[n]=now;
  if(busyS(now)>MAXS&&LOWPRI[n]) return;
  try{ const d=f(now+.005,o||{}); VS.push(now+fin(d,.5)); }catch(e){ if(A.debug) console.warn('AU sfx',n,e); } };
// legacy one-shots some callers may use directly
A.zang=(t,v)=>{ if(A.ctx) zang(fin(t,A.ctx.currentTime),fin(v,.6),sout(0,.3)); };
A.tom=(t,v)=>{ if(A.ctx) drum('tombak','T',fin(t,A.ctx.currentTime),fin(v,.8),A.sfxDry); };
A.bak=(t,v)=>{ if(A.ctx) drum('tombak','B',fin(t,A.ctx.currentTime),fin(v,.6),A.sfxDry); };
A._burst=()=>{ if(P.sc&&P.sc.space==='arena') P.burstFill=true; };
A._clap=(t,k,amp)=>{ if(!A.ctx) return; for(let j=0;j<k;j++) playBuf(baked('clap',3,bakeClap),t+rn()*.025,amp*rr(.7,1.2),A.amb,rr(.9,1.1)); };
A.info=()=>({scene:P.key, intensity:P.I, tempo:A.tempo, phase:P.phase, step:P.step, queued:P.q.length, voices:VM.length, gusheh:P.fc&&P.fc.gus, bout:P.sess.ph});
A._t={ tick, P, renderStr, centsOf, mkFC, sessBpm, sessInfo, SFX, STRQ, VM, pluck, trem, mono, drum, zang, droneSet, INS, MV };   // test hooks (offline rendering / unit checks)

/* when the tab hides: mute and stop scheduling; when it returns: resume from 'now' (no catch-up burst) */
if(typeof document!=='undefined'&&document.addEventListener){
  document.addEventListener('visibilitychange',()=>{ A.hidden=!!document.hidden; if(!A.ctx) return; const t=A.ctx.currentTime;
    A.vis.gain.cancelScheduledValues(t); A.vis.gain.setTargetAtTime(A.hidden?0:1,t,A.hidden?.05:.15); if(!A.hidden) P.nextT=t+.06; });
  ['pointerdown','keydown','touchstart'].forEach(ev=>document.addEventListener(ev,()=>A.init(),{passive:true}));
}
/* hooks: keep AU.tempo alive without audio (the Morshed's drum hands), victory/defeat music, the Nowruz summons */
if(typeof HOOKS!=='undefined'){
  HOOKS.frame.push(()=>{ if(A.ctx) return; const sc=SCENES[A.want]; if(sc) A.tempo=sc.session?sessBpm(sessInfo()):sc.bpm; });
  HOOKS.fightEnd.push((F,won)=>{ A.music(won?'victory':'defeat',{delay:.9}); });
  HOOKS.dayEnd.push(()=>{ if(typeof S!=='undefined'&&S&&!S.ending&&S.finaleStage===1) A.music('nowruz'); });
}
return A;
})();

/* ============================================================
   AMBIENCE — crowd (babble bed, cheers, male shouts, claps) and rain, on their own bus
   ============================================================ */
const Crowd = {
  node:null, gain:null, lp:null, level:0, lastB:0,
  ensure(){ const c=AU.ctx; if(!c||this.node||!AU.noise) return;
    try{ const nz=c.createBufferSource(); nz.buffer=AU.noise; nz.loop=true; nz.playbackRate.value=.85;
      const b1=c.createBiquadFilter(); b1.type='bandpass'; b1.frequency.value=480; b1.Q.value=.9;
      const b2=c.createBiquadFilter(); b2.type='bandpass'; b2.frequency.value=1150; b2.Q.value=1.4;
      const g2=c.createGain(); g2.gain.value=.5; const mix=c.createGain();
      const lp=c.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=900;
      const am=c.createGain(); am.gain.value=.8; const lfo=c.createOscillator(); lfo.frequency.value=.23; const lg=c.createGain(); lg.gain.value=.2;
      lfo.connect(lg); lg.connect(am.gain);
      const g=c.createGain(); g.gain.value=0;
      nz.connect(b1); b1.connect(mix); nz.connect(b2); b2.connect(g2); g2.connect(mix); mix.connect(lp); lp.connect(am); am.connect(g); g.connect(AU.amb);
      nz.start(); lfo.start(); this.node=nz; this.gain=g; this.lp=lp;
    }catch(e){ this.node=null; } },
  set(v){ this.level=(typeof v==='number'&&isFinite(v))?v:0; const c=AU.ctx; if(!this.gain||!c) return;
    const t=c.currentTime, x=clamp(this.level,0,.6);
    this.gain.gain.setTargetAtTime(x*.7,t,.25); this.lp.frequency.setTargetAtTime(800+x*2600,t,.3); },
  cheer(t,amt){ const c=AU.ctx; if(!c||!this.gain) return;   // a swell of voices + a few shouts
    try{ const s=c.createBufferSource(); s.buffer=AU.noise; s.loop=true; const b=c.createBiquadFilter(); b.type='bandpass'; b.Q.value=.8;
      b.frequency.setValueAtTime(700,t); b.frequency.linearRampToValueAtTime(1350,t+.25); b.frequency.exponentialRampToValueAtTime(800,t+1.4);
      const g=c.createGain(); g.gain.setValueAtTime(.0001,t); g.gain.linearRampToValueAtTime(clamp(amt,.1,1)*.5,t+.07); g.gain.exponentialRampToValueAtTime(.0001,t+1.4);
      s.connect(b); b.connect(g); g.connect(AU.amb); s.start(t); s.stop(t+1.5);
      const n=1+Math.floor(Math.random()*3);
      for(let i=0;i<n;i++){ const x=t+Math.random()*.3, f0=130+Math.random()*90, o=c.createOscillator(); o.type='sawtooth';
        o.frequency.setValueAtTime(f0,x); o.frequency.linearRampToValueAtTime(f0*1.3,x+.08); o.frequency.exponentialRampToValueAtTime(f0*.85,x+.35);
        const f1=c.createBiquadFilter(); f1.type='bandpass'; f1.frequency.value=650+Math.random()*150; f1.Q.value=5;
        const f2=c.createBiquadFilter(); f2.type='bandpass'; f2.frequency.value=1100+Math.random()*200; f2.Q.value=6;
        const gg=c.createGain(); gg.gain.setValueAtTime(.0001,x); gg.gain.linearRampToValueAtTime(.09*amt,x+.03); gg.gain.exponentialRampToValueAtTime(.0001,x+.38);
        const p=c.createStereoPanner?c.createStereoPanner():c.createGain(); if(p.pan) p.pan.value=Math.random()*1.4-.7;
        o.connect(f1); o.connect(f2); f1.connect(gg); f2.connect(gg); gg.connect(p); p.connect(AU.amb); o.start(x); o.stop(x+.45); }
    }catch(e){} },
  clap(t){ if(!AU.ctx) return;   // the stands clap on the beat at fever pitch (baked claps, 2 nodes each)
    try{ AU._clap(t,2+Math.floor(this.level*4),1); }catch(e){} },
  burst(){ const c=AU.ctx; if(!c) return; this.ensure(); const t=c.currentTime; if(t-this.lastB<.25) return; this.lastB=t;
    if(AU.vols.mute) return; this.cheer(t+.01,clamp(this.level+.35,.2,1)); AU._burst(); }
};
/* rain ambience — soft hiss for rainy seasons, with occasional thunder */
const Rain = {
  node:null, gain:null, level:0,
  ensure(){ const c=AU.ctx; if(!c||this.node||!AU.noise) return;
    try{ const nz=c.createBufferSource(); nz.buffer=AU.noise; nz.loop=true;
      const hp=c.createBiquadFilter(); hp.type='highpass'; hp.frequency.value=1700;
      const lp=c.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=7200;
      const g=c.createGain(); g.gain.value=0;
      nz.connect(hp); hp.connect(lp); lp.connect(g); g.connect(AU.amb); nz.start();
      const n2=c.createBufferSource(); n2.buffer=AU.noise; n2.loop=true; n2.playbackRate.value=.5;   // the low wash of rain on the dome
      const l2=c.createBiquadFilter(); l2.type='lowpass'; l2.frequency.value=500; const g2=c.createGain(); g2.gain.value=.5;
      n2.connect(l2); l2.connect(g2); g2.connect(g); n2.start();
      this.node=nz; this.gain=g; }catch(e){ this.node=null; } },
  set(v){ this.ensure(); this.level=(typeof v==='number'&&isFinite(v))?v:0; const c=AU.ctx;
    if(this.gain&&c) this.gain.gain.setTargetAtTime(clamp(this.level,0,1)*.13,c.currentTime,.5); },
  thunder(){ const c=AU.ctx; if(!c||AU.vols.mute||AU.hidden) return; const t=c.currentTime;
    try{ const mk=(rate,type,f,peak,a,d,off)=>{ const s=c.createBufferSource(); s.buffer=AU.noise; s.loop=true; s.playbackRate.value=rate;
        const b=c.createBiquadFilter(); b.type=type; b.frequency.value=f; const g=c.createGain();
        g.gain.setValueAtTime(.0001,t+off); g.gain.linearRampToValueAtTime(peak,t+off+a); g.gain.exponentialRampToValueAtTime(.0001,t+off+a+d);
        s.connect(b); b.connect(g); g.connect(AU.amb); s.start(t+off); s.stop(t+off+a+d+.1); };
      if(Math.random()<.5) mk(1,'bandpass',2000,.06,.005,.12,0);   // a near crack
      mk(.18,'lowpass',320,.22,.12,2.4,.05); mk(.1,'lowpass',120,.18,.3,2.8,.1);
    }catch(e){} }
};
