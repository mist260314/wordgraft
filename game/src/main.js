// WORDGRAFT — boot and the one loop: input is read every frame, the duel
// advances in fixed 1/60 s steps, and the renderer paints what is there.
//
// The game opens on a title screen with a self-playing demo chain (attract
// mode): the word is already morphing behind the logo, so the first screenshot
// is never an empty menu. A real DOM START button sits over the canvas title
// screen — that is the button players press. Any key or click on the canvas
// also starts the duel, as a fallback.
// ?seed=N fixes the duel's randomness. ?shot=start|play|shatter|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { loadLexicon } from './lexicon.js';
import { createDuel, startGame, tryMorph, endTurn, chooseRelic, tickTimer, targetsFor, liveMoveCounts, redealWord, PHASE } from './duelState.js';
import { createRenderer } from './canvasRenderer.js';
import { createAudio } from './audio.js';
import { createInput, inside } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seedParam = Number.parseInt(params.get('seed') || '1', 10) || 1;
const shot = params.get('shot');

// Deterministic RNG (mulberry32) so ?seed=N replays the same duel.
function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
// Real DOM START button (see index.html): the one reliable click target on
// the title screen. Shown only on TITLE; hidden during the duel so it never
// covers play. Guarded: the no-browser test harness has no such element.
const startBtnEl = document.getElementById('startBtn');
let startBtnShown = null;
function syncStartBtn() {
  if (!startBtnEl || !startBtnEl.style) return;
  const show = duel.phase === PHASE.TITLE;
  if (show === startBtnShown) return;
  startBtnShown = show;
  startBtnEl.style.display = show ? 'block' : 'none';
}
const renderer = createRenderer(canvas);
const audio = createAudio();
const duel = createDuel(mulberry32(seedParam));

// Visible error reporting: if anything throws in the real browser, show the
// message on screen instead of silently freezing on the title screen.
let errBox = null;
function showError(err) {
  const msg = 'ERROR: ' + (err && err.message ? err.message : String(err));
  try {
    if (!errBox) {
      errBox = document.createElement('div');
      errBox.id = 'errBox';
      errBox.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;max-width:92vw;background:#3a0a1e;color:#ffd7de;font:13px system-ui,sans-serif;padding:8px 10px;border:1px solid #ff4d6d;border-radius:8px;white-space:pre-wrap;word-break:break-word;';
      document.body.appendChild(errBox);
    }
    errBox.textContent = msg;
  } catch {
    // If even the error box fails, there is nothing left to show.
  }
  try { statusEl.textContent = msg; } catch { /* ignore */ }
}
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('error', (e) => showError(e && e.error ? e.error : e && e.message ? new Error(e.message) : new Error('unknown error')));
}

const ui = {
  typed: '',
  best: 0,
  counts: { SLICE: 0, GRAFT: 0, SWAP: 0, ANAGRAM: 0, total: 0 },
  paused: false,
  muted: false,
  showHow: false,
};
try {
  ui.best = Number.parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0;
} catch {
  ui.best = 0;
}

let hit = renderer.hit;
let last = performance.now();
let acc = 0;

function saveBest() {
  if (duel.score > ui.best) {
    ui.best = duel.score;
    try {
      localStorage.setItem(BEST_KEY, String(ui.best));
    } catch {
      // storage unavailable (private mode): best score just lives this session.
    }
  }
}

function selectOp(op) {
  if (duel.phase !== PHASE.PLAY || duel.shatterFlash > 0) return;
  if (duel.selectedOp === op) {
    duel.selectedOp = null;
    duel.pendingTargets = [];
    return;
  }
  duel.selectedOp = op;
  duel.pendingTargets = targetsFor(duel, op);
  ui.typed = '';
  audio.click();
}

function applyTyped() {
  const word = ui.typed.trim().toLowerCase();
  if (!word) return;
  if (!duel.selectedOp) {
    // No surgery picked: try every op, in order.
    for (const op of ['SLICE', 'GRAFT', 'SWAP', 'ANAGRAM']) {
      if (tryMorph(duel, op, word)) {
        afterMorph();
        return;
      }
    }
    duel.message = `${word.toUpperCase()} is not a valid morph`;
    duel.messageKind = 'bad';
    audio.error();
    ui.typed = '';
    return;
  }
  if (tryMorph(duel, duel.selectedOp, word)) afterMorph();
  else audio.error();
  ui.typed = '';
  duel.selectedOp = null;
  duel.pendingTargets = [];
}

function afterMorph() {
  audio.morph(duel.chain.length);
  if (duel.shatterFlash > 0) audio.shatter();
  if (duel.phase === PHASE.VICTORY) {
    saveBest();
    audio.victory();
  }
  refreshCounts();
}

function refreshCounts() {
  ui.counts = liveMoveCounts(duel);
}

