'use strict';
/* ============================================================
   11-alerts — ALERTS · FARMANS · JOURNAL · OMENS · SUMMONS
   The house never lets an important thing happen unannounced — and never drowns the master.
   Owned by the alerts workstream (docs/SYSTEMS.md "Alerts"). Fills the Alerts namespace:

   Alerts.define({id, tier:'crit'|'warn'|'info', test:(S, wasActive, fc)=>null|{
       label,            short row text (plain text, ~26 chars)
       detail, fix,      tooltip lines (simple HTML allowed — esc() your own user text)
       jump,             'gate:market' | 'gate:pit' | 'gate:ledger' | 'staff:hakim' | 'fighter:<id>' | 'roster'
                         | 'games' | 'khan:<key>' | 'build' | 'journal' | 'settings' | fn(culprit)
       culprits,         [fighterId...] — clicking cycles through them (right-click goes back)
       count, tier, icon, flavour, noPause, noLinger }})
       Use wasActive for hysteresis (separate on/off thresholds). fc = Alerts.forecast().
   Alerts.refresh()                          re-test now (also: each second, at dawn and after every click)
   Alerts.farman({tier:'crit'|'warn'|'info'|'good', title, body, jump, cat, icon, key, expires, pause})
                                             a one-off event letter (scroll icon under the alerts, + journal)
   Alerts.journal(text, tier, cat)           a line in the house journal (cat: money|fights|house|campaign)
   Alerts.mustAnswer(label, fn, {id, detail, keep, until})
                                             hold the day clock until the master answers; fn runs on answer.
                                             keep:true = stays until Alerts.answer(id) or until(S) is true.
   Alerts.answer(id)                         resolve a summons yourself
   Alerts.whisper(text, tier)                a brief passing note (toast() now lands here)
   Alerts.forecast()                         {foodDays, waterDays, coinDays, burn, tax:{day,days,amount,short}, khans, ...}
   Alerts.jump(desc, culprit)                open the place a fix lives
   ============================================================ */
Object.assign(B, { alerts: {
  refreshMs: 1000,           // re-test cadence (real time)
  minShowMs: 2000,           // once shown, an alert stays at least this long (no flicker)
  maxInfo: 3,                // at most this many info rows — and none while a crit is up
  maxRows: 6,                // beyond this the stack folds into a "+N more" row (keeps the Gate clear)
  maxLetters: 8,             // farman scrolls kept in the stack (all of them stay in the journal)
  letterLife: { good:3, info:3, warn:6, crit:10 },   // in-game days before a letter folds itself away
  whisperMs: 3400, maxWhispers: 3,
  sndGapMs: 900,             // any two alert sounds at least this far apart
  sndTierGapMs: { crit:3000, warn:4500, info:7000, good:2500, parchment:450, bell:4000 },
  food: { warn:3, clear:5 }, // days of bread / water: warn at <=3, clear at >=5
  coin: { warn:4, clear:6 }, // days of coin runway
  tax:  { warn:5 },          // warn this many days ahead when the projection falls short
  del:  { warn:4, clear:6 }, // a fighter's heart
  nearDeathPct: 0.15, wornPct: 50,
  journalCap: 400, dawnKeep: 8,
}});

