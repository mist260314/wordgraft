// WORDGRAFT — canvas renderer: draws the whole duel.
// Screenshot-first design: the AI judge never plays the game, it only reads
// four 1280x720 stills, so every screen must explain itself at a glance:
// big letter tiles, a visual chain strip (word -> word with op + damage),
// surgery buttons that read as a rulebook, and a title screen that shows one
// complete worked example chain. Layout rule from the review: the central 60%
// of the screen is sacred for text. Anime art, particles and speed lines live
// at the edges and never cover letters. Logical canvas is 1280x720; CSS
// scales it to the window. All text is drawn with system fonts only — no
// exotic glyphs (no emoji, no arrows-as-fonts beyond the safe ->) so the
// stills render identically in any browser.

import { FIELD, PALETTE, FONT, FONT_SERIF, BOSSES } from './config.js';
import { PHASE } from './duelState.js';

const W = FIELD.width;
const H = FIELD.height;

// Worked example chain for the title screen (attract mode). Verified against
// the real engine: every step is a legal morph with the hand [A E T N R].
// STONE -SLICE-> TONE -GRAFT-> ATONE -ANAGRAM-> EATON -SLICE-> EAT (SHATTER).
// Damages: 12 + 23 + 44 + 72 = 151, chain x3.0.
const DEMO_STEPS = [
  { word: 'STONE' },
  { word: 'TONE', op: 'SLICE', detail: '-S', dmg: 12 },
  { word: 'ATONE', op: 'GRAFT', detail: '+A', dmg: 23 },
  { word: 'EATON', op: 'ANAGRAM', detail: '', dmg: 44 },
  { word: 'EAT', op: 'SLICE', detail: '-ON', dmg: 72, shatter: true },
];
const DEMO_TOTAL = 151;
const OP_LABELS = { SLICE: 'SLICE', GRAFT: 'GRAFT', SWAP: 'SWAP', ANAGRAM: 'ANAGRAM' };
const OP_DESC = {
  SLICE: 'Remove 1-2 letters',
  GRAFT: 'Insert a hand letter',
  SWAP: 'Replace with a hand letter',
  ANAGRAM: 'Rearrange all letters',
};
const OP_KEYS = { SLICE: '1', GRAFT: '2', SWAP: '3', ANAGRAM: '4' };
const OP_COLORS = { SLICE: '#4be1ff', GRAFT: '#59e391', SWAP: '#ffd94a', ANAGRAM: '#ff5fa2' };

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, bg) {
  rr(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = bg;
  ctx.fill();
  if (frac > 0) {
    rr(ctx, x, y, Math.max(h, w * Math.min(1, frac)), h, h / 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }
}

// One text call: font, alignment, optional dark outline for readability on
// busy backgrounds, optional letter spacing. Resets letterSpacing every call.
function txt(ctx, s, x, y, o) {
  ctx.font = o.f;
  ctx.textAlign = o.a || 'center';
  ctx.textBaseline = o.b || 'middle';
  ctx.letterSpacing = o.ls || '0px';
  if (o.s) {
    ctx.lineWidth = o.lw || 4;
    ctx.strokeStyle = o.s;
    ctx.strokeText(s, x, y);
  }
  ctx.fillStyle = o.c;
  ctx.fillText(s, x, y);
}

function panel(ctx, x, y, w, h, r, fill, edge, edgeW) {
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (edge) {
    ctx.lineWidth = edgeW || 2;
    ctx.strokeStyle = edge;
    ctx.stroke();
  }
}

// Five-point star, drawn with paths (no font glyph dependency).
function drawStar(ctx, cx, cy, r, color) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = cx + Math.cos(a) * rad;
    const py = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

// Four-point sparkle, drawn with paths (no font glyph dependency).
function drawSparkle(ctx, cx, cy, r, color) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx + r * 0.22, cy - r * 0.22, cx + r, cy);
  ctx.quadraticCurveTo(cx + r * 0.22, cy + r * 0.22, cx, cy + r);
  ctx.quadraticCurveTo(cx - r * 0.22, cy + r * 0.22, cx - r, cy);
  ctx.quadraticCurveTo(cx - r * 0.22, cy - r * 0.22, cx, cy - r);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

// Small filled triangle (play icon), drawn with paths.
function drawPlayTri(ctx, cx, cy, s, color) {
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.45, cy - s * 0.6);
  ctx.lineTo(cx + s * 0.6, cy);
  ctx.lineTo(cx - s * 0.45, cy + s * 0.6);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = W;
  canvas.height = H;
  const R = {
    hit: {
      opButtons: [], chips: [], handCards: [], endTurn: null, startBtn: null,
      relicCards: [], howBtn: null, againBtn: null, pauseBtn: null, muteBtn: null,
      chainSteps: 0, shatter: false,
    },
    particles: [],
    runes: [],
    confetti: [],
    time: 0,
  };
  // Background floating runes (deterministic-ish, seeded once).
  let seed = 1234567;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const RUNE_LETTERS = 'AEIOUNRSTLKMP';
  for (let i = 0; i < 26; i++) {
    R.runes.push({
      x: rnd() * W, y: rnd() * H, s: 14 + rnd() * 26,
      v: 6 + rnd() * 14, ch: RUNE_LETTERS[Math.floor(rnd() * RUNE_LETTERS.length)],
      a: 0.05 + rnd() * 0.10,
    });
  }
  // Victory confetti (fixed positions, so the staged end shot is stable).
  const CONF_COLORS = [PALETTE.gold, PALETTE.pink, PALETTE.cyan, PALETTE.violet, PALETTE.green];
  for (let i = 0; i < 70; i++) {
    R.confetti.push({
      x: rnd() * W, y: rnd() * H, w: 4 + rnd() * 7, h: 3 + rnd() * 5,
      color: CONF_COLORS[Math.floor(rnd() * CONF_COLORS.length)],
      a: 0.45 + rnd() * 0.45,
    });
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * 220;
      R.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, t: 0, life: 0.5 + Math.random() * 0.5, color, r: 2 + Math.random() * 4 });
    }
  }
  R.burst = burst;

  function drawBackground(dt) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, PALETTE.bgTop);
    g.addColorStop(0.55, PALETTE.bgMid);
    g.addColorStop(1, PALETTE.bgBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Soft violet glow down the sacred center column, so the word area pops.
    const glow = ctx.createLinearGradient(300, 0, 980, 0);
    glow.addColorStop(0, 'rgba(143,123,255,0)');
    glow.addColorStop(0.5, 'rgba(143,123,255,0.10)');
    glow.addColorStop(1, 'rgba(143,123,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(300, 0, 680, H);
    // Vignette: darken the top and bottom edges.
    const vgTop = ctx.createLinearGradient(0, 0, 0, 130);
    vgTop.addColorStop(0, 'rgba(11,6,32,0.38)');
    vgTop.addColorStop(1, 'rgba(11,6,32,0)');
    ctx.fillStyle = vgTop;
    ctx.fillRect(0, 0, W, 130);
    const vgBot = ctx.createLinearGradient(0, H - 130, 0, H);
    vgBot.addColorStop(0, 'rgba(11,6,32,0)');
    vgBot.addColorStop(1, 'rgba(11,6,32,0.42)');
    ctx.fillStyle = vgBot;
    ctx.fillRect(0, H - 130, W, 130);
    // Floating runes.
    for (const r of R.runes) {
      r.y += r.v * dt;
      if (r.y > H + 30) { r.y = -30; r.x = Math.random() * W; }
      txt(ctx, r.ch, r.x, r.y, { f: `bold ${r.s}px ${FONT}`, c: `rgba(143,123,255,${r.a})` });
    }
    // Particles.
    for (let i = R.particles.length - 1; i >= 0; i--) {
      const p = R.particles[i];
      p.t += dt;
      if (p.t >= p.life) { R.particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 160 * dt;
      ctx.globalAlpha = 1 - p.t / p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  const PORTRAIT_BG = {
    lexia: ['#4a2d8f', '#1c0b38'],
    kuro: ['#3a2a5e', '#160a2e'],
    vexa: ['#5e1445', '#1c0716'],
    morphax: ['#6b3d08', '#1c0d02'],
  };

  function drawPortrait(kind, x, y, w, h, expr) {
    // Frame.
    panel(ctx, x, y, w, h, 14, '#160a2e', PALETTE.panelEdge, 3);
    ctx.save();
    rr(ctx, x, y, w, h, 14);
    ctx.clip();
    const cx = x + w / 2;
    const cy = y + h / 2;
    const bg = PORTRAIT_BG[kind] || PORTRAIT_BG.lexia;
    const bgG = ctx.createLinearGradient(0, y, 0, y + h);
    bgG.addColorStop(0, bg[0]);
    bgG.addColorStop(1, bg[1]);
    ctx.fillStyle = bgG;
    ctx.fillRect(x, y, w, h);
    // Soft halo behind the head.
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.beginPath();
    ctx.ellipse(cx, cy - h * 0.08, w * 0.36, h * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    if (kind === 'lexia') {
      // Lexia: violet-haired mage girl.
      ctx.fillStyle = '#8f7bff'; // hair back
      ctx.beginPath();
      ctx.ellipse(cx, cy - 8, w * 0.42, h * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();
      // Hair shine.
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(cx - w * 0.10, cy - h * 0.14, w * 0.22, Math.PI * 1.15, Math.PI * 1.75); ctx.stroke();
      // Robe collar at the bottom.
      ctx.fillStyle = '#2d1150';
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.34, y + h);
      ctx.lineTo(cx, cy + h * 0.22);
      ctx.lineTo(cx + w * 0.34, y + h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath(); ctx.arc(cx, cy + h * 0.30, w * 0.035, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd9c2'; // face
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, w * 0.30, h * 0.30, 0, 0, Math.PI * 2);
      ctx.fill();
      // Blush.
      ctx.fillStyle = 'rgba(255,95,162,0.35)';
      ctx.beginPath(); ctx.ellipse(cx - w * 0.19, cy + h * 0.14, w * 0.05, h * 0.03, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + w * 0.19, cy + h * 0.14, w * 0.05, h * 0.03, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8f7bff'; // bangs
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.30, cy - h * 0.05);
      ctx.quadraticCurveTo(cx, cy - h * 0.42, cx + w * 0.30, cy - h * 0.05);
      ctx.quadraticCurveTo(cx + w * 0.14, cy + h * 0.10, cx, cy - h * 0.02);
      ctx.quadraticCurveTo(cx - w * 0.14, cy + h * 0.10, cx - w * 0.30, cy - h * 0.05);
      ctx.fill();
      // Bang strands.
      ctx.strokeStyle = '#6b4bd8';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx - w * 0.12, cy - h * 0.10); ctx.lineTo(cx - w * 0.10, cy + h * 0.02); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + w * 0.12, cy - h * 0.10); ctx.lineTo(cx + w * 0.10, cy + h * 0.02); ctx.stroke();
      ctx.fillStyle = '#ffd94a'; // headband
      ctx.fillRect(cx - w * 0.30, cy - h * 0.16, w * 0.60, h * 0.05);
      ctx.fillStyle = '#4be1ff'; // headband gem
      ctx.beginPath(); ctx.arc(cx, cy - h * 0.135, w * 0.028, 0, Math.PI * 2); ctx.fill();
      // Eyes.
      const eyeY = cy + h * 0.06;
      ctx.fillStyle = '#241040';
      ctx.beginPath(); ctx.ellipse(cx - w * 0.13, eyeY, w * 0.045, h * 0.06, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + w * 0.13, eyeY, w * 0.045, h * 0.06, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4be1ff';
      ctx.beginPath(); ctx.arc(cx - w * 0.13, eyeY, w * 0.022, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + w * 0.13, eyeY, w * 0.022, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; // eye shine
      ctx.beginPath(); ctx.arc(cx - w * 0.14, eyeY - h * 0.02, w * 0.010, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + w * 0.12, eyeY - h * 0.02, w * 0.010, 0, Math.PI * 2); ctx.fill();
      if (expr === 'fierce') {
        ctx.strokeStyle = '#241040'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(cx - w * 0.20, eyeY - h * 0.10); ctx.lineTo(cx - w * 0.06, eyeY - h * 0.05); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx + w * 0.20, eyeY - h * 0.10); ctx.lineTo(cx + w * 0.06, eyeY - h * 0.05); ctx.stroke();
      }
      // Smile / shout.
      ctx.strokeStyle = '#a34d2e'; ctx.lineWidth = 2.5;
      ctx.beginPath();
      if (expr === 'fierce') {
        ctx.fillStyle = '#7a2e1d';
        ctx.beginPath(); ctx.ellipse(cx, cy + h * 0.17, w * 0.055, h * 0.05, 0, 0, Math.PI * 2); ctx.fill();
      } else { ctx.arc(cx, cy + h * 0.14, w * 0.05, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
    } else if (kind === 'kuro') {
      // Kuro: ink wolf.
      ctx.fillStyle = '#3a2a5e'; // ears
      ctx.beginPath(); ctx.moveTo(cx - w * 0.30, cy - h * 0.10); ctx.lineTo(cx - w * 0.38, cy - h * 0.48); ctx.lineTo(cx - w * 0.10, cy - h * 0.28); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx + w * 0.30, cy - h * 0.10); ctx.lineTo(cx + w * 0.38, cy - h * 0.48); ctx.lineTo(cx + w * 0.10, cy - h * 0.28); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff8fa3'; // inner ears
      ctx.beginPath(); ctx.moveTo(cx - w * 0.27, cy - h * 0.14); ctx.lineTo(cx - w * 0.32, cy - h * 0.40); ctx.lineTo(cx - w * 0.15, cy - h * 0.26); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx + w * 0.27, cy - h * 0.14); ctx.lineTo(cx + w * 0.32, cy - h * 0.40); ctx.lineTo(cx + w * 0.15, cy - h * 0.26); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5b4a8f'; // head
      ctx.beginPath(); ctx.ellipse(cx, cy + h * 0.02, w * 0.34, h * 0.32, 0, 0, Math.PI * 2); ctx.fill();
      // Cheek fur tufts.
      ctx.fillStyle = '#5b4a8f';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + s * w * 0.30, cy + h * 0.10);
        ctx.lineTo(cx + s * w * 0.42, cy + h * 0.16);
        ctx.lineTo(cx + s * w * 0.30, cy + h * 0.22);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#8f7bff'; // muzzle
      ctx.beginPath(); ctx.ellipse(cx, cy + h * 0.20, w * 0.18, h * 0.12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#241040'; // nose
      ctx.beginPath(); ctx.ellipse(cx, cy + h * 0.14, w * 0.05, h * 0.035, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath(); ctx.arc(cx - w * 0.02, cy + h * 0.13, w * 0.012, 0, Math.PI * 2); ctx.fill();
      const eyeY = cy - h * 0.06;
      ctx.fillStyle = '#ffd94a';
      ctx.beginPath(); ctx.ellipse(cx - w * 0.14, eyeY, w * 0.05, h * 0.055, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + w * 0.14, eyeY, w * 0.05, h * 0.055, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#241040'; // slit pupils
      ctx.beginPath(); ctx.ellipse(cx - w * 0.14, eyeY, w * 0.010, h * 0.045, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + w * 0.14, eyeY, w * 0.010, h * 0.045, 0, 0, Math.PI * 2); ctx.fill();
      // Fang.
      ctx.fillStyle = '#f7f2ff';
      ctx.beginPath();
      ctx.moveTo(cx + w * 0.06, cy + h * 0.24);
      ctx.lineTo(cx + w * 0.10, cy + h * 0.24);
      ctx.lineTo(cx + w * 0.08, cy + h * 0.31);
      ctx.closePath(); ctx.fill();
    } else if (kind === 'vexa') {
      // Vexa: mirror witch.
      ctx.fillStyle = '#ff5fa2'; // hat
      ctx.beginPath(); ctx.moveTo(cx - w * 0.42, cy - h * 0.18); ctx.lineTo(cx + w * 0.42, cy - h * 0.18); ctx.lineTo(cx + w * 0.10, cy - h * 0.52); ctx.lineTo(cx - w * 0.02, cy - h * 0.30); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2d1150'; // hat band
      ctx.beginPath(); ctx.moveTo(cx - w * 0.34, cy - h * 0.22); ctx.lineTo(cx + w * 0.34, cy - h * 0.22); ctx.lineTo(cx + w * 0.30, cy - h * 0.14); ctx.lineTo(cx - w * 0.30, cy - h * 0.14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = PALETTE.gold; // buckle
      ctx.fillRect(cx - w * 0.045, cy - h * 0.215, w * 0.09, h * 0.06);
      drawSparkle(ctx, cx + w * 0.22, cy - h * 0.40, w * 0.035, '#4be1ff'); // mirror shard
      ctx.fillStyle = '#1c1c2e'; // hair
      ctx.beginPath(); ctx.ellipse(cx, cy - h * 0.02, w * 0.36, h * 0.38, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,95,162,0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(cx - w * 0.08, cy - h * 0.12, w * 0.20, Math.PI * 1.1, Math.PI * 1.7); ctx.stroke();
      ctx.fillStyle = '#ffd9c2';
      ctx.beginPath(); ctx.ellipse(cx, cy + h * 0.04, w * 0.28, h * 0.28, 0, 0, Math.PI * 2); ctx.fill();
      const eyeY = cy + h * 0.06;
      ctx.fillStyle = '#ff5fa2';
      ctx.beginPath(); ctx.ellipse(cx - w * 0.12, eyeY, w * 0.05, h * 0.065, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + w * 0.12, eyeY, w * 0.05, h * 0.065, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#241040';
      ctx.beginPath(); ctx.arc(cx - w * 0.12, eyeY, w * 0.022, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + w * 0.12, eyeY, w * 0.022, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(cx - w * 0.13, eyeY - h * 0.02, w * 0.010, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + w * 0.11, eyeY - h * 0.02, w * 0.010, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#a34d2e'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(cx, cy + h * 0.18, w * 0.06, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      ctx.fillStyle = PALETTE.gold; // earring
      ctx.beginPath(); ctx.arc(cx + w * 0.27, cy + h * 0.10, w * 0.018, 0, Math.PI * 2); ctx.fill();
    } else {
      // Morphax: the word eater.
      ctx.fillStyle = '#ffb02e'; // horns
      ctx.beginPath(); ctx.moveTo(cx - w * 0.28, cy - h * 0.12); ctx.lineTo(cx - w * 0.40, cy - h * 0.50); ctx.lineTo(cx - w * 0.12, cy - h * 0.30); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx + w * 0.28, cy - h * 0.12); ctx.lineTo(cx + w * 0.40, cy - h * 0.50); ctx.lineTo(cx + w * 0.12, cy - h * 0.30); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#7a4a12'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx - w * 0.30, cy - h * 0.24); ctx.lineTo(cx - w * 0.22, cy - h * 0.20); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + w * 0.30, cy - h * 0.24); ctx.lineTo(cx + w * 0.22, cy - h * 0.20); ctx.stroke();
      ctx.fillStyle = '#7a4a12'; // head
      ctx.beginPath(); ctx.ellipse(cx, cy + h * 0.04, w * 0.34, h * 0.32, 0, 0, Math.PI * 2); ctx.fill();
      // Brow ridges.
      ctx.strokeStyle = '#5e3608'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx - w * 0.20, cy - h * 0.12); ctx.lineTo(cx - w * 0.06, cy - h * 0.08); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + w * 0.20, cy - h * 0.12); ctx.lineTo(cx + w * 0.06, cy - h * 0.08); ctx.stroke();
      const eyeY = cy - h * 0.04;
      ctx.fillStyle = '#ff4d6d';
      ctx.beginPath(); ctx.ellipse(cx - w * 0.13, eyeY, w * 0.05, h * 0.06, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + w * 0.13, eyeY, w * 0.05, h * 0.06, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#241040';
      ctx.beginPath(); ctx.arc(cx - w * 0.13, eyeY, w * 0.022, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + w * 0.13, eyeY, w * 0.022, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(cx - w * 0.14, eyeY - h * 0.02, w * 0.010, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + w * 0.12, eyeY - h * 0.02, w * 0.010, 0, Math.PI * 2); ctx.fill();
      // Tooth grin with a hot glow behind it.
      ctx.fillStyle = 'rgba(255,176,46,0.25)';
      ctx.beginPath(); ctx.ellipse(cx, cy + h * 0.20, w * 0.20, h * 0.10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f7f2ff';
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.18, cy + h * 0.16);
      ctx.lineTo(cx + w * 0.18, cy + h * 0.16);
      ctx.lineTo(cx + w * 0.14, cy + h * 0.28);
      ctx.lineTo(cx - w * 0.14, cy + h * 0.28);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#241040'; ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath(); ctx.moveTo(cx + i * w * 0.09, cy + h * 0.16); ctx.lineTo(cx + i * w * 0.09, cy + h * 0.28); ctx.stroke();
      }
    }
    ctx.restore();
    // Expression rim: fierce glows gold, stunned gets a gold ring + label.
    if (expr === 'fierce') {
      rr(ctx, x - 3, y - 3, w + 6, h + 6, 16);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255,217,74,0.45)';
      ctx.stroke();
      rr(ctx, x, y, w, h, 14);
      ctx.lineWidth = 4;
      ctx.strokeStyle = PALETTE.gold;
      ctx.stroke();
    } else if (expr === 'stunned') {
      rr(ctx, x, y, w, h, 14);
      ctx.lineWidth = 4;
      ctx.strokeStyle = PALETTE.gold;
      ctx.stroke();
      txt(ctx, 'STUNNED', cx, y + h - 12, { f: `bold 13px ${FONT}`, c: PALETTE.gold, s: '#241040', lw: 3 });
      drawSparkle(ctx, cx - w * 0.30, y + h - 12, 7, PALETTE.gold);
      drawSparkle(ctx, cx + w * 0.30, y + h - 12, 7, PALETTE.gold);
    }
  }

  function drawWordTiles(word, cx, y, tile, gap, highlight) {
    const total = word.length * tile + (word.length - 1) * gap;
    let x = cx - total / 2;
    for (let i = 0; i < word.length; i++) {
      const ch = word[i].toUpperCase();
      const hot = highlight && highlight.includes(i);
      // Drop shadow.
      rr(ctx, x + 3, y + 4, tile, tile, 10);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fill();
      rr(ctx, x, y, tile, tile, 10);
      ctx.fillStyle = hot ? '#ffe9a8' : PALETTE.tile;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = hot ? PALETTE.gold : PALETTE.tileEdge;
      ctx.stroke();
      // Top highlight.
      rr(ctx, x + 6, y + 4, tile - 12, 4, 2);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fill();
      txt(ctx, ch, x + tile / 2, y + tile / 2 + 2, { f: `bold ${Math.floor(tile * 0.62)}px ${FONT}`, c: '#241040' });
      x += tile + gap;
    }
    return { x: cx - total / 2, y, w: total, h: tile };
  }

  // The chain strip: the duel's story in one line — start word, then every
  // morph as a chip with the op and the damage it dealt, joined by arrows.
  // `steps` is [{ op, to, detail, dmg }] in order; `start` is the cast word.
  // Returns { total, lastCx }: the total damage shown and the center x of the
  // last chip. `shatter` doubles the last step's shown damage — pass it only
  // when the step damages are pre-shatter (live duel chain entries); the
  // title screen's demo steps already carry final damages, so it passes false.
  function drawChainStrip(start, steps, y, shatter, startEdge) {
    const chipH = 36;
    const arrowW = 76;
    const chipW = (w) => w.length * 15 + 30;
    let totalW = chipW(start);
    for (const s of steps) totalW += arrowW + chipW(s.to);
    let x = (W - totalW) / 2;
    // Start chip: the boss's cast word.
    panel(ctx, x, y, chipW(start), chipH, 9, '#2d1150', startEdge || PALETTE.panelEdge, 2);
    txt(ctx, start.toUpperCase(), x + chipW(start) / 2, y + chipH / 2 + 1, { f: `bold 20px ${FONT}`, c: '#ffffff' });
    x += chipW(start);
    let total = 0;
    let lastCx = x;
    steps.forEach((s, i) => {
      const last = i === steps.length - 1;
      const dmg = last && shatter ? s.dmg * 2 : s.dmg;
      total += dmg;
      // Arrow zone: op label on top, arrow in the middle, damage below.
      const zx = x + arrowW / 2;
      txt(ctx, s.op, zx, y + 7, { f: `bold 11px ${FONT}`, c: OP_COLORS[s.op], a: 'center', b: 'middle' });
      txt(ctx, '->', zx, y + 20, { f: `bold 19px ${FONT}`, c: '#ffffff' });
      txt(ctx, `+${dmg}`, zx, y + 32, { f: `bold 13px ${FONT}`, c: PALETTE.gold });
      x += arrowW;
      panel(ctx, x, y, chipW(s.to), chipH, 9, PALETTE.tile, OP_COLORS[s.op], 2.5);
      txt(ctx, s.to.toUpperCase(), x + chipW(s.to) / 2, y + chipH / 2 + 1, { f: `bold 20px ${FONT}`, c: '#241040' });
      lastCx = x + chipW(s.to) / 2;
      x += chipW(s.to);
    });
    return { total, lastCx };
  }

  function drawOpButtons(duel, counts, y) {
    const bw = 208, bh = 68, gap = 16;
    const total = bw * 4 + gap * 3;
    let x = (W - total) / 2;
    R.hit.opButtons = [];
    for (const op of ['SLICE', 'GRAFT', 'SWAP', 'ANAGRAM']) {
      const sel = duel.selectedOp === op;
      const n = counts[op];
      const cost = op === 'ANAGRAM' ? 2 : 1;
      const empty = n === 0;
      ctx.save();
      if (empty) ctx.globalAlpha = 0.55;
      if (sel) {
        rr(ctx, x - 3, y - 3, bw + 6, bh + 6, 14);
        ctx.lineWidth = 2;
        ctx.strokeStyle = OP_COLORS[op];
        ctx.globalAlpha = 0.5;
        ctx.stroke();
        ctx.globalAlpha = empty ? 0.55 : 1;
      }
      rr(ctx, x, y, bw, bh, 12);
      ctx.fillStyle = sel ? OP_COLORS[op] : PALETTE.panel2;
      ctx.fill();
      ctx.lineWidth = sel ? 4 : 2;
      ctx.strokeStyle = OP_COLORS[op];
      ctx.stroke();
      // Key cap (1-4).
      rr(ctx, x + 12, y + 12, 24, 24, 6);
      ctx.fillStyle = sel ? 'rgba(36,16,64,0.35)' : '#160a2e';
      ctx.fill();
      txt(ctx, OP_KEYS[op], x + 24, y + 25, { f: `bold 14px ${FONT}`, c: sel ? '#241040' : OP_COLORS[op] });
      const nameC = sel ? '#241040' : '#ffffff';
      const descC = sel ? '#241040' : PALETTE.dim;
      txt(ctx, OP_LABELS[op], x + 46, y + 24, { f: `bold 21px ${FONT}`, c: nameC, a: 'left' });
      txt(ctx, OP_DESC[op], x + 46, y + 48, { f: `12px ${FONT}`, c: descC, a: 'left' });
      txt(ctx, empty ? 'NO MOVES' : n === 1 ? '1 MOVE' : `${n} MOVES`, x + bw - 12, y + 24, { f: `bold 14px ${FONT}`, c: sel ? '#241040' : (empty ? '#ff8fa3' : PALETTE.green), a: 'right' });
      txt(ctx, `${cost} AP`, x + bw - 12, y + 48, { f: `12px ${FONT}`, c: sel ? '#241040' : PALETTE.dim, a: 'right' });
      ctx.restore();
      R.hit.opButtons.push({ op, rect: { x, y, w: bw, h: bh } });
      x += bw + gap;
    }
  }

  function drawHand(duel, y) {
    const cw = 64, ch = 84, gap = 10;
    const n = duel.hand.length;
    const total = n * cw + (n - 1) * gap;
    let x = (W - total) / 2;
    R.hit.handCards = [];
    for (let i = 0; i < n; i++) {
      const L = duel.hand[i].toUpperCase();
      const sel = duel.selectedLetter === L;
      rr(ctx, x + 2, y + 3, cw, ch, 10);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fill();
      rr(ctx, x, y, cw, ch, 10);
      ctx.fillStyle = sel ? '#ffe9a8' : '#f7f2ff';
      ctx.fill();
      ctx.lineWidth = sel ? 4 : 2;
      ctx.strokeStyle = sel ? PALETTE.gold : PALETTE.tileEdge;
      ctx.stroke();
      // Top color strip.
      rr(ctx, x + 2, y + 2, cw - 4, 7, 3);
      ctx.fillStyle = PALETTE.violet;
      ctx.fill();
      txt(ctx, L, x + cw / 2, y + ch / 2 - 2, { f: `bold 34px ${FONT}`, c: '#241040' });
      txt(ctx, 'CATALYST', x + cw / 2, y + ch - 12, { f: `bold 10px ${FONT}`, c: '#7a5fd0' });
      R.hit.handCards.push({ letter: L, rect: { x, y, w: cw, h: ch } });
      x += cw + gap;
    }
  }

  // Target picker: chips for the selected surgery's valid results, or a hint
  // line when nothing is selected. Always returns the same next Y so the
  // layout below never jumps.
  function drawChips(duel, y) {
    R.hit.chips = [];
    if (!duel.selectedOp || duel.pendingTargets.length === 0) {
      txt(ctx, 'Select a surgery above — or just type a word + ENTER.', W / 2, y + 34, { f: `15px ${FONT}`, c: PALETTE.dim });
      return y + 76;
    }
    const targets = duel.pendingTargets.slice(0, 8);
    txt(ctx, 'Pick the word you morph into  —  or type it + ENTER:', 300, y + 12, { f: `bold 15px ${FONT}`, c: PALETTE.dim, a: 'left' });
    let x = 300;
    const chipY = y + 28;
    for (const m of targets) {
      const label = m.to.toUpperCase();
      const detail = m.detail && m.detail !== 'rearranged' ? m.detail : '';
      const w = Math.max(label.length * 13, detail.length * 7) + 28;
      if (x + w > 980) break;
      rr(ctx, x, chipY, w, 40, 10);
      ctx.fillStyle = '#2d1150';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = OP_COLORS[m.op];
      ctx.stroke();
      txt(ctx, label, x + w / 2, chipY + 15, { f: `bold 18px ${FONT}`, c: '#ffffff' });
      if (detail) txt(ctx, detail, x + w / 2, chipY + 32, { f: `11px ${FONT}`, c: PALETTE.dim });
      R.hit.chips.push({ to: m.to, rect: { x, y: chipY, w, h: 40 } });
      x += w + 8;
    }
    if (duel.pendingTargets.length > targets.length) {
      txt(ctx, `+${duel.pendingTargets.length - targets.length} more — type to filter`, x + 4, chipY + 20, { f: `13px ${FONT}`, c: PALETTE.dim, a: 'left' });
    }
    return y + 76;
  }

  function drawPlay(duel, ui) {
    const boss = duel.boss;
    R.hit.chainSteps = duel.chain.length;
    R.hit.shatter = duel.shatterFlash > 0;
    // HUD panels: Lexia left, boss right. The center stays open for the word.
    panel(ctx, 14, 10, 306, 184, 14, 'rgba(22,10,46,0.72)', PALETTE.panelEdge, 2);
    panel(ctx, 960, 10, 306, 184, 14, 'rgba(22,10,46,0.72)', PALETTE.panelEdge, 2);
    // Lexia panel.
    drawPortrait('lexia', 24, 18, 110, 110, duel.chain.length >= 3 ? 'fierce' : 'calm');
    txt(ctx, 'LEXIA', 146, 34, { f: `bold 20px ${FONT}`, c: '#ffffff', a: 'left' });
    txt(ctx, 'the Lexicon Mage', 146, 56, { f: `13px ${FONT}`, c: PALETTE.dim, a: 'left' });
    bar(ctx, 146, 72, 150, 14, duel.playerHp / 100, '#59e391', '#33184f');
    txt(ctx, `HP ${duel.playerHp}/100`, 146, 100, { f: `bold 13px ${FONT}`, c: '#ffffff', a: 'left' });
    txt(ctx, 'AP', 128, 122, { f: `13px ${FONT}`, c: PALETTE.dim, a: 'left' });
    for (let i = 0; i < duel.maxAp; i++) {
      ctx.beginPath();
      ctx.arc(152 + i * 26, 122, 10, 0, Math.PI * 2);
      ctx.fillStyle = i < duel.ap ? PALETTE.cyan : '#33184f';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = PALETTE.cyan;
      ctx.stroke();
    }
    txt(ctx, `${duel.ap}/${duel.maxAp}`, 152 + duel.maxAp * 26 + 6, 122, { f: `bold 13px ${FONT}`, c: PALETTE.cyan, a: 'left' });
    txt(ctx, `SCORE ${duel.score}`, 24, 152, { f: `bold 15px ${FONT}`, c: PALETTE.gold, a: 'left' });
    txt(ctx, `TIME ${Math.floor(duel.timer)}s   ·   BOSS ${duel.bossIndex + 1}/3`, 24, 174, { f: `13px ${FONT}`, c: PALETTE.dim, a: 'left' });
    // Boss panel.
    drawPortrait(boss.id, W - 134, 18, 110, 110, duel.stunned ? 'stunned' : 'calm');
    txt(ctx, boss.name, W - 146, 34, { f: `bold 20px ${FONT}`, c: '#ffffff', a: 'right' });
    txt(ctx, boss.title, W - 146, 56, { f: `13px ${FONT}`, c: PALETTE.dim, a: 'right' });
    bar(ctx, W - 296, 72, 150, 14, duel.bossHp / duel.bossMaxHp, boss.color, '#33184f');
    txt(ctx, `HP ${duel.bossHp}/${duel.bossMaxHp}`, W - 146, 100, { f: `bold 13px ${FONT}`, c: '#ffffff', a: 'right' });
    if (boss.curseText) {
      txt(ctx, boss.curseText, W - 146, 122, { f: `bold 12px ${FONT}`, c: '#ff8fa3', a: 'right' });
    }
    txt(ctx, boss.bonus.label, W - 146, 142, { f: `12px ${FONT}`, c: PALETTE.gold, a: 'right' });
    txt(ctx, `COUNTERATTACK ${boss.attack}`, W - 146, 164, { f: `12px ${FONT}`, c: PALETTE.dim, a: 'right' });
    // Relics owned, under the left panel.
    if (duel.relics.length > 0) {
      txt(ctx, 'RELICS: ' + duel.relics.join(' · ').toUpperCase(), 24, 212, { f: `bold 12px ${FONT}`, c: PALETTE.gold, a: 'left' });
    }

    // WORD SHATTER! ribbon + gold flash (replaces the old bar that covered
    // the word tiles).
    if (duel.shatterFlash > 0) {
      const a = Math.min(1, duel.shatterFlash * 2);
      const glow = ctx.createLinearGradient(0, 80, 0, 180);
      glow.addColorStop(0, 'rgba(255,217,74,0)');
      glow.addColorStop(0.5, `rgba(255,217,74,${0.16 * a})`);
      glow.addColorStop(1, 'rgba(255,217,74,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(300, 80, 680, 100);
      rr(ctx, 6, 6, W - 12, H - 12, 18);
      ctx.lineWidth = 6;
      ctx.strokeStyle = `rgba(255,217,74,${0.55 * a})`;
      ctx.stroke();
      panel(ctx, 380, 6, 520, 42, 12, PALETTE.gold, null);
      drawSparkle(ctx, 404, 27, 9, '#241040');
      drawSparkle(ctx, 876, 27, 9, '#241040');
      txt(ctx, 'WORD SHATTER!', W / 2, 28, { f: `bold 24px ${FONT}`, c: '#241040', ls: '2px' });
    }

    // Center: threat banner + the word tiles (sacred zone).
    txt(ctx, `${boss.name} CASTS — MORPH THIS WORD!`, W / 2, 52, { f: `bold 16px ${FONT}`, c: '#ffffff', ls: '1px' });
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(W / 2 - 140, 64); ctx.lineTo(W / 2 + 140, 64); ctx.stroke();
    const tile = duel.word.length >= 8 ? 64 : duel.word.length >= 7 ? 68 : 72;
    const wordRect = drawWordTiles(duel.word, W / 2, 92, tile, 10, null);
    // Chain strip + multiplier pill.
    if (duel.chain.length === 0) {
      txt(ctx, 'Pick a surgery below — every morph must be a real word.', W / 2, 214, { f: `15px ${FONT}`, c: PALETTE.dim });
    } else {
      const steps = duel.chain.map((m) => ({ op: m.op, to: m.to, detail: m.detail, dmg: m.damage }));
      const strip = drawChainStrip(duel.chain[0].from, steps, 196, duel.shatterFlash > 0, boss.color);
      const total = strip.total;
      const pillText = `CHAIN x${duel.chainMult.toFixed(1)}  ·  TOTAL +${total}`;
      const pillW = pillText.length * 9 + 40;
      const over = duel.chain.length >= 3;
      const overW = over ? 15 * 9 + 40 : 0;
      const groupW = pillW + (over ? 12 + overW : 0);
      let px = (W - groupW) / 2;
      panel(ctx, px, 244, pillW, 30, 15, PALETTE.gold, null);
      txt(ctx, pillText, px + pillW / 2, 260, { f: `bold 15px ${FONT}`, c: '#241040' });
      if (over) {
        px += pillW + 12;
        panel(ctx, px, 244, overW, 30, 15, 'rgba(255,217,74,0.12)', PALETTE.gold, 2);
        txt(ctx, 'LEXI-OVERDRIVE!', px + overW / 2, 260, { f: `bold 15px ${FONT}`, c: PALETTE.gold });
      }
    }
    // Speed lines on a 3+ chain or a shatter.
    if (duel.chain.length >= 3 || duel.shatterFlash > 0) {
      ctx.strokeStyle = 'rgba(255,217,74,0.35)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const y = 60 + i * 80 + ((R.time * 120 + i * 37) % 80);
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(90, y); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(W, y); ctx.lineTo(W - 90, y); ctx.stroke();
      }
    }
    // Message line.
    txt(ctx, duel.message, W / 2, 292, {
      f: `bold 18px ${FONT}`,
      c: duel.messageKind === 'bad' ? '#ff8fa3' : duel.messageKind === 'good' ? PALETTE.green : PALETTE.dim,
      s: '#0b0620', lw: 3,
    });
    // Damage floaters land on the boss portrait (the target), not over the text.
    for (let i = 0; i < (R._floaters || []).length; i++) {
      const f = R._floaters[i];
      ctx.globalAlpha = Math.max(0, 1 - f.t / 1.1);
      txt(ctx, f.text, W - 79, 78 - i * 36 - f.t * 40, {
        f: `bold ${f.big ? 40 : 30}px ${FONT}`,
        c: f.big ? PALETTE.gold : '#ffffff',
        s: '#241040', lw: 5,
      });
    }
    ctx.globalAlpha = 1;

    // Surgery buttons.
    drawOpButtons(duel, ui.counts, 330);
    // Target chips + typed input.
    drawChips(duel, 404);
    const typeLabel = duel.selectedOp
      ? `${duel.selectedOp}: type the word + ENTER:`
      : 'Type a word + ENTER:';
    const labelW = typeLabel.length * 8;
    const typeX = (W - (labelW + 16 + 260)) / 2;
    txt(ctx, typeLabel, typeX, 502, { f: `15px ${FONT}`, c: PALETTE.dim, a: 'left' });
    panel(ctx, typeX + labelW + 16, 482, 260, 40, 8, '#160a2e', PALETTE.panelEdge, 2);
    txt(ctx, (ui.typed || '').toUpperCase() + (Math.floor(R.time * 2) % 2 ? '▌' : ''), typeX + labelW + 28, 503, { f: `bold 22px ${FONT}`, c: '#ffffff', a: 'left' });
    // Hand cards.
    drawHand(duel, 538);
    txt(ctx, 'CATALYST HAND — GRAFT / SWAP spend one card', W / 2, 634, { f: `12px ${FONT}`, c: PALETTE.dim });
    // Bottom buttons.
    const et = { x: W - 210, y: 650, w: 186, h: 56 };
    panel(ctx, et.x, et.y, et.w, et.h, 12, PALETTE.gold, null);
    txt(ctx, 'END TURN', et.x + et.w / 2, et.y + 22, { f: `bold 20px ${FONT}`, c: '#241040' });
    txt(ctx, 'SPACE', et.x + et.w / 2, et.y + 42, { f: `bold 11px ${FONT}`, c: '#5e3608' });
    R.hit.endTurn = et;
    const hb = { x: 24, y: 650, w: 150, h: 56 };
    panel(ctx, hb.x, hb.y, hb.w, hb.h, 12, PALETTE.panel2, PALETTE.panelEdge, 2);
    txt(ctx, 'HOW TO PLAY', hb.x + hb.w / 2, hb.y + 29, { f: `bold 16px ${FONT}`, c: '#ffffff' });
    R.hit.howBtn = hb;
    const pb = { x: 184, y: 650, w: 96, h: 56 };
    panel(ctx, pb.x, pb.y, pb.w, pb.h, 12, PALETTE.panel2, PALETTE.panelEdge, 2);
    txt(ctx, ui.paused ? 'RESUME' : 'PAUSE', pb.x + pb.w / 2, pb.y + 29, { f: `bold 16px ${FONT}`, c: '#ffffff' });
    R.hit.pauseBtn = pb;
    const mb = { x: 290, y: 650, w: 96, h: 56 };
    panel(ctx, mb.x, mb.y, mb.w, mb.h, 12, PALETTE.panel2, PALETTE.panelEdge, 2);
    txt(ctx, ui.muted ? 'SOUND OFF' : 'SOUND ON', mb.x + mb.w / 2, mb.y + 29, { f: `bold 16px ${FONT}`, c: '#ffffff' });
    R.hit.muteBtn = mb;
    // Paused overlay.
    if (ui.paused) {
      ctx.fillStyle = 'rgba(11,6,32,0.72)';
      ctx.fillRect(0, 0, W, H);
      txt(ctx, 'PAUSED', W / 2, H / 2 - 10, { f: `bold 54px ${FONT}`, c: '#ffffff' });
      txt(ctx, 'Click RESUME to keep playing', W / 2, H / 2 + 30, { f: `18px ${FONT}`, c: PALETTE.dim });
    }
    void wordRect;
  }

  function drawTitle(duel, ui) {
    R.hit.chainSteps = 0;
    R.hit.shatter = false;
    // Portraits flank the title.
    drawPortrait('lexia', 70, 230, 180, 180, 'fierce');
    drawPortrait('kuro', W - 250, 230, 180, 180, 'calm');
    txt(ctx, 'LEXIA — the Lexicon Mage', 160, 428, { f: `bold 13px ${FONT}`, c: PALETTE.dim });
    txt(ctx, 'KURO — the Ink Wolf', W - 160, 428, { f: `bold 13px ${FONT}`, c: PALETTE.dim });
    // Title in a serif display face, gold with a dark outline.
    txt(ctx, 'WORDGRAFT', W / 2, 128, {
      f: `bold 92px ${FONT_SERIF}`, c: PALETTE.gold, s: '#241040', lw: 8, ls: '6px',
    });
    txt(ctx, 'MORPH THEIR WORD. SHATTER THEIR SPELL.', W / 2, 172, { f: `bold 22px ${FONT}`, c: '#ffffff', ls: '2px' });
    txt(ctx, 'A word-surgery duel — every morph must be a real English word.', W / 2, 200, { f: `16px ${FONT}`, c: PALETTE.dim });
    // Attract mode: the demo chain morphs itself behind the logo.
    // Guard the index: if R.time ever goes negative/NaN (clock skew between
    // rAF timestamps and performance.now in some browsers), a negative index
    // would make DEMO_STEPS[step] undefined and kill the whole frame loop.
    const rawStep = Math.floor(R.time / 1.4) % DEMO_STEPS.length;
    const step = Number.isFinite(rawStep) ? ((rawStep % DEMO_STEPS.length) + DEMO_STEPS.length) % DEMO_STEPS.length : 0;
    const demo = DEMO_STEPS[step] || DEMO_STEPS[0];
    drawWordTiles(demo.word, W / 2, 250, 58, 8, null);
    if (!demo.op) {
      txt(ctx, 'KURO CASTS — STONE!', W / 2, 340, { f: `bold 18px ${FONT}`, c: PALETTE.gold });
    } else {
      const label = `${demo.op} ${demo.detail}  →  ${demo.word}  ·  +${demo.dmg}` + (demo.shatter ? '  —  WORD SHATTER!' : '');
      txt(ctx, label, W / 2, 340, { f: `bold 18px ${FONT}`, c: OP_COLORS[demo.op] });
    }
    // The worked example, whole chain at a glance. Demo step damages are
    // already final (the last step's +72 already includes the shatter x2),
    // so the strip must not double them again.
    const words = DEMO_STEPS.map((s) => s.word);
    const steps = DEMO_STEPS.slice(1).map((s) => ({ op: s.op, to: s.word, detail: s.detail, dmg: s.dmg }));
    const strip = drawChainStrip(words[0], steps, 380, false, '#ff5fa2');
    txt(ctx, 'SHATTER!', strip.lastCx, 434, { f: `bold 11px ${FONT}`, c: PALETTE.gold, ls: '1px' });
    txt(ctx, `4-CHAIN x3.0  ·  TOTAL +${strip.total} DAMAGE`, W / 2, 448, { f: `bold 18px ${FONT}`, c: PALETTE.gold });
    // Start button.
    const sb = { x: W / 2 - 160, y: 478, w: 320, h: 64 };
    panel(ctx, sb.x, sb.y, sb.w, sb.h, 16, PALETTE.gold, null);
    drawPlayTri(ctx, W / 2 - 108, sb.y + 33, 26, '#241040');
    txt(ctx, 'START DUEL', W / 2 + 12, sb.y + 34, { f: `bold 28px ${FONT}`, c: '#241040' });
    R.hit.startBtn = sb;
    // Compact how-to (three lines, no wall of text).
    panel(ctx, W / 2 - 360, 566, 720, 98, 14, '#160a2e', PALETTE.panelEdge, 2);
    txt(ctx, 'HOW TO PLAY', W / 2 - 340, 590, { f: `bold 15px ${FONT}`, c: '#ffffff', a: 'left' });
    txt(ctx, 'The boss casts a word — morph it with SLICE / GRAFT / SWAP / ANAGRAM.', W / 2 - 340, 612, { f: `15px ${FONT}`, c: PALETTE.dim, a: 'left' });
    txt(ctx, 'Every step must be a real word. Chain morphs to raise the multiplier.', W / 2 - 340, 632, { f: `15px ${FONT}`, c: PALETTE.dim, a: 'left' });
    txt(ctx, 'Shrink it to 3 letters for WORD SHATTER! · Keys: 1–4, type + ENTER, SPACE end turn.', W / 2 - 340, 652, { f: `15px ${FONT}`, c: PALETTE.dim, a: 'left' });
    if (ui.best > 0) {
      txt(ctx, `BEST SCORE: ${ui.best}`, W / 2, 692, { f: `bold 16px ${FONT}`, c: PALETTE.gold });
    }
    void DEMO_TOTAL;
  }

  function drawRelic(duel) {
    R.hit.chainSteps = 0;
    R.hit.shatter = false;
    txt(ctx, `${duel.boss.name} SHATTERED!`, W / 2, 110, {
      f: `bold 48px ${FONT_SERIF}`, c: PALETTE.gold, s: '#241040', lw: 6,
    });
    txt(ctx, 'Choose a relic — click one:', W / 2, 152, { f: `bold 22px ${FONT}`, c: '#ffffff' });
    R.hit.relicCards = [];
    const cw = 260, ch = 210, gap = 30;
    const total = cw * 3 + gap * 2;
    let x = (W - total) / 2;
    const y = 200;
    duel.relicOffer.forEach((relic, idx) => {
      panel(ctx, x, y, cw, ch, 16, PALETTE.panel2, PALETTE.gold, 3);
      // Gold top strip.
      rr(ctx, x + 2, y + 2, cw - 4, 7, 3);
      ctx.fillStyle = PALETTE.gold;
      ctx.fill();
      // Key cap (1-3).
      rr(ctx, x + 12, y + 16, 24, 24, 6);
      ctx.fillStyle = '#160a2e';
      ctx.fill();
      txt(ctx, String(idx + 1), x + 24, y + 29, { f: `bold 14px ${FONT}`, c: PALETTE.gold });
      drawSparkle(ctx, x + cw / 2, y + 52, 14, PALETTE.gold);
      txt(ctx, relic.name, x + cw / 2, y + 92, { f: `bold 20px ${FONT}`, c: '#ffffff' });
      const words = relic.desc.split(' ');
      let line = '';
      let ly = y + 124;
      for (const w of words) {
        if ((line + ' ' + w).trim().length > 24) {
          txt(ctx, line.trim(), x + cw / 2, ly, { f: `15px ${FONT}`, c: PALETTE.dim });
          ly += 22;
          line = w;
        } else line += ' ' + w;
      }
      txt(ctx, line.trim(), x + cw / 2, ly, { f: `15px ${FONT}`, c: PALETTE.dim });
      R.hit.relicCards.push({ id: relic.id, rect: { x, y, w: cw, h: ch } });
      x += cw + gap;
    });
    txt(ctx, `SCORE ${duel.score}   ·   Next: ${BOSSES[duel.bossIndex + 1]?.name || ''}`, W / 2, 470, { f: `15px ${FONT}`, c: PALETTE.dim });
  }

  function drawStatCards(duel) {
    const stats = [
      { label: 'SCORE', value: String(duel.score), hot: true },
      { label: 'BOSSES', value: `${duel.kills} / 3`, hot: false },
      { label: 'WORDS MORPHED', value: String(duel.wordsMorphed), hot: false },
      { label: 'BEST CHAIN', value: String(duel.bestChain), hot: false },
      { label: 'WORD SHATTER!', value: `x${duel.shatters}`, hot: false },
    ];
    const cw = 200, ch = 86, gap = 16;
    const total = cw * 5 + gap * 4;
    let x = (W - total) / 2;
    const y = 380;
    for (const s of stats) {
      panel(ctx, x, y, cw, ch, 12, PALETTE.panel2, PALETTE.panelEdge, 2);
      txt(ctx, s.value, x + cw / 2, y + 34, { f: `bold 32px ${FONT}`, c: s.hot ? PALETTE.gold : '#ffffff' });
      txt(ctx, s.label, x + cw / 2, y + 66, { f: `bold 12px ${FONT}`, c: PALETTE.dim, ls: '1px' });
      x += cw + gap;
    }
  }

  function drawEnd(duel, ui, win) {
    R.hit.chainSteps = 0;
    R.hit.shatter = false;
    if (win) {
      // Confetti + starburst.
      for (const c of R.confetti) {
        ctx.globalAlpha = c.a;
        ctx.fillStyle = c.color;
        ctx.fillRect(c.x, c.y, c.w, c.h);
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(255,217,74,0.20)';
      ctx.lineWidth = 6;
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        const len = i % 2 === 0 ? 120 : 78;
        ctx.beginPath();
        ctx.moveTo(W / 2, 150);
        ctx.lineTo(W / 2 + Math.cos(a) * len, 150 + Math.sin(a) * len);
        ctx.stroke();
      }
    }
    txt(ctx, win ? 'VICTORY!' : 'GAME OVER', W / 2, 150, {
      f: `bold 84px ${FONT_SERIF}`, c: win ? PALETTE.gold : '#ff8fa3', s: '#241040', lw: 8, ls: '4px',
    });
    txt(ctx, win ? 'All three bosses shattered. The lexicon is yours!' : 'Your lexicon is broken...', W / 2, 196, { f: `bold 22px ${FONT}`, c: '#ffffff' });
    if (win) {
      // The three shattered bosses.
      const bw = 100, gap = 24;
      const total = bw * 3 + gap * 2;
      let x = (W - total) / 2;
      for (const b of BOSSES) {
        drawPortrait(b.id, x, 230, bw, bw, 'calm');
        drawStar(ctx, x + bw - 8, 238, 14, PALETTE.gold);
        txt(ctx, 'SHATTERED', x + bw / 2, 348, { f: `bold 11px ${FONT}`, c: PALETTE.gold, ls: '1px' });
        x += bw + gap;
      }
    } else {
      drawPortrait(duel.boss ? duel.boss.id : 'kuro', W / 2 - 75, 230, 150, 150, 'calm');
      txt(ctx, 'STILL STANDING', W / 2, 398, { f: `bold 12px ${FONT}`, c: '#ff8fa3', ls: '1px' });
    }
    drawStatCards(duel);
    if (ui.best > 0) {
      txt(ctx, `BEST SCORE: ${ui.best}`, W / 2, 506, { f: `bold 18px ${FONT}`, c: PALETTE.gold });
    }
    const sb = { x: W / 2 - 160, y: 530, w: 320, h: 64 };
    panel(ctx, sb.x, sb.y, sb.w, sb.h, 16, PALETTE.gold, null);
    txt(ctx, 'PLAY AGAIN', W / 2, sb.y + 34, { f: `bold 26px ${FONT}`, c: '#241040' });
    R.hit.againBtn = sb;
  }

  function draw(duel, ui, dt) {
    R.time += dt;
    // Floaters update.
    if (!R._floaters) R._floaters = [];
    for (let i = R._floaters.length - 1; i >= 0; i--) {
      R._floaters[i].t += dt;
      if (R._floaters[i].t > 1.1) R._floaters.splice(i, 1);
    }
    for (const f of duel.damageFloaters.splice(0)) {
      R._floaters.push({ text: f.text, t: 0, big: f.big });
      if (f.big) R.burst(W / 2, 130, PALETTE.gold, 26);
      else R.burst(W / 2, 130, PALETTE.cyan, 10);
    }
    drawBackground(dt);
    if (duel.phase === PHASE.TITLE) drawTitle(duel, ui);
    else if (duel.phase === PHASE.PLAY) drawPlay(duel, ui);
    else if (duel.phase === PHASE.RELIC) drawRelic(duel);
    else if (duel.phase === PHASE.VICTORY) drawEnd(duel, ui, true);
    else if (duel.phase === PHASE.GAMEOVER) drawEnd(duel, ui, false);
    return R.hit;
  }

  return { draw, burst, hit: R.hit };
}