function onEvent(e) {
  if (e.type === 'pointer') {
    const p = { x: e.x, y: e.y };
    if (duel.phase === PHASE.TITLE) {
      // Any click starts the duel (not only the START button): players
      // click anywhere on the title screen and expect the game to begin.
      audio.click();
      startGame(duel);
      refreshCounts();
      return;
    }
    if (duel.phase === PHASE.RELIC) {
      for (const c of hit.relicCards || []) {
        if (inside(p, c.rect)) {
          audio.click();
          chooseRelic(duel, c.id);
          refreshCounts();
          return;
        }
      }
      return;
    }
    if (duel.phase === PHASE.VICTORY || duel.phase === PHASE.GAMEOVER) {
      if (inside(p, hit.againBtn)) {
        audio.click();
        startGame(duel);
        refreshCounts();
      }
      return;
    }
    if (duel.phase !== PHASE.PLAY || duel.shatterFlash > 0) return;
    for (const b of hit.opButtons || []) {
      if (inside(p, b.rect)) {
        selectOp(b.op);
        return;
      }
    }
    for (const c of hit.chips || []) {
      if (inside(p, c.rect)) {
        const op = duel.selectedOp;
        if (op && tryMorph(duel, op, c.to)) afterMorph();
        else audio.error();
        duel.selectedOp = null;
        duel.pendingTargets = [];
        ui.typed = '';
        return;
      }
    }
    if (inside(p, hit.endTurn)) {
      endTurn(duel);
      audio.turn();
      refreshCounts();
      return;
    }
    if (inside(p, hit.pauseBtn)) {
      ui.paused = !ui.paused;
      audio.click();
      return;
    }
    if (inside(p, hit.muteBtn)) {
      ui.muted = audio.toggleMute();
      return;
    }
    if (inside(p, hit.howBtn)) {
      duel.phase = PHASE.TITLE;
      return;
    }
    return;
  }
  // Keyboard.
  if (e.type !== 'key') return;
  const k = e.key;
  if (duel.phase === PHASE.TITLE) {
    // Any key starts the duel: players press any key on the title screen
    // and expect the game to begin (previously only Enter/Space worked).
    audio.click();
    startGame(duel);
    refreshCounts();
    return;
  }
  if (duel.phase === PHASE.RELIC) {
    const n = Number.parseInt(k, 10);
    if (n >= 1 && n <= duel.relicOffer.length) {
      audio.click();
      chooseRelic(duel, duel.relicOffer[n - 1].id);
      refreshCounts();
    }
    return;
  }
  if (duel.phase === PHASE.VICTORY || duel.phase === PHASE.GAMEOVER) {
    if (k === 'Enter' || k === 'r' || k === 'R') {
      audio.click();
      startGame(duel);
      refreshCounts();
    }
    return;
  }
  if (duel.phase !== PHASE.PLAY) return;
  // Letters always type into the target box (E/P/M are letters, not hotkeys).
  if (/^[a-z]$/.test(k) && ui.typed.length < 8) {
    ui.typed += k;
    return;
  }
  if (k === ' ') {
    // SPACE ends the turn (E is a letter and must stay typable).
    if (duel.shatterFlash <= 0) {
      endTurn(duel);
      audio.turn();
      refreshCounts();
    }
    return;
  }
  if (k === 'Enter') {
    applyTyped();
    return;
  }
  if (k === 'Backspace') {
    ui.typed = ui.typed.slice(0, -1);
    return;
  }
  if (k === 'Escape') {
    duel.selectedOp = null;
    duel.pendingTargets = [];
    ui.typed = '';
    return;
  }
  if (k >= '1' && k <= '4') {
    selectOp(['SLICE', 'GRAFT', 'SWAP', 'ANAGRAM'][Number.parseInt(k, 10) - 1]);
    return;
  }
}

function frame(now) {
  // Clamp dt to [0, 0.1]: in some embedded/webview browsers the rAF
  // timestamp and performance.now() use different origins, so (now - last)
  // can be negative on the first frames. A negative dt drove R.time
  // negative, which made the title demo-chain index negative and threw,
  // killing the whole loop and freezing the game on the title screen.
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  if (!ui.paused && duel.phase === PHASE.PLAY) {
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      tickTimer(duel, STEP);
      if (duel.shatterFlash > 0) {
        duel.shatterFlash -= STEP;
        if (duel.shatterFlash <= 0 && duel.phase === PHASE.PLAY) redealWord(duel);
      }
      if (duel.phase === PHASE.VICTORY || duel.phase === PHASE.GAMEOVER) saveBest();
    }
  }
  // A render error must never kill the game loop: catch it, show it on
  // screen (so the player can report it), and keep looping.
  try {
    hit = renderer.draw(duel, ui, dt);
  } catch (err) {
    showError(err);
  }
  syncStartBtn();
  statusEl.textContent = duel.phase === PHASE.PLAY
    ? `Boss ${duel.boss.name}, word ${duel.word.toUpperCase()}, HP ${duel.bossHp}. Your HP ${duel.playerHp}, AP ${duel.ap}. ${duel.message}`
    : duel.message;
  requestAnimationFrame(frame);
}

async function boot() {
  statusEl.textContent = 'Loading lexicon…';
  const inline = window.WORDGRAFT_WORDS || null;
  const inlineCommon = window.WORDGRAFT_COMMON || null;
  await loadLexicon(inline, inlineCommon);
  createInput(canvas, onEvent);
  if (startBtnEl && startBtnEl.addEventListener) {
    startBtnEl.addEventListener('click', () => {
      if (duel.phase === PHASE.TITLE) {
        audio.click();
        startGame(duel);
        refreshCounts();
        syncStartBtn();
      }
    });
  }
  refreshCounts();
  if (shot) {
    stageShot(shot, duel, ui, (d, u, step) => {
      hit = renderer.draw(d, u, step);
    });
    syncStartBtn();
    return;
  }
  requestAnimationFrame(frame);
}

boot();