(function(){
const T=B.alerts;
const TRANK={crit:0, warn:1, info:2, good:3};
const now=()=>{ try{ return performance.now(); }catch(e){ return Date.now(); } };
const AL={ defs:[], order:{}, live:{}, rowEls:{}, letterEls:{}, lastRefresh:-1e9, quiet:true, expanded:false,
  sndAt:{}, sndAny:-1e9, summons:[], jumpFns:{}, whispers:[], hover:null, errs:{}, dawnWounds:null,
  released:{}, tip:null, omenSig:'', fc:null, jf:'all', loopErr:false, late:false, cfg:null };

/* ---------- settings (per browser, localStorage via Store with its own try/catch) ---------- */
const CFG_KEY='persia_alertcfg';
const CFG_DEF={ crit:'pause', warn:'slow', info:true, sound:true };
function cfgLoad(){ let c={}; try{ const r=Store.get(CFG_KEY); if(r) c=JSON.parse(r)||{}; }catch(e){ c={}; }
  const out=Object.assign({}, CFG_DEF);
  for(const k in CFG_DEF) if(k in c && typeof c[k]===typeof CFG_DEF[k]) out[k]=c[k];
  return out; }
function cfgSave(){ try{ Store.set(CFG_KEY, JSON.stringify(AL.cfg)); }catch(e){} }
AL.cfg=cfgLoad();

/* ---------- small helpers ---------- */
const plain=s=>String(s==null?'':s).replace(/<[^>]*>/g,'');
const cap1=s=>{ s=String(s||''); return s.charAt(0).toUpperCase()+s.slice(1); };
const pl=(n,one,many)=>n===1?one:(many||one+'s');
function num(v){ if(v===null||v===undefined||v===''||typeof v==='boolean') return null; const n=+v; return isFinite(n)?n:null; }
function firstNum(){ for(let i=0;i<arguments.length;i++){ const n=num(arguments[i]); if(n!==null) return n; } return null; }
function amountOf(v){ if(typeof v==='number') return isFinite(v)?v:0; if(v&&typeof v==='object') return firstNum(v.amount,v.owed,v.total,v.sum)||0; return 0; }
function men(){ return S&&Array.isArray(S.roster)?S.roster.filter(f=>f&&!f.dead):[]; }
function isFit(f){ try{ return typeof fit==='function'?!!fit(f):f.wound<=0; }catch(e){ return false; } }
function mhp(f){ try{ return maxHp(f); }catch(e){ return 100; } }
function pow(f){ try{ return fpow(f); }catch(e){ return 0; } }
function nameList(fs,n){ n=n||3; const a=fs.slice(0,n).map(f=>esc(f.name)); return a.join(', ')+(fs.length>n?` and ${fs.length-n} more`:''); }
function r1(n){ return Math.round(n*10)/10; }
function dayWord(d){ return d<=0?'today':d===1?'tomorrow':'in '+d+' days'; }
const STAFFN={ morshed:'the Morshed', hakim:'the Hakim', kaveh:'Kaveh', ashpaz:'the Ashpaz' };
const BNAME={ gowd:'the Gowd', hammam:'the Hammam', abanbar:'the Ab-anbar', matbakh:'the Matbakh', sardam:'the Sardam', khabgah:'the Khabgah' };
function staffName(k){ return STAFFN[k]||k; }

/* ---------- pixel icons: tiny maps rendered as crisp inline SVG (no canvas, cached) ---------- */
const PAL={k:'#1E1410',w:'#F6ECC9',p:'#E8D9B0',P:'#B89B5E',g:'#E3B93C',G:'#B7842B',y:'#F6E27A',r:'#C0392B',R:'#7E1414',
  t:'#2FA7A0',T:'#1F6F6A',n:'#2B4C8C',N:'#8CC0E0',b:'#7A5230',B:'#4A3320',s:'#CDD6E0',S:'#6E7682',l:'#6FA065',L:'#3F7044',
  o:'#E3742C',c:'#D9A75B',f:'#E2B488',m:'#7A3060'};
const ICONS={
  coin:['..kkkkk..','.kyyggGk.','kyygggGGk','kyggkgGGk','kygkkkgGk','kyggkgGGk','kggggGGGk','.kgGGGGk.','..kkkkk..'],
  bread:['.........','..kkkkk..','.kcycyck.','kcyccycck','kccccccck','kbcccccbk','.kbbbbbk.','..kkkkk..','.........'],
  water:['..kkkkk..','..kTtTk..','...ktk...','..kttTk..','.kwttttk.','kwttttTTk','kttttTTTk','.kTTTTTk.','..kkkkk..'],
  drop:['....k....','...krk...','...krk...','..krrRk..','.krwrrRk.','.kwrrrRk.','.krrrRRk.','..kRRRk..','...kkk...'],
  skull:['..kkkkk..','.kwwwwwk.','kwwwwwwwk','kwkkwkkwk','kwkkwkkwk','kwwwkwwwk','.kwwwwwk.','..kwkwk..','..kkkkk..'],
  blade:['......kkk','.....kssk','....kssk.','.k.kssk..','.kkssk...','..kSk....','.kbkkk...','kbk......','kk.......'],
  heart:['.kk...kk.','krrk.krrk','krwrkrrRk','krrrrrrRk','.krrrrRk.','..krrRk..','...krk...','....k....','.........'],
  drum:['.........','.kkkkkkk.','kpwpppppk','kPPPPPPPk','kbBbbbBbk','kbBbbbBbk','.kbBbBbk.','..kkkkk..','.........'],
  blades:['k.......k','ksk...ksk','.ksk.ksk.','..kskSk..','...kSk...','..kSkSk..','.kgk.kgk.','kbk...kbk','kk.....kk'],
  mask:['k.......k','rk.....kr','.rkkkkkr.','.krrrrrk.','krykrkyrk','krrrrrrrk','krwrwrwrk','.kRRRRRk.','..kkkkk..'],
  scales:['....g....','.ggggggg.','.k..g..k.','k.k.g.k.k','kkk.g.kkk','....g....','...ggg...','..GGGGG..','.........'],
  seal:['..kkkkk..','.krrrrrk.','krrRRRrrk','krRrrrRrk','krRrRrRrk','krRrrrRrk','krrRRRrrk','.krrrrrk.','..kkkkk..'],
  star:['....k....','...kyk...','kkkkyykkk','kyyyyyyGk','.kyyyyGk.','..kyyyk..','.kyGkGyk.','.kGk.kGk.','.kk...kk.'],
  hammer:['.kkkkkk..','kSssssSk.','kSssssSk.','.kkkbkk..','...kbk...','...kbk...','...kbk...','...kbk...','...kkk...'],
  idle:['.........','kkkkk....','...k.....','..k......','.k...kkk.','kkkkk..k.','......k..','.....kkk.','.........'],
  cloud:['.........','...kkk...','..kwwwkk.','.kwwwwwwk','kwwwwwwwk','.kkkkkkk.','.n..n..n.','n..n..n..','.........'],
  sun:['....g....','.g..g..g.','..kkkkk..','..kyyyk..','ggkyyykgg','..kyyyk..','..kkkkk..','.g..g..g.','....g....'],
  leaf:['......kk.','....kkok.','...kooGk.','..kooGok.','.kooGook.','.koGookk.','..kGkk...','.kk......','k........'],
  snow:['....N....','.N..N..N.','..N.N.N..','...NNN...','NNNNwNNNN','...NNN...','..N.N.N..','.N..N..N.','....N....'],
  sprout:['..l...l..','..lL.Ll..','...lLl...','.l..L..l.','..LlLlL..','.kkkkkkk.','.kbbbbbk.','..kbbbk..','...kkk...'],
  gate:['....k....','...kgk...','..kbbbk..','.kbbbbbk.','kbbkkkbbk','kbk...kbk','kbk...kbk','kbk...kbk','kkk...kkk'],
  man:['...kkk...','..kfffk..','..kfffk..','...kkk...','.kknnnkk.','kfknnnkfk','..knnnk..','..kk.kk..','..kk.kk..'],
  bell:['....k....','...kgk...','..kgggk..','..kgyGk..','.kgyggGk.','.kgygggk.','kggggggGk','kkkkkkkkk','....k....'],
  bag:['...kkk...','..k.k.k..','...kkk...','..kbbbk..','.kbbgbbk.','kbbgggbbk','kbbbgbbbk','kbbbbbbbk','.kkkkkkk.'],
  letter:['.kkkkkkk.','kPwwwwwPk','.kkkkkkk.','.kpppppk.','.kpkkkpk.','.kpppppk.','.kpkkxxk.','.kppxxxxk','.kppxxxxk','kPwwkxxk.','.kkkkkk..'],
  more:['.........','.........','.........','.k..k..k.','.k..k..k.','.........','.........','.........','.........'],
  dot:['.kkk.','kxxxk','kxxxk','kxxxk','.kkk.']
};
const TIERCOL={ crit:'#C0392B', warn:'#E3B93C', info:'#2FA7A0', good:'#6FA065' };
const svgCache={};
function icon(name, tint){
  const key=name+'|'+(tint||'');
  if(svgCache[key]) return svgCache[key];
  const rows=ICONS[name]||ICONS.dot, h=rows.length, w=rows[0].length;
  let r='';
  for(let y=0;y<h;y++){ const row=rows[y]; let x=0;
    while(x<w){ const ch=row[x]; if(ch==='.'||ch===undefined){ x++; continue; }
      let x2=x+1; while(x2<w&&row[x2]===ch) x2++;
      const col=ch==='x'?(tint||'#C0392B'):(PAL[ch]||'#F0F');
      r+=`<rect x="${x}" y="${y}" width="${x2-x}" height="1" fill="${col}"/>`; x=x2; } }
  return (svgCache[key]=`<svg class="al-svg" viewBox="0 0 ${w} ${h}" width="${w*2}" height="${h*2}" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`);
}

/* ---------- the Morshed's asides (one line of flavour per alert) ---------- */
const FLAV={
  summons:['They wait at the gate for your word, master.','The herald has not sat down. Neither should we.'],
  empty:['An empty gowd is only a hole in the floor.','The drum plays for no one. Find me shoulders, master.'],
  debt:['Debt is a guest who eats first and never leaves.','Creditors keep long memories and short tempers.'],
  ultimatum:['The Satrap does not ask twice. His soldiers never ask at all.','Three days, and strangers sleep in our beds.'],
  food:['An empty belly lifts no meel.','Bread first, then glory. Glory makes a thin soup.'],
  water:['Dry throats cannot keep the chant.','I tapped the jars this morning. They answered hollow.'],
  tax:['The clerk counts slowly, but he always counts.','Better the clerk than the clerk’s cousins with spears.'],
  neardeath:['Send him out like this and we send him to the earth.','His breath is thin as a reed. Let him mend.'],
  unpaid:['Even the faithful count their bread, master.','A cook without wages seasons with resentment.'],
  khan:['The old trials do not wait for the timid.','Rostam never asked whether the road was dry.'],
  coin:['The purse grows light as a sparrow.','Coin leaves the way sand leaves a fist — quietly.'],
  arrears:['What we owe grows teeth while we sleep.'],
  loan:['The sarraf smiles at everyone. Pay him anyway.'],
  unhappy:['His heart has gone quiet. The drum no longer reaches him.','A man with no heart for it will find the door.'],
  nofit:['Not one man fit to stand. Heal them, or find new shoulders.'],
  games:['Tomorrow the city watches. Let them see us rested and sharp.'],
  perk:['He has grown. Tell him what kind of man to become.'],
  built:['New walls, new habits. The house breathes deeper.'],
  wounded:['Bones knit in their own time. Let them rest.','A wound rushed is a wound doubled.'],
  worn:['A blunt shamshir is only a heavy stick.','Kaveh sighs whenever he sees that edge.'],
  idle:['Idle hands grow soft as dough.','The posts are waiting. So am I.'],
  _:['Mind the house, master. It minds you back.']
};
function flavour(id, res){
  if(res&&res.flavour) return String(res.flavour);
  const pool=FLAV[id]||FLAV._; return pool[((S?S.day:0)+id.length)%pool.length];
}

/* ---------- saved state (S.alerts) ---------- */
function seenSnapshot(fresh){
  const staff={}; for(const k in (S.staff||{})) staff[k]=!!(S.staff[k]&&S.staff[k].hired);
  const names={}; (S.roster||[]).forEach(f=>{ if(f) names[f.id]=f.name; });
  return { dead:(S.roster||[]).filter(f=>f&&f.dead).map(f=>f.id), roster:(S.roster||[]).map(f=>f&&f.id).filter(Boolean), names, staff,
    gamesDay: fresh?0:((S.gamesInfo&&S.gamesInfo.day)||0), candDay:S.candDay||0, build:buildTiers() };
}
function ensureState(){
  if(!S) return null;
  let A=S.alerts;
  if(!A||typeof A!=='object'||Array.isArray(A)) A=S.alerts={};
  if(!Array.isArray(A.farmans)) A.farmans=[];
  if(!Array.isArray(A.journal)) A.journal=[];
  if(typeof A.seq!=='number') A.seq=0;
  if(!A.seen||typeof A.seen!=='object') A.seen=seenSnapshot(false);
  const sn=A.seen;
  if(!Array.isArray(sn.dead)) sn.dead=[]; if(!Array.isArray(sn.roster)) sn.roster=[];
  if(!sn.names||typeof sn.names!=='object') sn.names={}; if(!sn.staff||typeof sn.staff!=='object') sn.staff={};
  if(!sn.build||typeof sn.build!=='object') sn.build={};
  if(!Array.isArray(A.built)) A.built=[];
  if(!Array.isArray(A.dawnLog)) A.dawnLog=[];
  if(typeof A.dawnDarics!=='number'||!isFinite(A.dawnDarics)) A.dawnDarics=+S.darics||0;
  return A;
}
function resetRuntime(){
  AL.live={}; AL.summons=[]; AL.jumpFns={}; AL.hover=null; AL.expanded=false; AL.quiet=true; AL.omenSig=''; AL.released={};
  AL.dawnWounds=null; RT.mustAnswer=false;
  if(typeof ModalQueue!=='undefined') ModalQueue.clear();
  for(const id in AL.rowEls){ AL.rowEls[id].remove(); } AL.rowEls={};
  for(const id in AL.letterEls){ AL.letterEls[id].remove(); } AL.letterEls={};
  hideTip();
}

/* ---------- the journal (a filterable history — mirrors S.log, plus letters & dawn lines) ---------- */
const CATS=['money','fights','house','campaign'];
const CATN={money:'money', fights:'the sand', house:'the house', campaign:'the Haft Khan'};
const CATICON={money:'coin', fights:'blades', house:'drum', campaign:'mask'};
function guessCat(t){ t=String(t);
  if(/^Day 1\. The deed/.test(t)) return 'house';
  if(/\bkhans?\b|\btrials?\b|\bdiv\b|azhdaha|owlad|arzhang|\bperi\b|relic|nazr|\bvows?\b|herald|haft|mazandaran|grand tournament/i.test(t)) return 'campaign';
  if(/pit fight|\bgames\b|arena|\bwon\b|\blost\b|victory|defeat|\bdied\b|mercy|spared|blood|wounded|yield|crowd|champion|\bfights?\b|fallen/i.test(t)) return 'fights';
  if(/darics?|\btax\b|wage|\bcoin|purse|\bloan|sarraf|\bdebt|arrear|ultimatum|market|bought|\bpaid\b|price|ledger|\bdefault/i.test(t)) return 'money';
  return 'house';
}
function guessTier(t){ t=String(t);
  if(/\bdied\b|\bDEFAULT\b|forfeit|seiz|long farewell|has fallen/i.test(t)) return 'crit';
  if(/wounded|left the house|\bleft for\b|unpaid|weaken|hunger|thirst|\blost\b|declined|no mercy|gone\b/i.test(t)) return 'warn';
  if(/\bWON\b|joins the house|is healed|freed|names\b|signed|\bpaid\b|hangs|mercy shown|raised to/i.test(t)) return 'good';
  return 'info';
}
function pushJ(e){ const J=S.alerts.journal; J.push(e); if(J.length>T.journalCap) J.splice(0,J.length-T.journalCap); }
function syncLog(){
  if(!S||!Array.isArray(S.log)||!S.alerts) return;
  const L=S.log; let i=L.length-1;
  while(i>=0 && !(L[i]&&L[i].j)) i--;
  for(let k=i+1;k<L.length;k++){ const e=L[k]; if(!e||typeof e!=='object') continue; e.j=1;
    pushJ({d:e.d||S.day, t:String(e.t), k:guessCat(e.t), tier:guessTier(e.t)}); }
}
function journal(text, tier, cat, extra){
  if(!S) return;
  if(text&&typeof text==='object'){ extra=text; text=extra.text; tier=extra.tier; cat=extra.cat; }
  const s=plain(text).trim(); if(!s) return;
  ensureState(); syncLog();
  const e={d:S.day, t:s.length>240?s.slice(0,237)+'…':s, k:CATS.includes(cat)?cat:guessCat(s), tier:TRANK[tier]!=null||tier==='dawn'?tier:guessTier(s)};
  if(extra&&extra.farman) e.f=extra.farman;
  pushJ(e);
}
function renderJournal(){
  if(!S) return '';
  ensureState(); syncLog();
  const f=CATS.includes(AL.jf)?AL.jf:'all', J=S.alerts.journal;
  const counts={}; CATS.forEach(c=>counts[c]=0); J.forEach(e=>{ if(counts[e.k]!=null) counts[e.k]++; });
  const list=[]; for(let i=J.length-1;i>=0&&list.length<220;i--){ const e=J[i]; if(f==='all'||e.k===f) list.push(e); }
  let h=`<h3>The house journal <span class="muted">ruzname · press J</span></h3>
  <div class="al-jfil">${[['all','All'],['money','Money'],['fights','Fights'],['house','House'],['campaign','Campaign']].map(([k,l])=>
    `<button class="pixbtn small ${f===k?'gold':''}" data-a="aljf" data-v="${k}">${l}${k==='all'?'':` <span class="al-jc">${counts[k]}</span>`}</button>`).join('')}</div>
  <div class="al-journal">`;
  let day=null;
  for(const e of list){
    if(e.d!==day){ day=e.d; h+=`<div class="al-jday">Day ${e.d}${e.d===S.day?' · today':''}</div>`; }
    h+=`<div class="al-je ${esc(e.tier||'info')}"><span class="al-jic">${icon(e.tier==='dawn'?'sun':(CATICON[e.k]||'dot'))}</span><span>${esc(e.t)}</span></div>`;
  }
  if(!list.length) h+='<p class="muted" style="padding:6px">Nothing written here yet.</p>';
  return h+'</div>';
}

/* ---------- sounds (rate-limited) & whispers (brief notes; toast() lands here) ---------- */
function snd(name){
  if(!AL.cfg.sound||AL.quiet) return;
  const t=now(), gap=T.sndTierGapMs[name]||1500;
  if(t-(AL.sndAt[name]||-1e9)<gap) return;
  if(t-AL.sndAny<T.sndGapMs && name!=='crit') return;
  AL.sndAt[name]=t; AL.sndAny=t;
  try{ AU.sfx(name); }catch(e){}
}
function whisper(text, tier){
  const s=plain(text).trim(); if(!s) return;
  const box=$('toasts'); if(!box) return;
  const t=now();
  if(AL.whispers.some(w=>w.text===s&&t-w.at<4000)) return;
  const d=document.createElement('div'); d.className='toast al-wh'+(tier&&TRANK[tier]!=null?' al-t-'+tier:''); d.textContent=s;
  box.appendChild(d); AL.whispers.push({text:s, at:t, el:d});
  while(AL.whispers.length>T.maxWhispers){ const w=AL.whispers.shift(); w.el.remove(); }
}
function tickWhispers(t){
  AL.whispers=AL.whispers.filter(w=>{ const age=t-w.at;
    if(age>T.whisperMs){ w.el.remove(); return false; }
    if(age>T.whisperMs-450) w.el.classList.add('al-fade'); return true; });
}
/* the day's old survival nudges are persistent alerts now — journal them instead of flashing them */
const NUDGES=[/^No coin for wages/i,/^Darics running low/i,/^Your men hunger and thirst/i,/^The purse is in debt/i];
toast=function(t){ const s=String(t==null?'':t); if(S&&NUDGES.some(r=>r.test(s))){ journal(s,'warn'); return; } whisper(s); };
drawWarnRibbon=function(){};   // the old one-line canvas ribbon is retired: the alert stack replaces it

/* ---------- forecasts ---------- */
function price(kind){
  try{ if(typeof Econ.price==='function'){ const p=+Econ.price(kind); if(p>0) return p; } }catch(e){}
  const m=S&&S.market&&S.market[kind]; const mp=m&&typeof m==='object'?num(m.price):num(m);
  if(mp>0) return mp;
  return kind==='food'?(B.foodPrice||2):(B.waterPrice||1);
}
function buildTiers(){ const out={}, bd=S&&S.build; if(!bd||typeof bd!=='object') return out;
  for(const k in bd){ const v=bd[k]; const n=typeof v==='number'?v:(v&&typeof v==='object'?firstNum(v.tier,v.lvl,v.level):null); if(n!==null) out[k]=n; }
  return out; }
function rainyOn(day){ const s=Math.floor((day-1)/24)%4; return s===2||s===3; }
function loanInfo(){
  const L=S.loan; if(!L) return null;
  if(typeof L==='number') return L>0?{repay:Math.round(L), due:S.taxDue}:null;
  if(typeof L!=='object'||L.paid||L.repaid||L.closed) return null;
  const repay=firstNum(L.repay,L.owed,L.total,L.dueAmount,L.amount!=null?L.amount*1.2:null);
  let due=firstNum(L.dueDay,L.day,L.until,L.deadline);
  if(due===null){ const d=num(L.due); due=d!==null&&d<=B.YEAR_DAYS+10&&d>=S.day-5?d:S.taxDue; }
  return repay>0?{repay:Math.round(repay), due}:null;
}
function ultimatumInfo(){
  const U=S.ultimatum; if(!U) return null;
  if(typeof U==='number') return U>S.day?{deadline:U, days:U-S.day, amount:null}:null;
  if(typeof U!=='object'||U.done||U.paid||U.resolved||U.cleared) return null;
  let dl=firstNum(U.deadline,U.day,U.dueDay,U.due,U.until,U.end), days=firstNum(U.daysLeft);
  if(dl===null&&days===null) days=firstNum(U.days);
  if(dl===null&&days!==null) dl=S.day+days;
  if(days===null&&dl!==null) days=dl-S.day;
  return {deadline:dl, days:days!==null?Math.max(0,days):null, amount:firstNum(U.amount,U.owed,U.total,U.sum)};
}
function taxInfo(fc){
  const due=num(S.taxDue); if(!due||due>=B.YEAR_DAYS-1) return null;     // no clerk in the last days of the year
  let amount=null, src='estimate';
  for(const fn of ['nextTax','taxBill','taxAmount']){
    if(typeof Econ[fn]!=='function') continue;
    try{ const r=Econ[fn](); if(typeof r==='number'&&isFinite(r)) amount=r; else if(r&&typeof r==='object') amount=firstNum(r.amount,r.total,r.bill); }catch(e){}
    if(amount!==null){ src='ledger'; break; }
  }
  let arrears=0, loanDue=0;
  if(amount===null){
    amount=Math.round((B.taxBase||80)*(S.diff==='legend'?1.25:S.diff==='story'?0.8:1));
    if(S.favor&&S.favor.satrap<=-30) amount=Math.round(amount*1.2);
    arrears=amountOf(S.arrears); amount+=arrears;
    const ln=loanInfo(); if(ln&&ln.due<=due){ loanDue=ln.repay; amount+=loanDue; }
  }
  const days=due-S.day, projected=Math.floor(S.darics-fc.burn*Math.max(0,days));
  return {day:due, days, amount:Math.round(amount), arrears, loanDue, projected,
    short:Math.max(0,Math.ceil(amount-projected)), shortNow:Math.max(0,Math.ceil(amount-S.darics)), src};
}
const KHANS=[['lion',8,15,'the Man-eater of the Reeds'],['thirst',19,26,'the Red Sands'],['azhdaha',31,38,'the Azhdaha of the Pass'],
  ['peri',43,50,'the Peri-Witch’s feast'],['owlad',55,62,'Owlad, Marchlord of Mazandaran'],['arzhang',67,74,'Arzhang Div'],['whitediv',79,88,'the White Div']];
const KHAN_ORD=['First','Second','Third','Fourth','Fifth','Sixth','Seventh'];   // no Roman numerals in player text
function khanWindows(){
  let st=null; try{ st=Campaign.state(); }catch(e){ st=null; }
  if(!st||typeof st!=='object') return [];     // no campaign module: no trials to foretell
  let list=Array.isArray(st)?st:(st.khans||st.windows||st.trials||st.list||null);
  if(list&&!Array.isArray(list)&&typeof list==='object') list=Object.keys(list).map(k=>Object.assign({key:k}, list[k]));
  const out=[];
  if(Array.isArray(list)&&list.length){
    list.forEach((w,i)=>{ if(!w||typeof w!=='object') return;
      const id=w.key||w.id||w.khan;
      let di=KHANS.findIndex(k=>k[0]===id); if(di<0) di=i;
      const def=KHANS[di]||[];
      const stt=String(w.status||w.state||'');
      const done=!!(w.cleared||w.done||w.won||w.complete||w.completed||w.beaten)||/clear|won|done|beaten/i.test(stt);
      out.push({ key:String(id||def[0]||('k'+i)), idx:di,
        start:firstNum(w.start,w.open,w.opens,w.from,w.startDay,w.windowStart,def[1]),
        end:firstNum(w.end,w.close,w.closes,w.to,w.endDay,w.windowEnd,def[2]),
        done, missed:!!w.missed||(!!w.closed&&!done)||/miss/i.test(stt),
        name:String(w.name||w.title||def[3]||id||'the trial'), retryDay:firstNum(w.retryDay,w.retryOn,w.nextTry) });
    });
  } else {
    const cl=st.cleared||st.done||st.won||[];
    KHANS.forEach((k,i)=>{ const done=Array.isArray(cl)?(cl.includes(k[0])||cl.includes(i)||cl.includes(i+1)):!!(cl&&cl[k[0]]);
      out.push({key:k[0], idx:i, start:k[1], end:k[2], done, missed:false, name:k[3], retryDay:null}); });
  }
  return out.filter(w=>w.start!==null&&w.end!==null).map(w=>Object.assign(w,{label:(KHAN_ORD[w.idx]||('Trial '+(w.idx+1)))+' Khan'}));
}
function staffInfo(fc){
  const st=S.staff||{};
  const hired=Object.keys(st).filter(k=>st[k]&&st[k].hired);
  const unpaidDays=firstNum(S.unpaidDays, S.flags&&S.flags.unpaidDays)||0;
  let who=null, leaveIn=null;
  hired.filter(k=>k!=='morshed'&&typeof st[k].loyalty==='number').forEach(k=>{ if(who===null||st[k].loyalty<st[who].loyalty) who=k; });
  if(who!==null&&st[who].loyalty<5) leaveIn=Math.max(0,Math.round(st[who].loyalty));
  else { who=null;
    if(unpaidDays>0){ const lv=['ashpaz','kaveh','hakim'].filter(k=>st[k]&&st[k].hired);
      if(lv.length){ const target=unpaidDays<15?15:(Math.floor(unpaidDays/5)+1)*5; leaveIn=target-unpaidDays; who=lv[lv.length-1]; } } }
  return {hired, unpaidDays, who, leaveIn, wages:fc.wages};
}
function perkPending(){
  let ids=[];
  try{ if(typeof Prog.pendingPerks==='function'){ const r=Prog.pendingPerks(); if(Array.isArray(r)) ids=r.map(x=>typeof x==='string'?x:(x&&(x.fid||x.id))).filter(Boolean); } }catch(e){}
  if(!ids.length&&Array.isArray(S.pendingPerks)) ids=S.pendingPerks.map(x=>typeof x==='string'?x:(x&&(x.fid||x.id))).filter(Boolean);
  const ms=men();
  if(!ids.length) return ms.filter(f=>{ const p=f.perkPending||f.pendingPerk||(f.prog&&(f.prog.pending||f.prog.perkPending)); return Array.isArray(p)?p.length>0:!!p; });
  return ms.filter(f=>ids.includes(f.id));
}
function forecast(){
  if(!S) return null;
  const ms=men(), n=ms.length, st=S.staff||{};
  const ash=st.ashpaz&&st.ashpaz.hired?(st.ashpaz.lvl||1):0;
  const bt=buildTiers(), mat=bt.matbakh||0, ab=bt.abanbar||0;
  let foodNeed=Math.max(0,n-ash); if(mat>0) foodNeed=r1(foodNeed*(1-0.15*mat));
  let rainy=false; try{ rainy=typeof isRainy==='function'?!!isRainy():rainyOn(S.day); }catch(e){}
  const waterIn=(rainy?2:0)+ab*2*(rainy?2:1), waterNet=Math.max(0,n-waterIn);
  const foodDays=foodNeed>0?Math.floor(S.food/foodNeed+1e-9):99;
  const waterDays=waterNet>0?Math.floor(S.water/waterNet+1e-9):99;
  let wages=0; for(const k in st){ const s=st[k]; if(s&&s.hired&&B.wage&&typeof B.wage[k]==='number') wages+=B.wage[k]+((s.lvl||1)-1); }
  const fp=price('food'), wp=price('water');
  const own=wages+foodNeed*fp+waterNet*wp;
  let burn=0, src='estimate';
  try{ const b=+Econ.dailyBurn(); if(b>0&&isFinite(b)){ burn=b; src='ledger'; } }catch(e){}
  if(!(burn>0)) burn=own;
  const fc={ n, ash, mat, foodNeed, waterNeed:n, waterIn, waterNet, rainy, foodDays, waterDays, wages, fp, wp,
    burn, burnOwn:own, burnSrc:src, coinDays:burn>0?Math.floor(Math.max(0,S.darics)/burn):99 };
  fc.tax=taxInfo(fc); fc.khans=khanWindows(); fc.loan=loanInfo(); fc.ultimatum=ultimatumInfo();
  return fc;
}

/* ---------- alert registry ---------- */
function define(d){
  if(!d||!d.id||typeof d.test!=='function') return;
  const tier=TRANK[d.tier]!=null&&d.tier!=='good'?d.tier:'info';
  const def={id:String(d.id), tier, test:d.test};
  const i=AL.defs.findIndex(x=>x.id===def.id);
  if(i>=0) AL.defs[i]=def; else { AL.order[def.id]=AL.defs.length; AL.defs.push(def); }
}
function culpritsOf(res){ return res&&Array.isArray(res.culprits)?res.culprits.filter(Boolean):[]; }
function refresh(){
  const t=now(); AL.lastRefresh=t;
  if(!S||S.ending||RT.mode==='title'||RT.mode==='ending'){
    if(Object.keys(AL.live).length) AL.live={};
    if(AL.summons.length||RT.mustAnswer){ AL.summons=[]; RT.mustAnswer=false; }
    render(); return activeIds();
  }
  ensureState(); syncLog(); detect();
  if(RT.mode!=='ludus'){ render(); return activeIds(); }     // frozen during a fight; resumes after
  const fc=forecast(); AL.fc=fc;
  for(const s of AL.summons.slice()){ if(s.until){ let ok=false; try{ ok=!!s.until(S); }catch(e){} if(ok) answer(s.id, true); } }
  const quiet=AL.quiet, fresh=[];
  for(const d of AL.defs){
    const cur=AL.live[d.id];
    let res=null;
    try{ res=d.test(S, !!cur, fc); }catch(e){ if(!AL.errs[d.id]){ AL.errs[d.id]=1; console.error('alert '+d.id+':', e&&e.stack||e); } res=null; }
    if(res&&typeof res==='object'&&res.label){
      const tier=TRANK[res.tier]!=null&&res.tier!=='good'?res.tier:d.tier;
      if(!cur){ AL.live[d.id]={res, tier, since:t, cycle:-1, bounce:!quiet}; if(!quiet) fresh.push(d.id); }
      else { const up=TRANK[tier]<TRANK[cur.tier]; cur.res=res; cur.tier=tier; cur.gone=0;
        if(up&&!quiet){ cur.bounce=true; fresh.push(d.id); }
        const cs=culpritsOf(res); if(cur.cycle>=cs.length) cur.cycle=-1; }
    } else if(cur){
      if(t-cur.since<T.minShowMs&&!cur.res.noLinger) cur.gone=cur.gone||t; else delete AL.live[d.id];
    }
  }
  AL.quiet=false;
  if(fresh.length) react(fresh);
  render();
  return activeIds();
}
function activeIds(){ return Object.keys(AL.live); }
function react(ids){
  let top=null, topPol=null;
  for(const id of ids){ const L=AL.live[id]; if(!L) continue;
    if(!top||TRANK[L.tier]<TRANK[top.tier]) top=L;
    if(!L.res.noPause&&(!topPol||TRANK[L.tier]<TRANK[topPol.tier])) topPol=L; }
  if(!top) return;
  snd(top.tier);
  if(!topPol||!S||RT.mode!=='ludus') return;
  if(typeof Coach!=='undefined'&&Coach.active&&Coach.mode==='guide') return;   // the tutorial holds the reins
  const pol=topPol.tier==='crit'?AL.cfg.crit:topPol.tier==='warn'?AL.cfg.warn:'never';
  if(pol==='pause'&&S.speed!==0){ S.speed=0; syncBars(); whisper('Paused — '+plain(topPol.res.label), topPol.tier); }
  else if(pol==='slow'&&S.speed>1){ S.speed=1; syncBars(); whisper('Slowed — '+plain(topPol.res.label), topPol.tier); }
}

/* ---------- the core catalog (SYSTEMS.md "Alerts") ---------- */
define({id:'summons', tier:'crit', test:()=>{ if(!AL.summons.length) return null; const s=AL.summons[0];
  return {label:s.label, detail:s.detail?esc(s.detail):'Time stands still until you answer.',
    fix:'Click here, or the red button in the top bar.', jump:()=>answerSummons(), icon:'bell',
    count:AL.summons.length>1?AL.summons.length:0, noPause:true, noLinger:true}; }});
define({id:'empty', tier:'crit', test:(S,was,fc)=>{ if(fc.n>0) return null;
  return {label:'No fighters in the house', detail:'Every post stands empty. Without men there are no purses and no Farr.',
    fix:'Gate ▸ Caravanserai — sign a man. The pit is free once you have one.', jump:'gate:serai', icon:'man'}; }});
define({id:'debt', tier:'crit', test:(S)=>{ if(!(S.darics<0)) return null;
  const bd=S.flags&&S.flags.brokeDays||0, left=Math.max(1,3-bd), owe=Math.ceil(-S.darics);
  return {label:`In debt: ${owe}d`, detail:`The purse is ${owe} darics below nothing.${bd>0?` Creditors take the deed in ${left} ${pl(left,'day')} if it stays so.`:''}`,
    fix:'Gate ▸ Pit — the fight is free and the purse is yours today.', jump:'gate:pit', icon:'seal'}; }});
define({id:'ultimatum', tier:'crit', test:(S,was,fc)=>{ const u=fc.ultimatum; if(!u) return null;
  return {label:u.days!==null?`Ultimatum: ${u.days} ${pl(u.days,'day')}`:'The Satrap’s ultimatum',
    detail:`Pay ${u.amount!==null?'<b>'+Math.round(u.amount)+'d</b> — ':''}everything owed${u.deadline!==null?` — by day ${u.deadline}`:''}, or the deed is seized.`,
    fix:'Every daric to the clerk: Pit fights, the Games, the sarraf at the Gate.', jump:'gate:ledger', icon:'seal'}; }});
define({id:'food', tier:'warn', test:(S,was,fc)=>{ if(fc.n===0||fc.foodNeed<=0) return null;
  const d=fc.foodDays, base={ detail:`${Math.floor(S.food)} bread in store · ${fc.n} ${pl(fc.n,'mouth')}${fc.ash?` (the Ashpaz feeds ${fc.ash})`:''} · −${fc.foodNeed} a day`,
    fix:`Gate ▸ Market — ${fc.fp*10}d buys 10 bread.`, jump:'gate:market', icon:'bread'};
  if(S.food<fc.foodNeed) return Object.assign(base,{tier:'crit', label:S.food<=0?'No bread! The men go hungry':'No bread for tomorrow'});
  if(d>(was?T.food.clear-1:T.food.warn)) return null;
  return Object.assign(base,{label:`Bread: ${d} ${pl(d,'day')}`}); }});
define({id:'water', tier:'warn', test:(S,was,fc)=>{ if(fc.n===0||fc.waterNet<=0) return null;
  const d=fc.waterDays, base={ detail:`${Math.floor(S.water)} water in the jars · ${fc.n} ${pl(fc.n,'throat')} · −${fc.waterNet} a day${fc.waterIn?` (rain brings ${fc.waterIn})`:''}`,
    fix:`Gate ▸ Market — ${fc.wp*10}d buys 10 water.`, jump:'gate:market', icon:'water'};
  if(S.water<fc.waterNet) return Object.assign(base,{tier:'crit', label:S.water<=0?'No water! The men thirst':'No water for tomorrow'});
  if(d>(was?T.food.clear-1:T.food.warn)) return null;
  return Object.assign(base,{label:`Water: ${d} ${pl(d,'day')}`}); }});
define({id:'tax', tier:'warn', test:(S,was,fc)=>{ const t=fc.tax; if(!t) return null;
  const extra=(t.arrears?` Includes ${t.arrears}d of arrears.`:'')+(t.loanDue?` Includes the sarraf’s ${t.loanDue}d.`:'');
  if(t.days<=1&&S.darics<t.amount) return {tier:'crit', label:`Tax at dawn: short ${t.shortNow}d`,
    detail:`The Satrap’s clerk comes at dawn for <b>${t.amount}d</b>. You hold ${Math.floor(S.darics)}.${extra}`,
    fix:'A Pit fight is free — win one today. Hold every other daric.', jump:'gate:pit', icon:'scales'};
  if(t.days<=T.tax.warn&&t.short>0) return {label:`Tax ${t.amount}d ${t.days===1?'at dawn':'in '+t.days+'d'} · short ${t.short}`,
    detail:`Due day ${t.day}. You hold ${Math.floor(S.darics)}; spending ~${Math.round(fc.burn)}d a day leaves about ${Math.max(0,t.projected)} by then.${extra}`,
    fix:'Pit fights (free) and the Games fill the purse; spend lightly until the clerk has been.', jump:'gate:pit', icon:'scales'};
  return null; }});
define({id:'neardeath', tier:'crit', test:()=>{
  const fs=men().filter(f=>f.wound>0&&f.hp<mhp(f)*T.nearDeathPct); if(!fs.length) return null;
  return {label:fs.length===1?`${fs[0].name} near death`:`${fs.length} men near death`,
    detail:fs.map(f=>`${esc(f.name)}: ${Math.floor(f.hp)}/${mhp(f)} health, wounded ${f.wound} ${pl(f.wound,'day')}`).join('<br>'),
    fix:'Keep him off the sand. Rest post, the Hakim, or Treat in his sheet.', culprits:fs.map(f=>f.id), icon:'skull'}; }});
define({id:'unpaid', tier:'warn', test:(S,was,fc)=>{ const s=staffInfo(fc);
  if(!s.hired.length||!fc.wages) return null;
  const broke=S.darics<fc.wages;
  if(!(s.unpaidDays>0)&&!(s.who&&s.leaveIn!==null&&broke)) return null;
  const who=s.who?staffName(s.who):'';
  return {label:s.unpaidDays>0?`Wages unpaid: ${s.unpaidDays} ${pl(s.unpaidDays,'day')}`:'Wages due, purse empty',
    detail:`${fc.wages}d a day in wages.${s.leaveIn!==null&&who?` ${cap1(who)} leaves in ${s.leaveIn} ${pl(s.leaveIn,'day')} unless paid.`:''}`,
    fix:'Coin in the purse pays them at dawn — a Pit fight is free.', jump:'gate:pit', icon:'drum'}; }});
define({id:'khan', tier:'warn', test:(S,was,fc)=>{
  const w=fc.khans.find(k=>!k.done&&!k.missed&&S.day>=k.start&&S.day<=k.end); if(!w) return null;
  const left=w.end-S.day;
  return {label:left<=0?`${w.label}: last day!`:`${w.label}: ${left+1} days left`,
    detail:`${esc(cap1(w.name))} waits. The window closes after day ${w.end}.${w.retryDay&&w.retryDay>S.day?` Your men may try again on day ${w.retryDay}.`:''}`,
    fix:'Open the trial scroll — check readiness, choose the party.', jump:'khan:'+w.key, icon:'mask'}; }});
define({id:'coin', tier:'warn', test:(S,was,fc)=>{ if(S.darics<0||!(fc.burn>0)) return null;
  if(fc.coinDays>(was?T.coin.clear-1:T.coin.warn)) return null;
  const d=fc.coinDays;
  return {label:d<=0?'Coin: not a day left':`Coin: ${d} ${pl(d,'day')} left`,
    detail:`${Math.floor(S.darics)}d in the purse · spending ~${Math.round(fc.burn)}d a day${fc.burnSrc==='ledger'?' (by the ledger)':` (wages ${fc.wages}, bread &amp; water ~${Math.round(fc.foodNeed*fc.fp+fc.waterNet*fc.wp)})`}`,
    fix:'Gate ▸ Pit — a free fight pays well. The Games pay more.', jump:'gate:pit', icon:'coin'}; }});
define({id:'arrears', tier:'warn', test:(S,was,fc)=>{ if(fc.ultimatum) return null; const a=Math.round(amountOf(S.arrears)); if(!(a>0)) return null;
  return {label:`Arrears: ${a}d owed`, detail:`Unpaid tax rides on the next bill${fc.tax?` (day ${fc.tax.day})`:''}. Miss that one too and the Satrap sends an ultimatum.`,
    fix:'Build the purse before the clerk returns.', jump:'gate:ledger', icon:'scales'}; }});
define({id:'loan', tier:'warn', test:(S,was,fc)=>{ const l=fc.loan; if(!l) return null; const days=l.due-S.day;
  if(days>5) return null;
  return {tier:days<=3&&S.darics<l.repay?'warn':'info', label:`Sarraf: ${l.repay}d by day ${l.due}`,
    detail:`The money-lender expects ${l.repay} darics ${dayWord(days)}. Unpaid, it lands on the tax bill.`,
    fix:'Keep the repayment in the purse.', jump:'gate:ledger', icon:'bag'}; }});
define({id:'unhappy', tier:'warn', test:(S,was)=>{
  const lim=was?T.del.clear-1:T.del.warn, fs=men().filter(f=>f.stats&&f.stats.del<=lim).sort((a,b)=>a.stats.del-b.stats.del);
  if(!fs.length) return null;
  return {label:fs.length===1?`Low heart: ${fs[0].name}`:`${fs.length} men losing heart`,
    detail:fs.map(f=>`${esc(f.name)}: Del ${Math.floor(f.stats.del)}`).join('<br>')+'<br>A man with no heart for it may walk out of the gate.',
    fix:'Wins, mercy in the arena, full bellies, a Poet-Soul or the ringdove lift the heart.', culprits:fs.map(f=>f.id), icon:'heart'}; }});
define({id:'nofit', tier:'info', test:(S,was,fc)=>{ const ms=men(); if(!ms.length||ms.some(isFit)) return null;
  const soon=S.nextGamesDay&&S.nextGamesDay-S.day<=2;
  const hurt=ms.filter(f=>f.wound>0||f.hp<mhp(f)*0.35);
  return {tier:soon?'warn':'info', label:soon?'No man fit for the games':'No man fit to fight',
    detail:`${nameList(ms)} — all hurt or resting.${soon?` The games come ${dayWord(S.nextGamesDay-S.day)}.`:''}`,
    fix:'Rest posts and the Hakim mend them. A fresh man from the Caravanserai fights at once.', culprits:hurt.map(f=>f.id), jump:hurt.length?'fighter':'gate:serai', icon:'man'}; }});
define({id:'games', tier:'info', test:(S)=>{ const gi=S.gamesInfo; if(!S.nextGamesDay||!gi||S.nextGamesDay-S.day!==1) return null;
  return {label:`Games at dawn: ${gi.houseName}`, detail:`${gi.n} against ${gi.n}, ${gi.type==='blood'?'<b>a blood match</b>':'an honor match'} · purse ${gi.purse}d.`,
    fix:'Rest your best men and mend their blades tonight.', jump:'games', icon:'blades'}; }});
define({id:'perk', tier:'info', test:()=>{ const fs=perkPending(); if(!fs.length) return null;
  return {label:fs.length===1?`Perk to choose: ${fs[0].name}`:`${fs.length} perks to choose`, detail:`${nameList(fs)} ${fs.length===1?'has':'have'} grown and must choose a path.`,
    fix:'Open his sheet and pick one.', culprits:fs.map(f=>f.id), jump:'perk', icon:'star'}; }});
define({id:'built', tier:'info', test:(S)=>{ const b=(S.alerts&&S.alerts.built||[]).filter(x=>S.day-x.day<=1); if(!b.length) return null; const x=b[b.length-1];
  return {label:`${cap1(BNAME[x.k]||x.k)} finished`, detail:b.map(y=>`${cap1(BNAME[y.k]||y.k)} — tier ${y.tier}, day ${y.day}`).join('<br>'),
    fix:'The builders await new orders.', jump:'build', icon:'hammer'}; }});
define({id:'wounded', tier:'info', test:()=>{
  const fs=men().filter(f=>f.wound>0&&!(f.hp<mhp(f)*T.nearDeathPct)).sort((a,b)=>b.wound-a.wound); if(!fs.length) return null;
  return {label:fs.length===1?`${fs[0].name} wounded`:`${fs.length} men wounded`, detail:fs.map(f=>`${esc(f.name)}: ${f.wound} ${pl(f.wound,'day')} to mend`).join('<br>'),
    fix:S.staff&&S.staff.hakim&&S.staff.hakim.hired?'The Hakim tends them at dawn; Treat in a sheet speeds it.':'Rest heals slowly. Hire the Hakim (his tent), or Treat in the sheet.',
    culprits:fs.map(f=>f.id), icon:'drop'}; }});
define({id:'worn', tier:'info', test:()=>{
  if(S.staff&&S.staff.kaveh&&S.staff.kaveh.hired&&S.staff.kaveh.lvl>=2) return null;     // Kaveh mends every blade at dawn
  const fs=men().filter(f=>f.wcond<T.wornPct); if(!fs.length) return null;
  return {label:fs.length===1?`Worn blade: ${fs[0].name}`:`${fs.length} blades worn`, detail:fs.map(f=>`${esc(f.name)}: edge ${Math.round(f.wcond)}%`).join('<br>')+'<br>A worn edge bites up to 30% softer.',
    fix:`Repair in his sheet (${B.repairCost||5}d) — Kaveh at level 2 mends every blade at dawn.`, culprits:fs.map(f=>f.id), icon:'blade'}; }});
define({id:'idle', tier:'info', test:()=>{ const fs=men().filter(f=>f.training==='idle'&&isFit(f)); if(!fs.length) return null;
  return {label:fs.length===1?`${fs[0].name} stands idle`:`${fs.length} men idle`, detail:`${nameList(fs)} ${fs.length===1?'has':'have'} no drill.`,
    fix:'Open his sheet and choose a drill — the post does the rest.', culprits:fs.map(f=>f.id), icon:'idle'}; }});

/* ---------- observers: letters for things that would otherwise pass unseen ---------- */
function detect(){
  const A=S.alerts, sn=A.seen;
  const ids=S.roster.map(f=>f&&f.id).filter(Boolean);
  for(const f of S.roster){ if(!f) continue;
    if(f.dead&&!sn.dead.includes(f.id)){ sn.dead.push(f.id);
      const cls=B.classes&&B.classes[f.cls]?B.classes[f.cls].n:'Pahlevan';
      farman({tier:'crit', title:`${f.name} has fallen`, cat:'fights', icon:'skull', key:'dead:'+f.id,
        body:`<b>${esc(f.name)}</b>${f.epithet?` “${esc(f.epithet)}”`:''}, ${esc(cls)} of the house — ${f.wins||0} ${pl(f.wins||0,'win')}, ${f.losses||0} ${pl(f.losses||0,'loss','losses')}${f.kills?`, ${f.kills} slain`:''}.<br>The drum played the long farewell, and the whole house stood for him.`}); } }
  for(const id of sn.roster){ if(ids.includes(id)) continue;
    const nm=sn.names[id]||'A fighter';
    if(AL.released[id]) delete AL.released[id];
    else if(!sn.dead.includes(id)) farman({tier:'warn', title:`${nm} is gone`, cat:'house', icon:'man', key:'gone:'+id,
      body:`${esc(nm)}’s bed is empty and his belt is gone from its peg. No one saw him leave; everyone knew he might.`}); }
  // a release click only counts if the man really left: one the master kept (the confirm was cancelled) is
  // still here, and his later disappearance is news again
  for(const id in AL.released) if(ids.includes(id)) delete AL.released[id];
  sn.roster=ids; const names={}; S.roster.forEach(f=>{ if(f) names[f.id]=f.name; }); sn.names=names;
  for(const k in (S.staff||{})){ const h=!!(S.staff[k]&&S.staff[k].hired);
    if(sn.staff[k]&&!h) farman({tier:'warn', title:`${cap1(staffName(k))} has left the house`, cat:'house', icon:'drum', jump:'staff:'+k, key:'staff:'+k+':'+S.day,
      body:`${cap1(esc(staffName(k)))} packed his tools and walked out through the gate. He may be hired again — at the usual price.`});
    sn.staff[k]=h; }
  const gi=S.gamesInfo;
  if(S.nextGamesDay&&gi&&gi.day&&sn.gamesDay!==gi.day){ sn.gamesDay=gi.day;
    farman({tier:'info', title:`${gi.houseName} challenges you`, cat:'fights', icon:'blades', jump:'games', key:'games:'+gi.day,
      expires:Math.max(1,gi.day-S.day), body:gamesBody(gi)}); }
  if(S.candDay!==sn.candDay){ sn.candDay=S.candDay;
    const good=(S.candidates||[]).filter(c=>c&&c.f&&(c.kind==='hero'||c.kind==='duelist'||c.kind==='gada'||c.price===0));
    if(good.length&&men().length<((typeof Prog.rosterCap==='function'&&+Prog.rosterCap())||B.rosterCap||8)){
      const vol=good.some(c=>c.price===0);
      farman({tier:'good', title:vol?'A volunteer at the gate':'Strong men at the caravanserai', cat:'house', icon:'gate', jump:'gate:serai', key:'cand:'+S.day, expires:B.candidatesRefresh||3,
        body:good.map(c=>`<b>${esc(c.f.name)}</b> — ${esc(c.kindName||'')}${c.price===0?' (asks only for a bed)':`, ${c.price}d`}`).join('<br>')}); } }
  const bt=buildTiers();
  for(const k in bt){ const was=sn.build[k]||0;
    if(bt[k]>was){ A.built.push({k, tier:bt[k], day:S.day}); journal(`${cap1(BNAME[k]||k)} raised to tier ${bt[k]}.`,'good','house'); }
    sn.build[k]=bt[k]; }
  if(A.built.length>6) A.built.splice(0,A.built.length-6);
}
function gamesBody(gi){
  const best=men().filter(isFit).sort((a,b)=>pow(b)-pow(a)).slice(0,gi.n);
  return `${esc(gi.boss||'Their master')} sends word: on <b>day ${gi.day}</b>, ${gi.n} of theirs against ${gi.n} of yours — ${gi.type==='blood'?'<b>a blood match</b>':'an honor match'}. Purse ${gi.purse} darics.<br>`+
    (gi.opps||[]).map(o=>`<b>${esc(o.name)}</b>, ${esc(B.classes[o.cls]?B.classes[o.cls].n:'')} — power ${Math.round(pow(o))}`).join('<br>')+
    `<br><span class="muted">Your best: ${best.length?best.map(f=>`${esc(f.name)} (${Math.round(pow(f))})`).join(', '):'no man fit today'}</span>`;
}

/* ---------- farmans: one-off event letters ---------- */
function farman(o){
  if(!o) return null;
  if(typeof o==='string') o={title:o};
  if(!S){ whisper(o.title||o.body||''); return null; }
  const A=ensureState();
  const tier=TRANK[o.tier]!=null?o.tier:'info';
  const title=plain(o.title||'A letter for the house').slice(0,90), body=String(o.body==null?'':o.body);
  const key=o.key?String(o.key):null;
  const dup=A.farmans.find(f=>key?f.key===key:(f.day===S.day&&f.title===title));
  if(dup) return dup.id;
  const id='fm'+(++A.seq);
  const life=num(o.expires)!==null?Math.max(1,num(o.expires)):(T.letterLife[tier]||4);
  const fm={id, tier, title, body, cat:CATS.includes(o.cat)?o.cat:guessCat(title+' '+plain(body)), day:S.day, exp:S.day+life,
    read:false, jump:typeof o.jump==='string'?o.jump:null, icon:typeof o.icon==='string'?o.icon:null, key};
  if(typeof o.jump==='function') AL.jumpFns[id]=o.jump;
  A.farmans.push(fm);
  trimLetters();
  const bodyTxt=plain(body.replace(/<br\s*\/?>/gi,' · ')).trim();
  journal(title+(bodyTxt?' — '+bodyTxt:''), tier, fm.cat, {farman:id});
  if(!AL.quiet){ snd('parchment'); snd(tier); }
  if(o.pause&&!AL.quiet&&S.speed!==0&&RT.mode==='ludus'){ const pol=tier==='crit'?AL.cfg.crit:tier==='warn'?AL.cfg.warn:'never';
    if(pol==='pause'){ S.speed=0; syncBars(); } else if(pol==='slow'&&S.speed>1){ S.speed=1; syncBars(); } }
  AL.newLetter=id;
  renderLetters();
  return id;
}
function trimLetters(){
  const F=S.alerts.farmans;
  while(F.length>T.maxLetters){ let i=F.findIndex(f=>f.tier!=='crit'); if(i<0) i=0; const gone=F.splice(i,1)[0]; delete AL.jumpFns[gone.id]; }
}
function findLetter(id){ return S&&S.alerts?S.alerts.farmans.find(f=>f.id===id):null; }
function dismiss(id, rustle){
  if(!S||!S.alerts) return;
  const n=S.alerts.farmans.length;
  S.alerts.farmans=S.alerts.farmans.filter(f=>f.id!==id); delete AL.jumpFns[id];
  if(S.alerts.farmans.length!==n&&rustle) snd('parchment');
  hideTip(); renderLetters();
}
function openLetter(id){
  const fm=findLetter(id); if(!fm||!S) return;
  if(RT.mode!=='ludus'){ whisper('After the bout, master.'); return; }
  fm.read=true;
  const can=!!(fm.jump||AL.jumpFns[id]);
  openModal(`<div class="al-ltseal">${icon('seal')}</div>
    <div class="al-ltkicker">${fm.tier==='crit'?'Urgent letter':fm.tier==='warn'?'A troubling letter':fm.tier==='good'?'Good tidings':'A letter'} · day ${fm.day} · ${CATN[fm.cat]||'the house'}</div>
    <h2>${esc(fm.title)}</h2>
    <div class="story">${fm.body||''}</div>
    <div class="rowflex al-ltbtns">
      ${can?`<button class="pixbtn gold" data-a="farmango" data-v="${fm.id}">Go there</button>`:''}
      <button class="pixbtn" data-a="closemodal">Keep it</button>
      <button class="pixbtn dark" data-a="farmandrop" data-v="${fm.id}">Fold it away</button>
    </div>`, {cls:'al-lettermodal al-t-'+fm.tier});
  snd('parchment'); renderLetters();
}

/* ---------- summons: time holds until the master answers ---------- */
function mustAnswer(label, fn, opts){
  if(label&&typeof label==='object'){ opts=label; label=opts.label; fn=opts.fn||fn; }
  opts=opts||{};
  const id=String(opts.id||('sum:'+(label||'summons')));
  const item={ id, label:plain(label||'The summons').slice(0,60), fn:typeof fn==='function'?fn:null, detail:opts.detail?plain(opts.detail):'',
    keep:!!opts.keep, until:typeof opts.until==='function'?opts.until:null, day:S?S.day:0 };
  const ex=AL.summons.find(s=>s.id===id);
  if(ex) Object.assign(ex,item);
  else { AL.summons.push(item); snd('bell'); journal(`Summons: ${item.label}.`,'warn'); }
  RT.mustAnswer=true;
  if(typeof syncBars==='function'&&S) syncBars();
  refresh();
  return id;
}
function answer(id, silent){
  const i=id==null?0:AL.summons.findIndex(s=>s.id===id);
  if(i<0||!AL.summons.length) return false;
  AL.summons.splice(i,1); RT.mustAnswer=AL.summons.length>0;
  if(!silent){ if(typeof syncBars==='function'&&S) syncBars(); refresh(); }
  else if(typeof syncBars==='function'&&S) syncBars();
  return true;
}
function answerSummons(){
  if(!AL.summons.length){ if(RT.mustAnswer){ RT.mustAnswer=false; syncBars(); } return; }
  if(RT.mode!=='ludus'||RT.modal){ whisper('Finish what is before you first.'); return; }
  const s=AL.summons[0];
  if(!s.keep) AL.summons.shift();
  RT.mustAnswer=AL.summons.length>0;
  if(s.fn){ try{ s.fn(); }catch(e){ console.error('summons '+s.id+':', e&&e.stack||e); } }
  syncBars(); refresh();
}
HOOKS.topbar.push(()=>{
  const tb=$('topbar'), on=!!(RT.mustAnswer&&AL.summons.length&&S&&RT.mode==='ludus');
  if(tb) tb.classList.toggle('al-summoning', on);
  if(!on) return '';
  const s=AL.summons[0], more=AL.summons.length>1?` (${AL.summons.length})`:'';
  return `<span class="al-sumwrap"><button class="pixbtn small al-summons" data-a="alsummon" title="${esc(s.label+(s.detail?' — '+s.detail:'')+' · time stands still until you answer (Enter)')}">Answer the summons${more} ▸</button></span>`;
});

/* ---------- navigation: where each fix lives ---------- */
const GATE_BUILTIN=['serai','market','bless','pit','ledger'];
function gateTabKey(rx){ const g=GATE_TABS.find(g=>rx.test(g.key)||rx.test(String(g.label||''))); return g?g.key:null; }
function tryCall(obj, fns, ...args){ for(const n of fns){ if(obj&&typeof obj[n]==='function'){ try{ if(obj[n](...args)!==false) return true; }catch(e){ console.error(n+':', e&&e.stack||e); return true; } } } return false; }
function openFighter(id){ const f=S.roster.find(x=>x.id===id&&!x.dead); if(!f) return false; closePanel(); openFighterPanel(f.id); return true; }
function jump(desc, culprit){
  if(!S) return false;
  if(RT.mode!=='ludus'){ whisper('After the bout, master.'); return false; }
  if(RT.modal) return false;
  if(typeof desc==='function'){ try{ desc(culprit); }catch(e){ console.error('alert jump:', e&&e.stack||e); } return true; }
  const s=String(desc||''), ci=s.indexOf(':'), kind=ci<0?s:s.slice(0,ci), arg=ci<0?'':s.slice(ci+1);
  switch(kind){
    case 'gate': { let k=arg||'serai'; if(k==='ledger'){ const alt=gateTabKey(/ledger|daftar/i); if(alt) k=alt; }
      if(!GATE_BUILTIN.includes(k)&&!GATE_TABS.some(g=>g.key===k)) k='serai';
      openGatePanel(k); return true; }
    case 'staff': if(S.staff&&S.staff[arg]){ openStaffPanel(arg); return true; } break;
    case 'fighter': if(openFighter(arg||culprit)) return true; break;
    case 'perk': { const f=S.roster.find(x=>x.id===(arg||culprit));
      if(f&&tryCall(Prog,['openPerk','openPerkChoice','choosePerk','perkModal'],f)) return true;
      if(openFighter(arg||culprit)) return true; break; }
    case 'roster': openRosterPanel(); return true;
    case 'settings': openSettingsPanel(); return true;
    case 'journal': openGatePanel('journal'); return true;
    case 'games': return openGamesPreview();
    case 'khan': { if(tryCall(Campaign,['openScroll','openKhan','openKhanScroll','open','openPanel','show'],arg)) return true;
      const k=gateTabKey(/khan|campaign|haft|trial/i); if(k){ openGatePanel(k); return true; }
      AL.jf='campaign'; openGatePanel('journal'); return true; }
    case 'build': { if(tryCall(Prog,['openBuild','openBuilders','openBuildPanel','openBuildings'])) return true;
      const k=gateTabKey(/build/i); if(k){ openGatePanel(k); return true; }
      openRosterPanel(); return true; }
  }
  if(culprit&&openFighter(culprit)) return true;
  return false;
}
function openGamesPreview(){
  const gi=S.gamesInfo; if(!gi||!S.nextGamesDay){ whisper('No games are called yet.'); return false; }
  openModal(`<div class="al-ltseal">${icon('blades')}</div>
    <div class="al-ltkicker">Herald’s notice · the games come ${dayWord(gi.day-S.day)}</div>
    <h2>${esc(gi.houseName)}</h2>
    <div class="story">${gamesBody(gi)}</div>
    <div class="rowflex al-ltbtns"><button class="pixbtn gold" data-a="closemodal">Understood</button></div>`, {cls:'al-lettermodal al-t-info'});
  return true;
}
function activate(id, dir){
  const L=AL.live[id]; if(!L) return;
  const r=L.res, cs=culpritsOf(r);
  if(cs.length){ L.cycle=L.cycle<0?(dir>0?0:cs.length-1):((L.cycle+dir)%cs.length+cs.length)%cs.length;
    jump(r.jump||'fighter', cs[L.cycle]); }
  else if(dir>0) jump(r.jump);
  if(AL.tip&&AL.tip.kind==='row'&&AL.tip.id===id) showTip(AL.tip.el,'row',id);
}

/* ---------- DOM: the alert stack (right side of the hall), the letters, the omen strip ---------- */
const stackEl=$('alertstack'), stripEl=$('omenstrip');
let rowsEl=null, lettersEl=null, tipEl=null;
if(stackEl){
  const stage=$('stage'); if(stage&&stackEl.parentNode!==stage) stage.appendChild(stackEl);
  stackEl.innerHTML='<div class="al-rows"></div><div class="al-letters" aria-label="Letters"></div>';
  rowsEl=stackEl.firstChild; lettersEl=stackEl.lastChild; stackEl.hidden=true;
}
if(stripEl){ const tb=$('topbar'); if(tb&&tb.nextSibling!==stripEl) tb.after(stripEl); stripEl.hidden=true; }
tipEl=document.createElement('div'); tipEl.id='altip'; tipEl.setAttribute('role','tooltip'); document.body.appendChild(tipEl);

function syncVis(){
  const inGame=!!S&&!S.ending&&(RT.mode==='ludus'||RT.mode==='arena');
  if(stackEl){ const show=inGame&&RT.mode==='ludus'; if(stackEl.hidden===show) stackEl.hidden=!show;
    stackEl.classList.toggle('al-compact', !!RT.panel); }
  if(stripEl){ const tb=$('topbar'); const show=inGame&&!!tb&&!tb.hidden; if(stripEl.hidden===show) stripEl.hidden=!show;
    stripEl.classList.toggle('al-dim', RT.mode==='arena'); }
  if(!inGame||RT.mode!=='ludus'){ if(AL.tip) hideTip(); AL.hover=null; }
  // a hovered node that was re-rendered away never sends mouseout — don't leave its card hanging
  if(AL.tip&&(!AL.tip.el.isConnected||AL.tip.el.closest('[hidden]'))) hideTip();
}
function render(){ syncVis(); renderRows(); renderLetters(); renderStrip(); }
function renderRows(){
  if(!rowsEl) return;
  const ids=Object.keys(AL.live).sort((a,b)=>TRANK[AL.live[a].tier]-TRANK[AL.live[b].tier]||(AL.order[a]||0)-(AL.order[b]||0));
  const anyCrit=ids.some(id=>AL.live[id].tier==='crit');
  let info=0; const rows=[];
  for(const id of ids){ const L=AL.live[id];
    if(L.tier==='info'){ if(anyCrit||!AL.cfg.info) continue; if(++info>T.maxInfo) continue; }
    rows.push(id); }
  let more=0;
  if(!AL.expanded&&rows.length>T.maxRows){ more=rows.length-(T.maxRows-1); rows.length=T.maxRows-1; }
  if(more||AL.expanded&&rows.length>T.maxRows) rows.push('__more');
  const keep=new Set(rows); let prev=null;
  for(const id of rows){
    let el=AL.rowEls[id];
    if(!el){ el=document.createElement('div'); el.className='al-row'; el.dataset.v=id; el.setAttribute('role','button');
      el.innerHTML='<span class="al-ic"></span><span class="al-lbl"></span><span class="al-n"></span>'; AL.rowEls[id]=el; }
    if(id==='__more'){
      el.dataset.a='almore'; el.className='al-row more';
      set(el.children[0], icon('more'),'_ic','more'); setTxt(el.children[1], AL.expanded?'Fold the list':`+${more} more`); setTxt(el.children[2],'');
      el.children[2].hidden=true;
    } else {
      const L=AL.live[id], r=L.res, cs=culpritsOf(r), n=r.count||(cs.length>1?cs.length:0);
      el.dataset.a='alert';
      const cls='al-row '+L.tier+(L.gone?' al-gone':'');
      if(el._cls!==cls){ el.className=cls+(el.classList.contains('al-in')?' al-in':''); el._cls=cls; }
      set(el.children[0], icon(r.icon||'dot', TIERCOL[L.tier]), '_ic', (r.icon||'dot')+L.tier);
      setTxt(el.children[1], plain(r.label));
      setTxt(el.children[2], n?String(n):''); el.children[2].hidden=!n;
      el.setAttribute('aria-label', plain(r.label));
      if(L.bounce){ L.bounce=false; el.classList.remove('al-in'); void el.offsetWidth; el.classList.add('al-in'); el._bt=now(); }
      else if(el._bt&&now()-el._bt>700){ el.classList.remove('al-in'); el._bt=0; }
    }
    const want=prev?prev.nextSibling:rowsEl.firstChild;
    if(want!==el) rowsEl.insertBefore(el,want);
    prev=el;
  }
  for(const id in AL.rowEls) if(!keep.has(id)){ AL.rowEls[id].remove(); delete AL.rowEls[id]; if(AL.tip&&AL.tip.id===id) hideTip(); }
}
function set(el, html, k, sig){ if(el[k]!==sig){ el.innerHTML=html; el[k]=sig; } }
function setTxt(el, s){ if(el.textContent!==s) el.textContent=s; }
function renderLetters(){
  if(!lettersEl) return;
  const F=S&&S.alerts&&RT.mode==='ludus'&&!S.ending?S.alerts.farmans:[];
  const keep=new Set();
  let prev=null;
  for(let i=F.length-1;i>=0;i--){ const fm=F[i]; keep.add(fm.id);
    let el=AL.letterEls[fm.id];
    if(!el){ el=document.createElement('div'); el.dataset.a='farman'; el.dataset.v=fm.id; el.setAttribute('role','button');
      el.innerHTML=`<span class="al-lsc">${icon('letter', TIERCOL[fm.tier]||TIERCOL.info)}</span>`+
        (fm.icon&&ICONS[fm.icon]&&fm.icon!=='letter'?`<span class="al-lbi">${icon(fm.icon, TIERCOL[fm.tier])}</span>`:'');
      AL.letterEls[fm.id]=el; if(AL.newLetter===fm.id&&!AL.quiet) el.classList.add('al-in'); }
    const cls='al-letter '+fm.tier+(fm.read?' read':' unread')+(el.classList.contains('al-in')?' al-in':'');
    if(el.className!==cls) el.className=cls;
    el.setAttribute('aria-label', 'Letter: '+fm.title);
    const want=prev?prev.nextSibling:lettersEl.firstChild;
    if(want!==el) lettersEl.insertBefore(el,want);
    prev=el;
  }
  AL.newLetter=null;
  for(const id in AL.letterEls) if(!keep.has(id)){ AL.letterEls[id].remove(); delete AL.letterEls[id]; if(AL.tip&&AL.tip.id===id) hideTip(); }
}

/* ---- the 7-day omen strip (today .. +6) ---- */
function omensFor(day, fc){
  const o=[]; let khanOn=false, bad=false;
  const t=fc&&fc.tax;
  if(t&&t.day===day){ o.push({pri:2, icon:'scales', text:`The Satrap’s tax: ${t.amount}d${t.short>0?` — you’d be ~${t.short} short`:''}`, jump:'gate:ledger'}); if(t.short>0) bad=true; }
  const gi=S.gamesInfo;
  if(S.nextGamesDay===day&&gi) o.push({pri:3, icon:'blades', text:`Games vs ${gi.houseName} — ${gi.n} v ${gi.n}, ${gi.type==='blood'?'blood match':'honor match'}, purse ${gi.purse}d`, jump:'games'});
  for(const w of (fc&&fc.khans)||[]){ if(w.done||w.missed) continue;
    if(day>=w.start&&day<=w.end) khanOn=true;
    if(day===w.start) o.push({pri:1, icon:'mask', text:`${w.label} opens — ${cap1(w.name)}`, jump:'khan:'+w.key});
    else if(day===w.end) o.push({pri:1, icon:'mask', text:`${w.label}: last day to face ${w.name}`, jump:'khan:'+w.key}); }
  const u=fc&&fc.ultimatum; if(u&&u.deadline===day){ o.push({pri:0, icon:'seal', text:'The ultimatum ends — pay, or lose the deed', jump:'gate:ledger'}); bad=true; }
  const ln=fc&&fc.loan; if(ln&&ln.due===day&&!(t&&t.day===day)) o.push({pri:4, icon:'bag', text:`The sarraf expects ${ln.repay}d`, jump:'gate:ledger'});
  if(day>1&&(day-1)%24===0&&day<=B.YEAR_DAYS){ const si=Math.floor((day-1)/24)%4, sn=(typeof SEASONS!=='undefined'&&SEASONS[si])||['Spring','Summer','Autumn','Winter'][si];
    o.push({pri:6, icon:['sprout','sun','leaf','snow'][si], text:`${sn} begins${si===2?' — the rains return':''}`}); }
  if(day===(S.candDay||0)+(B.candidatesRefresh||3)&&day>S.day) o.push({pri:7, icon:'gate', text:'A caravan brings new faces to the caravanserai', jump:'gate:serai'});
  if(day===B.YEAR_DAYS){ const need=B.finaleFameNeed||60; o.push({pri:0, icon:'sprout', text:`Nowruz — the Grand Tournament (Farr ${Math.floor(S.farr)}/${need}${fc&&fc.khans.length?`, trials cleared ${fc.khans.filter(k=>k.done).length}`:''})`}); }
  if(day===S.day&&AL.summons.length) o.push({pri:-1, icon:'bell', text:`Summons: ${AL.summons[0].label}`, jump:()=>answerSummons()});
  o.sort((a,b)=>a.pri-b.pri);
  return {day, o, khanOn, bad, rain:rainyOn(day), off:day>B.YEAR_DAYS};
}
function dawnDefault(){ const left=B.YEAR_DAYS-S.day; return {html:`Day ${S.day} · ${left>0?`${left} days to Nowruz`:'Nowruz'} · the drum sounds at dawn`, cls:''}; }
function renderStrip(){
  if(!stripEl||!S||stripEl.hidden) return;
  const fc=AL.fc||forecast(), days=[];
  for(let d=S.day; d<S.day+7; d++) days.push(omensFor(d, fc));
  const A=S.alerts||{}, dw=A.dawn&&A.dawn.day===S.day?A.dawn:null;
  const sig=JSON.stringify([days.map(x=>[x.day,x.o.map(y=>y.text),x.khanOn,x.bad,x.rain]), dw&&dw.html, S.day]);
  AL.omens=days;
  if(sig===AL.omenSig) return; AL.omenSig=sig;
  if(AL.tip&&stripEl.contains(AL.tip.el)) hideTip();
  const wh=dw||dawnDefault();
  stripEl.innerHTML=`<div class="al-omens">${days.map(x=>`<div class="al-omen${x.day===S.day?' today':''}${x.rain?' rain':''}${x.khanOn?' khan':''}${x.bad?' bad':''}${x.o.length?' has':''}${x.off?' off':''}" data-a="alomen" data-v="${x.day}"${x.day===S.day?' aria-current="date"':''}>
      <span class="al-od">${x.off?'·':x.day}</span><span class="al-oi">${x.o.slice(0,2).map(y=>icon(y.icon)).join('')}</span></div>`).join('')}</div>
    <div class="al-whisper ${wh.cls||''}" data-tip="dawn">${wh.html}</div>
    <button class="pixbtn small al-jbtn" data-a="gate" data-v="journal" title="The house journal (J)">Journal</button>`;
}

/* ---- tooltips (one shared parchment card; never blocks clicks) ---- */
function tipHTML(kind, id){
  if(kind==='row'){
    if(id==='__more') return `<div class="h">More alerts</div><div class="f">${AL.expanded?'Click to fold the list again.':'Click to show every alert.'}</div>`;
    const L=AL.live[id]; if(!L) return '';
    const r=L.res, cs=culpritsOf(r);
    let hint='click: go there';
    if(cs.length>1) hint=`click: next man${L.cycle>=0?` (${L.cycle+1}/${cs.length})`:` (1 of ${cs.length})`} · right-click: back`;
    else if(cs.length===1) hint='click: open his sheet';
    return `<div class="h ${L.tier}">${icon(r.icon||'dot', TIERCOL[L.tier])}<span>${esc(plain(r.label))}</span></div>
      ${r.detail?`<div class="f">${r.detail}</div>`:''}${r.fix?`<div class="x">▸ ${r.fix}</div>`:''}
      <div class="m">“${esc(flavour(id,r))}” — the Morshed</div><div class="k">${hint}</div>`;
  }
  if(kind==='letter'){ const fm=findLetter(id); if(!fm) return '';
    return `<div class="h ${fm.tier}">${icon('letter', TIERCOL[fm.tier])}<span>${esc(fm.title)}</span></div>
      <div class="f">Day ${fm.day} · ${CATN[fm.cat]||'the house'}${fm.read?' · read':''}</div><div class="k">click: read · right-click: fold it away</div>`; }
  if(kind==='omen'){ const d=+id, x=(AL.omens||[]).find(y=>y.day===d); if(!x) return '';
    return `<div class="h">Day ${d}${d===S.day?' · today':` · ${dayWord(d-S.day)}`}</div>
      ${x.o.length?x.o.map(y=>`<div class="f">${icon(y.icon)} ${esc(y.text)}</div>`).join(''):'<div class="f muted">Nothing foretold.</div>'}
      ${x.khanOn?'<div class="f">A trial window is open.</div>':''}${x.rain?'<div class="f">Rain fills the jars.</div>':''}
      ${x.o.some(y=>y.jump)?'<div class="k">click: open</div>':''}`; }
  if(kind==='dawn'){ const L=(S.alerts&&S.alerts.dawnLog)||[];
    return `<div class="h">Dawn ledger</div>${L.length?L.slice().reverse().map(l=>`<div class="f">${l}</div>`).join(''):'<div class="f">The first dawn line comes tomorrow.</div>'}
      <div class="k">every daric in and out is in the journal</div>`; }
  return '';
}
function showTip(el, kind, id){
  if(!tipEl||!el) return;
  const h=tipHTML(kind,id); if(!h){ hideTip(); return; }
  tipEl.innerHTML=h; tipEl.className='on al-tip-'+kind; AL.tip={el, kind, id};
  const r=el.getBoundingClientRect(), W=window.innerWidth||1024, H=window.innerHeight||768;
  const tw=tipEl.offsetWidth||260, th=tipEl.offsetHeight||120;
  let x,y;
  if(kind==='row'||kind==='letter'){ x=r.left-tw-8; y=r.top; if(x<6) x=Math.min(W-tw-6, r.right+8); }
  else { x=r.left; y=r.bottom+6; }
  x=clamp(x,6,Math.max(6,W-tw-6)); y=clamp(y,6,Math.max(6,H-th-6));
  tipEl.style.left=Math.round(x)+'px'; tipEl.style.top=Math.round(y)+'px';
  if(kind==='row'){ const L=AL.live[id]; const cs=L?culpritsOf(L.res):[]; AL.hover=cs.length?{ids:cs, tier:L.tier}:null; }
}
function hideTip(){ if(tipEl){ tipEl.className=''; } AL.tip=null; AL.hover=null; }
function tipTarget(t){
  if(!t||!t.closest) return null;
  let el=t.closest('.al-row'); if(el) return {el, kind:'row', id:el.dataset.v};
  el=t.closest('.al-letter'); if(el) return {el, kind:'letter', id:el.dataset.v};
  el=t.closest('.al-omen'); if(el) return {el, kind:'omen', id:el.dataset.v};
  el=t.closest('.al-whisper'); if(el) return {el, kind:'dawn', id:'dawn'};
  return null;
}
function wireHover(root){
  if(!root) return;
  root.addEventListener('mouseover', e=>{ const tt=tipTarget(e.target); if(!tt) return;
    if(AL.tip&&AL.tip.el===tt.el) return; showTip(tt.el, tt.kind, tt.id);
    const hl=$('hoverlabel'); if(hl) hl.style.display='none'; RT.hoverFid=null; });
  root.addEventListener('mouseout', e=>{ const tt=tipTarget(e.target); if(!tt) return;
    const to=e.relatedTarget; if(to&&tt.el.contains(to)) return; if(AL.tip&&AL.tip.el===tt.el) hideTip(); });
  // our clicks must not fall through to the hall's building hit-test (window mouseup), unless a drag is being dropped
  root.addEventListener('mouseup', e=>{ if(!RT.drag&&!RT.press) e.stopPropagation(); });
  root.addEventListener('contextmenu', e=>{ const tt=tipTarget(e.target); if(!tt||tt.kind==='dawn') return; e.preventDefault();
    if(tt.kind==='row'&&tt.id!=='__more') activate(tt.id,-1);
    else if(tt.kind==='letter') dismiss(tt.id,true); });
}
wireHover(stackEl); wireHover(stripEl);

/* ---------- actions (through the core click dispatcher) ---------- */
ACTIONS.alert=(el,ds)=>activate(ds.v,+1);
ACTIONS.almore=()=>{ AL.expanded=!AL.expanded; hideTip(); renderRows(); };
ACTIONS.farman=(el,ds)=>{ hideTip(); openLetter(ds.v); };
ACTIONS.farmango=(el,ds)=>{ const fm=findLetter(ds.v); closeModal(); if(!fm) return;
  const fn=AL.jumpFns[fm.id]; jump(fn||fm.jump); };
ACTIONS.farmandrop=(el,ds)=>{ dismiss(ds.v,true); closeModal(); };
ACTIONS.alsummon=()=>answerSummons();
ACTIONS.alomen=(el,ds)=>{ const d=+ds.v, x=(AL.omens||[]).find(y=>y.day===d); if(!x) return;
  const o=x.o.find(y=>y.jump); if(o){ hideTip(); jump(o.jump); } };
ACTIONS.aljf=(el,ds)=>{ AL.jf=ds.v||'all'; openGatePanel('journal'); };
ACTIONS.alcfg=(el,ds)=>{ const k=ds.k; let v=ds.v; if(v==='true') v=true; else if(v==='false') v=false;
  if(!(k in CFG_DEF)||typeof v!==typeof CFG_DEF[k]) return;
  AL.cfg[k]=v; cfgSave();
  const box=el.closest('.al-setrow'); if(box) box.querySelectorAll('[data-a="alcfg"]').forEach(b=>b.classList.toggle('gold', b.dataset.v===String(v)));
  refresh(); };
ACTIONS.alsumclear=(el)=>{ AL.summons=[]; RT.mustAnswer=false; syncBars(); refresh(); const b=el.closest('.al-setrow'); if(b) b.remove(); };

GATE_TABS.push({key:'journal', label:'Journal', render:renderJournal});
HOOKS.settingsPanel.push(()=>{
  const opt=(k,v,l)=>`<button class="pixbtn small ${AL.cfg[k]===v?'gold':''}" data-a="alcfg" data-k="${k}" data-v="${v}">${l}</button>`;
  return `<h3>Alerts &amp; summons</h3>
  <div class="al-set">
    <div class="al-setrow"><span>When danger strikes <b class="al-c-crit">(red)</b>:</span>${opt('crit','never','Carry on')}${opt('crit','slow','Slow to 1×')}${opt('crit','pause','Pause')}</div>
    <div class="al-setrow"><span>When trouble brews <b class="al-c-warn">(amber)</b>:</span>${opt('warn','never','Carry on')}${opt('warn','slow','Slow to 1×')}${opt('warn','pause','Pause')}</div>
    <div class="al-setrow"><span>Minor notes (the house’s small news):</span>${opt('info',true,'Show')}${opt('info',false,'Hide')}</div>
    <div class="al-setrow"><span>Alert sounds:</span>${opt('sound',true,'On')}${opt('sound',false,'Off')}</div>
    ${AL.summons.length?`<div class="al-setrow"><span>A summons is holding time:</span><button class="pixbtn small red" data-a="alsumclear">Release it</button></div>`:''}
    <div class="muted">Games, trials and the Satrap’s clerk always wait for your answer. Hover an alert for the facts and the fix; click it to go there. Press <b>J</b> for the journal.</div>
  </div>`;
});

/* ---------- the day's rhythm ---------- */
HOOKS.newGame.push(()=>{ resetRuntime(); S.alerts=null; ensureState(); S.alerts.seen=seenSnapshot(true); S.alerts.dawnDarics=+S.darics||0; syncLog(); });
HOOKS.load.push(()=>{ resetRuntime(); const fresh=!S.alerts; ensureState(); if(fresh) S.alerts.seen=seenSnapshot(false);
  if(S.alerts.farmans.length>T.maxLetters) trimLetters(); });
HOOKS.dayStart.push(({alive})=>{ const w={}; (alive||men()).forEach(f=>{ w[f.id]=f.wound||0; }); AL.dawnWounds=w; });
const CATWORD={pit:'pit',games:'games',exhibition:'exhibition',wagers:'wagers',khan:'trial purse',events:'events',vows:'vows',sales:'sales',loans:'loan',
  wages:'wages',food:'bread',water:'water',gear:'gear',recruits:'recruits',staff:'staff',buildings:'builders',blessings:'temple',tax:'tax',gifts:'gifts',interest:'interest',healing:'healing'};
function onDayEnd(ctx){
  if(!S) return;
  const A=ensureState(); syncLog();
  // a man hurt at the posts overnight is news
  if(AL.dawnWounds){ for(const f of men()){ if(f.wound>0&&!(AL.dawnWounds[f.id]>0)&&AL.dawnWounds[f.id]!==undefined)
      farman({tier:'info', title:`${f.name} hurt at the posts`, cat:'house', icon:'drop', jump:'fighter:'+f.id, key:'hurt:'+f.id+':'+S.day, expires:2,
        body:`${esc(f.name)} came down wrong in the drills. ${f.wound} ${pl(f.wound,'day')} to mend — the Hakim can hurry it.`}); }
    AL.dawnWounds=null; }
  A.farmans=A.farmans.filter(f=>!(f.exp&&S.day>=f.exp));
  if(A.built.length) A.built=A.built.filter(x=>S.day-x.day<=2);
  // the dawn ledger whisper
  const prev=A.dawnDarics; A.dawnDarics=+S.darics||0;
  let sum=null; try{ sum=Ledger.summary(1); }catch(e){ sum=null; }
  const cats=[];
  if(sum&&typeof sum==='object'){
    for(const k in (sum.income||{})){ const v=+sum.income[k]; if(v) cats.push([k,Math.abs(v)]); }
    for(const k in (sum.expense||{})){ const v=+sum.expense[k]; if(v) cats.push([k,-Math.abs(v)]); }
  }
  cats.sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));
  const net=cats.length?(num(sum.net)!==null?+sum.net:cats.reduce((s,c)=>s+c[1],0)):Math.round(S.darics-prev);
  const part=(v,w)=>`<span class="${v>=0?'p':'n'}">${v>=0?'+':'−'}${Math.abs(Math.round(v))} ${esc(w)}</span>`;
  const parts=cats.length?cats.slice(0,4).map(c=>part(c[1],CATWORD[c[0]]||c[0])):(net?[part(net,'net')]:[]);
  const fc=forecast();
  const run=fc&&fc.burn>0&&fc.coinDays<60?` · runway ${fc.coinDays} ${pl(fc.coinDays,'day')}`:'';
  const html=`Day ${S.day} · ${parts.join(' · ')||'<span class="q">a quiet purse</span>'} → <b>${Math.floor(S.darics)}d</b>${run}`;
  A.dawn={day:S.day, html, net, cls:net>0?'pos':net<0?'neg':''};
  A.dawnLog.push(html); if(A.dawnLog.length>T.dawnKeep) A.dawnLog.splice(0,A.dawnLog.length-T.dawnKeep);
  journal(plain(html),'dawn','money');
  refresh();
}
HOOKS.dayEnd.push(onDayEnd);
HOOKS.drawLudusOverlay.push(()=>{
  if(!S) return;
  if(AL.hover&&AL.hover.ids.length&&Array.isArray(RT.sprites)){
    const col=AL.hover.tier==='crit'?'#E0492F':AL.hover.tier==='warn'?'#E3B93C':'#2FA7A0', t=now();
    CTX.save(); CTX.globalAlpha=0.6+0.4*Math.sin(t*0.009); CTX.strokeStyle=col; CTX.lineWidth=2;
    for(const sp of RT.sprites){ if(!AL.hover.ids.includes(sp.fid)) continue;
      const x=Math.round(sp.x), y=Math.round(sp.y), bob=Math.round(Math.sin(t*0.006)*1.5);
      CTX.beginPath(); CTX.ellipse(x,y+1,15,5,0,0,Math.PI*2); CTX.stroke();
      px(x-3,y-52+bob,7,2,col); px(x-2,y-50+bob,5,1,col); px(x-1,y-49+bob,3,1,col); px(x,y-48+bob,1,1,col); }
    CTX.restore();
  }
  if(RT.mustAnswer&&AL.summons.length&&!RT.modal&&S.speed!==0) FX.text('· the summons waits ·', 10, 32, {size:11, col:'#FF9C8A'});
});
document.addEventListener('keydown', e=>{
  if(RT.mode!=='ludus'||!S||S.ending) return;
  const tg=e.target&&e.target.tagName; if(/INPUT|TEXTAREA|SELECT/.test(tg||'')) return;
  if((e.key==='j'||e.key==='J')&&!RT.modal&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
    if(RT.panel&&RT.gateTab==='journal'&&$('panel')&&$('panel').querySelector('.al-journal')) closePanel(); else openGatePanel('journal'); }
  if(e.key==='Enter'&&AL.summons.length&&!RT.modal&&!RT.panel&&!(document.activeElement&&document.activeElement.tagName==='BUTTON')){ e.preventDefault(); answerSummons(); }
});
// releasing a man by choice is not news; remember whom the master let go (tentatively: the confirm may still
// be cancelled — detect() forgets the mark as soon as it sees him still on the roster)
document.addEventListener('click', e=>{ const el=e.target&&e.target.closest&&e.target.closest('[data-a="release"]'); if(el&&el.dataset.fid) AL.released[el.dataset.fid]=1; }, true);
// after every click (purchases, hires, orders) the alerts answer at once
window.addEventListener('click', ()=>{ if(S&&RT.mode==='ludus') refresh(); });

/* ---------- the heartbeat: own rAF loop (runs in every mode, so it can hide itself) ---------- */
function loop(){
  try{
    if(!AL.late){ AL.late=true; const i=HOOKS.dayEnd.indexOf(onDayEnd); if(i>=0&&i!==HOOKS.dayEnd.length-1){ HOOKS.dayEnd.splice(i,1); HOOKS.dayEnd.push(onDayEnd); } }
    const t=now();
    tickWhispers(t);
    if(t-AL.lastRefresh>=T.refreshMs) refresh(); else syncVis();
  }catch(e){ if(!AL.loopErr){ AL.loopErr=true; console.error('alerts loop:', e&&e.stack||e); } }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

Object.assign(Alerts, {
  define, refresh, journal, farman, mustAnswer, answer, whisper, jump,
  forecast:()=>forecast(),
  summons:()=>AL.summons.map(s=>({id:s.id, label:s.label})),
  active:()=>activeIds().map(id=>({id, tier:AL.live[id].tier, label:plain(AL.live[id].res.label)})),
  dismiss:(id)=>dismiss(id,false),
  openJournal:(f)=>{ if(f) AL.jf=f; openGatePanel('journal'); },
  _al:AL
});
})();
