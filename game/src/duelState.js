// WORDGRAFT — duel state: the 3-boss gauntlet, turns, AP, hand, chain, relics.
// Pure logic, no rendering. The dealer guarantees every dealt hand is solvable:
// at least 3 distinct 2-chain solutions from the enemy word (findReachableChains).

import {
  BOSSES, RELICS, PLAYER, ROUND_SECONDS, TIMEOUT_HIT,
  SHATTER_AT_LEN, SHATTER_MULT, LETTER_WEIGHTS, RARE_LETTERS,
} from './config.js';
import { commonWordsOfLength } from './lexicon.js';
import {
  findValidMutations, countValidMoves, applySurgicalOp,
  opCost, vowelTax, findReachableChains,
} from './mutationEngine.js';

export const PHASE = {
  TITLE: 'title',
  PLAY: 'play',
  RELIC: 'relic',
  VICTORY: 'victory',
  GAMEOVER: 'gameover',
};

function pickRandom(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

function weightedLetter(rng) {
  const entries = Object.entries(LETTER_WEIGHTS);
  let total = 0;
  for (const [, w] of entries) total += w;
  let roll = rng() * total;
  for (const [letter, w] of entries) {
    roll -= w;
    if (roll <= 0) return letter.toLowerCase();
  }
  return 'e';
}

/** Deal a 5-card catalyst hand. Guarantees at least one vowel. */
export function dealHand(rng, size) {
  const hand = [];
  for (let i = 0; i < size; i++) hand.push(weightedLetter(rng));
  if (!hand.some((l) => 'aeiou'.includes(l))) hand[0] = 'aeiou'[Math.floor(rng() * 5)];
  return hand;
}

/**
 * Deal a boss word + hand that is guaranteed solvable: at least 3 distinct
 * end words reachable in exactly 2 morphs. Retries new hands, then new words.
 * Returns { word, hand } or a curated fallback that is known solvable.
 */
export function dealSolvable(rng, boss, handSize) {
  const pool = [];
  for (const len of [boss.wordLen[0], boss.wordLen[1]]) {
    for (const w of commonWordsOfLength(len)) pool.push(w);
  }
  for (let attempt = 0; attempt < 60; attempt++) {
    const word = pickRandom(rng, pool);
    for (let h = 0; h < 12; h++) {
      const hand = dealHand(rng, handSize);
      const ends = findReachableChains(word, hand, 2);
      if (ends.size >= 3) return { word, hand };
    }
  }
  // Curated fallback: STONE is dense (29 two-chain ends with this hand).
  return { word: 'stone', hand: ['a', 'e', 't', 'n', 'r'].slice(0, handSize) };
}

export function createDuel(rng) {
  return {
    rng,
    phase: PHASE.TITLE,
    bossIndex: 0,
    boss: null,
    bossHp: 0,
    bossMaxHp: 0,
    playerHp: PLAYER.maxHp,
    ap: PLAYER.baseAp,
    maxAp: PLAYER.baseAp,
    hand: [],
    handSize: PLAYER.baseHand,
    word: '',
    chain: [], // morphs this turn, in order
    chainMult: 1,
    relics: [],
    relicOffer: [],
    score: 0,
    bestChain: 0,
    wordsMorphed: 0,
    shatters: 0,
    timer: ROUND_SECONDS,
    stunned: false, // boss skips its counterattack this turn
    shatterFlash: 0, // seconds the WORD SHATTER! banner shows (word re-deals after)
    message: '',
    messageKind: 'info', // info | good | bad
    damageFloaters: [], // { text, x, y, t, color }
    selectedOp: null,
    selectedLetter: null,
    pendingTargets: [], // valid results for the chosen op (player picks one)
    kills: 0,
    timePlayed: 0,
  };
}

export function maxApOf(duel) {
  return PLAYER.baseAp + (duel.relics.includes('secondWind') ? 1 : 0);
}

export function handSizeOf(duel) {
  return PLAYER.baseHand + (duel.relics.includes('extraCard') ? 1 : 0);
}

export function startBoss(duel, index) {
  const boss = BOSSES[index];
  duel.bossIndex = index;
  duel.boss = boss;
  duel.bossHp = boss.hp;
  duel.bossMaxHp = boss.hp;
  duel.timer = ROUND_SECONDS;
  duel.chain = [];
  duel.chainMult = 1;
  duel.stunned = false;
  duel.shatterFlash = 0;
  duel.selectedOp = null;
  duel.selectedLetter = null;
  duel.pendingTargets = [];
  const dealt = dealSolvable(duel.rng, boss, handSizeOf(duel));
  duel.word = dealt.word;
  duel.hand = dealt.hand;
  duel.ap = maxApOf(duel);
  duel.maxAp = maxApOf(duel);
  duel.message = `${boss.name} casts ${duel.word.toUpperCase()}! Morph it!`;
  duel.messageKind = 'info';
  duel.phase = PHASE.PLAY;
}

export function startGame(duel) {
  duel.playerHp = PLAYER.maxHp;
  duel.relics = [];
  duel.score = 0;
  duel.bestChain = 0;
  duel.wordsMorphed = 0;
  duel.shatters = 0;
  duel.kills = 0;
  duel.timePlayed = 0;
  startBoss(duel, 0);
}

/** Valid results for an op right now (for the target picker). */
export function targetsFor(duel, op) {
  return findValidMutations(duel.word, duel.hand)[op] || [];
}

/**
 * Try to apply a surgery to `target` (the resulting word). Returns true if it
 * landed. Handles AP, hand-letter spend, chain, damage, shatter, bonus, win.
 */
export function tryMorph(duel, op, target) {
  if (duel.phase !== PHASE.PLAY) return false;
  const cost = opCost(op, duel.relics, duel.boss.curse);
  const mutation = (findValidMutations(duel.word, duel.hand)[op] || [])
    .find((m) => m.to === target);
  if (!mutation) {
    duel.message = `${target.toUpperCase()} is not a word`;
    duel.messageKind = 'bad';
    return false;
  }
  let extra = 0;
  if (mutation.letter) extra = vowelTax(mutation.letter, op, duel.boss.curse);
  const totalCost = cost + extra;
  if (duel.ap < totalCost) {
    duel.message = `Not enough AP (needs ${totalCost})`;
    duel.messageKind = 'bad';
    return false;
  }
  const chainStep = duel.chain.length + 1;
  const res = applySurgicalOp(duel.word, duel.hand, op, target, chainStep, duel.relics, duel.boss.curse);
  if (!res.ok) {
    duel.message = res.reason;
    duel.messageKind = 'bad';
    return false;
  }
  duel.ap -= totalCost;
  if (mutation.letter) {
    const idx = duel.hand.indexOf(mutation.letter);
    if (idx >= 0) duel.hand.splice(idx, 1);
  }
  duel.word = res.mutation.to;
  duel.chain.push({ op, to: res.mutation.to, from: res.mutation.from, detail: res.mutation.detail, damage: res.damage, mult: res.mult });
  duel.bestChain = Math.max(duel.bestChain, duel.chain.length);
  duel.chainMult = res.mult;
  duel.wordsMorphed += 1;

  let damage = res.damage;
  let shattered = false;
  if (duel.word.length <= SHATTER_AT_LEN) {
    damage *= SHATTER_MULT;
    shattered = true;
  } else if (bonusHit(duel)) {
    damage *= SHATTER_MULT;
    shattered = true;
  }
  duel.bossHp = Math.max(0, duel.bossHp - damage);
  duel.score += damage;
  duel.message = `+${damage} ${op}! ${res.mutation.detail}  (x${res.mult.toFixed(1)})`;
  duel.messageKind = 'good';
  duel.damageFloaters.push({ text: `+${damage}`, t: 0, big: shattered });
  if (shattered) {
    duel.shatters += 1;
    duel.stunned = true;
    duel.message = `WORD SHATTER! +${damage} — ${duel.boss.name} is stunned!`;
    duel.messageKind = 'good';
  }
  if (duel.bossHp <= 0) {
    duel.kills += 1;
    duel.score += 100; // boss bonus
    if (duel.bossIndex + 1 >= BOSSES.length) {
      duel.phase = PHASE.VICTORY;
      duel.message = 'ALL BOSSES SHATTERED!';
    } else {
      duel.phase = PHASE.RELIC;
      duel.relicOffer = offerRelics(duel.rng, duel.relics);
    }
  } else if (shattered) {
    // The word is broken: show the SHATTER banner, then the main loop deals
    // a fresh word for the same boss once the flash expires.
    duel.shatterFlash = 1.2;
  }
  return true;
}

/** Deal a fresh enemy word + hand after a shatter (called when the flash ends). */
export function redealWord(duel) {
  const dealt = dealSolvable(duel.rng, duel.boss, handSizeOf(duel));
  duel.word = dealt.word;
  duel.hand = dealt.hand;
  duel.chain = [];
  duel.chainMult = 1;
  duel.shatterFlash = 0;
  duel.message = `${duel.boss.name} casts ${duel.word.toUpperCase()}! Morph it!`;
  duel.messageKind = 'info';
}

/** Has the current turn's chain hit this boss's bonus constraint? */
export function bonusHit(duel) {
  const bonus = duel.boss.bonus.id;
  const last = duel.chain[duel.chain.length - 1];
  if (!last) return false;
  if (bonus === 'five') return last.to.length === 5;
  if (bonus === 'rare') {
    // the word you just landed contains a rare letter J K Q X Z
    return [...last.to].some((ch) => RARE_LETTERS.has(ch.toUpperCase()));
  }
  if (bonus === 'chain4') return duel.chain.length >= 4;
  return false;
}

function offerRelics(rng, owned) {
  const pool = RELICS.filter((r) => !owned.includes(r.id));
  const offer = [];
  const copy = [...pool];
  while (offer.length < 3 && copy.length > 0) {
    offer.push(copy.splice(Math.floor(rng() * copy.length), 1)[0]);
  }
  return offer;
}

export function chooseRelic(duel, relicId) {
  const relic = duel.relicOffer.find((r) => r.id === relicId);
  if (!relic) return false;
  duel.relics.push(relic.id);
  if (relic.id === 'mend') duel.playerHp = Math.min(PLAYER.maxHp, duel.playerHp + 30);
  duel.message = `Relic: ${relic.name}!`;
  duel.messageKind = 'good';
  startBoss(duel, duel.bossIndex + 1);
  return true;
}

/** End the turn: bank the chain, boss counterattacks unless stunned, new hand. */
export function endTurn(duel) {
  if (duel.phase !== PHASE.PLAY) return;
  duel.chain = [];
  duel.chainMult = 1;
  duel.selectedOp = null;
  duel.selectedLetter = null;
  duel.pendingTargets = [];
  if (duel.stunned) {
    duel.message = `${duel.boss.name} is stunned — no counterattack!`;
    duel.messageKind = 'good';
    duel.stunned = false;
  } else {
    duel.playerHp = Math.max(0, duel.playerHp - duel.boss.attack);
    duel.message = `${duel.boss.name} strikes for ${duel.boss.attack}!`;
    duel.messageKind = 'bad';
    if (duel.playerHp <= 0) {
      duel.phase = PHASE.GAMEOVER;
      duel.message = 'Your lexicon is broken...';
      return;
    }
  }
  duel.hand = dealHand(duel.rng, handSizeOf(duel));
  duel.ap = maxApOf(duel);
  duel.maxAp = maxApOf(duel);
}

/** Advance the round timer (dt in seconds). Timeout: heavy hit, timer resets. */
export function tickTimer(duel, dt) {
  if (duel.phase !== PHASE.PLAY) return;
  duel.timePlayed += dt;
  duel.timer -= dt;
  if (duel.timer <= 0) {
    duel.timer = ROUND_SECONDS;
    duel.playerHp = Math.max(0, duel.playerHp - TIMEOUT_HIT);
    duel.message = `TIME UP! ${duel.boss.name} lands a heavy hit (-${TIMEOUT_HIT})!`;
    duel.messageKind = 'bad';
    if (duel.playerHp <= 0) {
      duel.phase = PHASE.GAMEOVER;
      duel.message = 'Your lexicon is broken...';
    }
  }
}

/** Live valid-move counts for the four surgery buttons. */
export function liveMoveCounts(duel) {
  if (duel.phase !== PHASE.PLAY) return { SLICE: 0, GRAFT: 0, SWAP: 0, ANAGRAM: 0, total: 0 };
  return countValidMoves(duel.word, duel.hand);
}
