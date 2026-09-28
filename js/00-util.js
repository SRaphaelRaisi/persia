'use strict';
/* ============================================================
   UTILS & RNG
   ============================================================ */
let S = null;
const RT = { mode:'title', panel:null, modal:null, sprites:[], fight:null, lastTs:0, dayFlash:0,
  drag:null, press:null, gateTab:'serai', queue:[], ludusFx:[], tut:null, warnFlash:0 };
function mulberry(a){ a=(a+0x6D2B79F5)|0; let t=a; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return {s:a, v:((t^(t>>>14))>>>0)/4294967296}; }
function R(){ if(!S) return Math.random(); const r=mulberry(S.rng); S.rng=r.s; return r.v; }
function RI(a,b){ return a+Math.floor(R()*(b-a+1)); }
function RP(arr){ return arr[Math.floor(R()*arr.length)]; }
function RC(p){ return R()<p; }
function rnd(){ return Math.random(); }
function rndi(a,b){ return a+Math.floor(rnd()*(b-a+1)); }
function rndp(arr){ return arr[Math.floor(rnd()*arr.length)]; }
function clamp(v,a,b){ return v<a?a:(v>b?b:v); }
function lerp(a,b,t){ return a+(b-a)*t; }
function dist(a,b){ return Math.hypot(a.x-b.x,a.y-b.y); }
function esc(s){ return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function uid(){ return 'f'+Math.floor(rnd()*1e9).toString(36); }
const $=id=>document.getElementById(id);
