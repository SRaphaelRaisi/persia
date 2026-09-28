// Headless harness for PERSIA: loads <gameDir>/index.html in jsdom with a stub canvas,
// stub rAF (manually pumped), no audio. Exposes helpers for smoke tests.
// Usage (from tests): const H = await require('./harness').boot(gameDir)
const path = require('path');
const fs = require('fs');
const { JSDOM, VirtualConsole, ResourceLoader } = require('jsdom');

// Serve http://persia.test/<path> from the game directory (gives us a real origin => localStorage works)
class DirLoader extends ResourceLoader {
  constructor(dir) { super(); this.dir = dir; }
  fetch(url, options) {
    const u = new URL(url);
    if (u.hostname !== 'persia.test') return Promise.resolve(Buffer.from(''));
    const p = path.join(this.dir, decodeURIComponent(u.pathname));
    try { return Promise.resolve(fs.readFileSync(p)); }
    catch (e) { return Promise.reject(new Error('harness: missing file ' + p)); }
  }
}

function makeCtx() {
  // A 2D-context stub: every method is a no-op; a few return sensible values.
  const gradient = { addColorStop() {} };
  const target = {
    canvas: null,
    measureText: (t) => ({ width: String(t).length * 5 }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createPattern: () => ({}),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h }),
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    isPointInPath: () => false,
  };
  return new Proxy(target, {
    get(t, k) {
      if (k in t) return t[k];
      return typeof k === 'string' ? function () {} : undefined;
    },
    set(t, k, v) { t[k] = v; return true; },
  });
}

// Real pixel rendering via @napi-rs/canvas (for PNG snapshots). Each jsdom <canvas> gets a backing
// napi canvas that follows width/height changes; drawImage/createPattern unwrap jsdom canvases.
function installRealCanvas(window) {
  const { createCanvas, GlobalFonts } = require('@napi-rs/canvas');
  const fontDir = path.join(__dirname, 'fonts');
  try {
    GlobalFonts.registerFromPath(path.join(fontDir, 'VT323-Regular.ttf'), 'VT323');
    GlobalFonts.registerFromPath(path.join(fontDir, 'PressStart2P-Regular.ttf'), 'Press Start 2P');
  } catch (e) {}
  const proto = window.HTMLCanvasElement.prototype;
  for (const dim of ['width', 'height']) {
    const d = Object.getOwnPropertyDescriptor(proto, dim);
    Object.defineProperty(proto, dim, {
      configurable: true,
      get() { return d.get.call(this); },
      set(v) { d.set.call(this, v); if (this.__napi) this.__napi[dim] = Math.max(1, v | 0); },
    });
  }
  const unwrap = (x) => (x && x.__napi) ? x.__napi : x;
  proto.getContext = function (type) {
    if (type !== '2d') return null;
    if (!this.__napi) {
      this.__napi = createCanvas(Math.max(1, this.width || 300), Math.max(1, this.height || 150));
      const raw = this.__napi.getContext('2d');
      const el = this;
      this.__ctx = new Proxy(raw, {
        get(t, k) {
          if (k === 'canvas') return el;
          if (k === 'drawImage') return (img, ...a) => t.drawImage(unwrap(img), ...a);
          if (k === 'createPattern') return (img, rep) => t.createPattern(unwrap(img), rep);
          const v = t[k];
          return typeof v === 'function' ? v.bind(t) : v;
        },
        set(t, k, v) { t[k] = v; return true; },
      });
    }
    return this.__ctx;
  };
  proto.toDataURL = function (type) { return this.__napi ? this.__napi.toDataURL(type || 'image/png') : 'data:,'; };
  proto.__png = function () { return this.__napi ? this.__napi.toBuffer('image/png') : null; };
}

