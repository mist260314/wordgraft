// WORDGRAFT — shared constants: bosses, relics, surgery costs, scoring, palette.
// Every number the duel runs on lives here, so the rules are readable at a glance.

export const FIELD = { width: 1280, height: 720 };

// Fixed timestep for the main loop: the duel advances in 1/60 s steps.
export const STEP = 1 / 60;

// --- Surgery operations -------------------------------------------------------
export const OPS = {
  SLICE: 'SLICE',
  GRAFT: 'GRAFT',
  SWAP: 'SWAP',
  ANAGRAM: 'ANAGRAM',
};

// AP cost per surgery. ANAGRAM costs 2; the FREE ANAGRAM relic drops it to 1.
export const OP_COST = { SLICE: 1, GRAFT: 1, SWAP: 1, ANAGRAM: 2 };
// Base damage per surgery, before the chain multiplier.
export const OP_DAMAGE = { SLICE: 12, GRAFT: 15, SWAP: 15, ANAGRAM: 20 };
// Chain multiplier by chain step (1-based): step 1 x1.0, 2 x1.5, 3 x2.2, 4+ x3.0.
export const CHAIN_MULT = [1.0, 1.5, 2.2, 3.0];
export const SHATTER_AT_LEN = 3; // morph the enemy word to <=3 letters: WORD SHATTER!
export const SHATTER_MULT = 2; // shattering morph deals double damage
export const RARE_LETTERS = new Set(['J', 'K', 'Q', 'X', 'Z']);

export const PLAYER = { maxHp: 100, baseAp: 3, baseHand: 5 };
export const ROUND_SECONDS = 90; // per-boss timer; on timeout the boss lands a heavy hit
export const TIMEOUT_HIT = 25;

// --- Bosses ------------------------------------------------------------------
export const BOSSES = [
  {
    id: 'kuro',
    name: 'KURO',
    title: 'the Ink Wolf',
    hp: 100,
    attack: 10,
    wordLen: [6, 6],
    curse: null,
    curseText: '',
    bonus: { id: 'five', label: 'BONUS: land a 5-letter word' },
    color: '#8f7bff',
    dark: '#4a2d8f',
  },
  {
    id: 'vexa',
    name: 'VEXA',
    title: 'the Mirror Witch',
    hp: 150,
    attack: 14,
    wordLen: [6, 7],
    curse: 'vowelTax',
    curseText: 'CURSE: VOWEL TAX — vowels cost +1 AP',
    bonus: { id: 'rare', label: 'BONUS: use a rare letter J K Q X Z' },
    color: '#ff5fa2',
    dark: '#8f1d55',
  },
  {
    id: 'morphax',
    name: 'MORPHAX',
    title: 'the Word Eater',
    hp: 200,
    attack: 18,
    wordLen: [7, 8],
    curse: 'ironChain',
    curseText: 'CURSE: IRON CHAIN — chain caps at x2.2',
    bonus: { id: 'chain4', label: 'BONUS: reach a 4-chain' },
    color: '#ffb02e',
    dark: '#8f5a00',
  },
];

// --- Relics (pick 1 of 3 after each boss) --------------------------------------
export const RELICS = [
  { id: 'freeAnagram', name: 'FREE ANAGRAM', desc: 'ANAGRAM costs 1 AP instead of 2.' },
  { id: 'rareFang', name: 'RARE FANG', desc: 'Rare letters J K Q X Z deal x2 damage.' },
  { id: 'secondWind', name: 'SECOND WIND', desc: '+1 AP every turn (4 AP).' },
  { id: 'mend', name: 'MEND', desc: 'Heal 30 HP right now.' },
  { id: 'extraCard', name: 'EXTRA CARD', desc: '+1 catalyst card every turn (6 cards).' },
  { id: 'sharpSlice', name: 'SHARP SLICE', desc: 'SLICE deals +10 damage.' },
];

// Letter frequency weights for dealing catalyst cards (English letter frequency).
export const LETTER_WEIGHTS = {
  A: 82, B: 15, C: 28, D: 43, E: 127, F: 22, G: 20, H: 61, I: 70, J: 2,
  K: 8, L: 40, M: 24, N: 68, O: 75, P: 19, Q: 1, R: 60, S: 63, T: 91,
  U: 28, V: 10, W: 24, X: 2, Y: 20, Z: 1,
};

// --- Presentation --------------------------------------------------------------
export const PALETTE = {
  bgTop: '#1a0b2e',
  bgMid: '#2d1150',
  bgBottom: '#0b0620',
  panel: '#241040',
  panelEdge: '#6b4bd8',
  gold: '#ffd94a',
  pink: '#ff5fa2',
  violet: '#8f7bff',
  cyan: '#4be1ff',
  green: '#59e391',
  red: '#ff4d6d',
  ink: '#f4efff',
  dim: '#b9a8e8',
  tile: '#f7f2ff',
  tileEdge: '#c9b8ff',
  panel2: '#1d0c38',
  panelDeep: '#160a2e',
  goldDeep: '#e8a91c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const FONT_SERIF = 'Georgia, "Times New Roman", serif';
export const BEST_KEY = 'wordgraft.best';