async function boot(gameDir, opts = {}) {
  gameDir = path.resolve(gameDir);
  const htmlPath = path.join(gameDir, 'index.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errors.push('jsdomError: ' + (e.stack || e.message)));
  vc.on('error', (...a) => errors.push('console.error: ' + a.map(String).join(' ')));
  if (opts.echo) vc.on('log', (...a) => console.log('[game]', ...a));

  const rafQueue = [];
  let now = 1000;
  const dom = new JSDOM(html, {
    url: 'http://persia.test/index.html',
    runScripts: 'dangerously',
    resources: new DirLoader(gameDir),
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(window) {
      if (opts.realCanvas) installRealCanvas(window);
      else window.HTMLCanvasElement.prototype.getContext = function () {
        if (!this.__ctx) { this.__ctx = makeCtx(); this.__ctx.canvas = this; }
        return this.__ctx;
      };
      window.HTMLCanvasElement.prototype.getBoundingClientRect = function () {
        return { left: 0, top: 0, width: 960, height: 540, right: 960, bottom: 540, x: 0, y: 0 };
      };
      window.requestAnimationFrame = (cb) => { rafQueue.push(cb); return rafQueue.length; };
      window.cancelAnimationFrame = () => {};
      window.performance.now = () => now;
      window.AudioContext = undefined; window.webkitAudioContext = undefined;
      window.alert = () => {}; window.confirm = () => true; window.prompt = () => null;
      window.addEventListener('error', (e) => errors.push('window.error: ' + (e.error && e.error.stack || e.message)));
      window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
    },
  });
  const w = dom.window;
  await new Promise((res) => {
    if (w.document.readyState === 'complete') return res();
    w.addEventListener('load', () => res());
    setTimeout(res, 8000);
  });

  // pump n frames of dtMs each through the game's own rAF loop
  function pump(n = 1, dtMs = 16) {
    for (let i = 0; i < n; i++) {
      now += dtMs;
      const cbs = rafQueue.splice(0, rafQueue.length);
      for (const cb of cbs) {
        try { cb(now); } catch (e) { errors.push('frame: ' + (e.stack || e.message)); }
      }
    }
  }
  const $ = (sel) => w.document.querySelector(sel);
  const click = (el) => { if (!el) return false; el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); return true; };
  const modalOpen = () => !$('#modalwrap').hidden;
  // Resolve whatever modal / coach bubble is showing with a sensible default choice.
  function resolveUI(maxSteps = 12) {
    for (let i = 0; i < maxSteps; i++) {
      if (w.eval('RT.mode') === 'ending') return true;   // never click through an ending screen
      const coach =w.document.querySelector('#coachbubble.on [data-a="coachskip"], #coachbubble.on [data-a="coachgot"]');
      if (coach) { click(coach); continue; }
      if (!modalOpen()) {
        // a must-answer summons (games day, tax, a khan window) holds time until the player answers it — answer like a player would
        if (w.eval("!!(RT.mustAnswer && RT.mode==='ludus' && typeof ACTIONS!=='undefined' && ACTIONS.alsummon)")) { w.eval('ACTIONS.alsummon()'); continue; }
        return true;
      }
      const pick = w.document.querySelectorAll('#gpick button');
      const go = $('#gfight');
      if (pick.length && go) {
        const need = (w.eval('S && S.gamesInfo ? S.gamesInfo.n : 1')) || 1;
        for (let k = 0; k < Math.min(need, pick.length); k++) if (!pick[k].classList.contains('gold')) click(pick[k]);
        if (!go.disabled) { click(go); continue; }
        const dec = $('[data-a="gamesdecline"]'); if (dec) { click(dec); continue; }
      }
      const b = w.document.querySelector('#modal .choices button:not([disabled]), #modal button.gold:not([disabled]), #modal button:not([disabled])');
      if (!b) return false;
      click(b);
    }
    return !modalOpen();
  }
  // Run the current real-time fight to completion by pumping frames.
  function runFight(maxFrames = 20000) {
    let f = 0;
    while (w.eval('RT.mode') === 'arena' && f < maxFrames) {
      f++;
      if (modalOpen()) {
        const aman = $('[data-a="aman"]');
        if (aman) { click(aman); continue; }
        const done = $('[data-a="fightdone"]');
        if (done) { click(done); pump(2); continue; }
        resolveUI(4);
      }
      pump(1, 33);
    }
    if (f >= maxFrames) errors.push('runFight: fight did not finish within ' + maxFrames + ' frames');
    if (w.eval('RT.mode') !== 'ending') resolveUI();
    return f;
  }
  return { dom, w, errors, pump, click, $, resolveUI, runFight, modalOpen, get now() { return now; } };
}
module.exports = { boot };
