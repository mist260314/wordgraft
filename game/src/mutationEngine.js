// WORDGRAFT — mutation engine: the four word surgeries and the chain math.
// Every morph must land on a real English word, checked against the lexicon.
// A "mutation" is { op, from, to, detail } where detail names what changed
// (removed letters, inserted letter + position, replaced letter, or ANAGRAM).

import { OP_COST, OP_DAMAGE, CHAIN_MULT, RARE_LETTERS } from './config.js';
import { isWord, findAnagrams } from './lexicon.js';

/** All distinct valid results of SLICE on `word` (remove 1 or 2 letters). */
export function sliceResults(word) {
  const out = new Map();
  for (let i = 0; i < word.length; i++) {
    const one = word.slice(0, i) + word.slice(i + 1);
    if (one.length >= 3 && isWord(one)) {
      out.set(one, { op: 'SLICE', from: word, to: one, detail: `-${word[i].toUpperCase()}` });
    }
    for (let j = i + 1; j < word.length; j++) {
      const two = word.slice(0, i) + word.slice(i + 1, j) + word.slice(j + 1);
      if (two.length >= 3 && isWord(two)) {
        out.set(two, { op: 'SLICE', from: word, to: two, detail: `-${word[i].toUpperCase()}${word[j].toUpperCase()}` });
      }
    }
  }
  return [...out.values()];
}

/** All distinct valid results of GRAFT on `word` using one letter from `hand`. */
export function graftResults(word, hand) {
  const out = new Map();
  for (const letter of new Set(hand)) {
    for (let i = 0; i <= word.length; i++) {
      if (word.length + 1 > 8) break;
      const g = word.slice(0, i) + letter + word.slice(i);
      if (isWord(g)) {
        out.set(g, { op: 'GRAFT', from: word, to: g, detail: `+${letter.toUpperCase()}`, letter });
      }
    }
  }
  return [...out.values()];
}

/** All distinct valid results of SWAP on `word` using one letter from `hand`. */
export function swapResults(word, hand) {
  const out = new Map();
  for (const letter of new Set(hand)) {
    for (let i = 0; i < word.length; i++) {
      if (word[i] === letter) continue;
      const s = word.slice(0, i) + letter + word.slice(i + 1);
      if (isWord(s)) {
        out.set(s, { op: 'SWAP', from: word, to: s, detail: `${word[i].toUpperCase()}→${letter.toUpperCase()}`, letter });
      }
    }
  }
  return [...out.values()];
}

/** All distinct valid results of ANAGRAM on `word` (rearrange all letters). */
export function anagramResults(word) {
  return findAnagrams(word).map((to) => ({ op: 'ANAGRAM', from: word, to, detail: 'rearranged' }));
}

/** Every valid mutation of `word` with the current `hand`, grouped by op. */
export function findValidMutations(word, hand) {
  return {
    SLICE: sliceResults(word),
    GRAFT: graftResults(word, hand),
    SWAP: swapResults(word, hand),
    ANAGRAM: anagramResults(word),
  };
}

/** How many distinct valid results each surgery has right now (shown on buttons). */
export function countValidMoves(word, hand) {
  const all = findValidMutations(word, hand);
  return {
    SLICE: all.SLICE.length,
    GRAFT: all.GRAFT.length,
    SWAP: all.SWAP.length,
    ANAGRAM: all.ANAGRAM.length,
    total: all.SLICE.length + all.GRAFT.length + all.SWAP.length + all.ANAGRAM.length,
  };
}

/** AP cost of an op under the current relics and boss curse. */
export function opCost(op, relics, curse) {
  let cost = OP_COST[op];
  if (op === 'ANAGRAM' && relics.includes('freeAnagram')) cost = 1;
  return cost;
}

/** Extra AP when a vowel letter is used for GRAFT/SWAP under VEXA's vowel tax. */
export function vowelTax(letter, op, curse) {
  if (curse !== 'vowelTax') return 0;
  if ((op === 'GRAFT' || op === 'SWAP') && 'aeiou'.includes(letter)) return 1;
  return 0;
}

/**
 * Apply one surgery. Returns { ok, mutation, damage, reason }.
 * `relics` is the player's relic id list; `curse` the boss curse id (or null).
 * `chainStep` is 1-based: the step number inside the current turn's chain.
 */
export function applySurgicalOp(word, hand, op, arg, chainStep, relics, curse) {
  const all = findValidMutations(word, hand)[op] || [];
  let pick = null;
  if (op === 'SLICE') pick = all.find((m) => m.to === arg);
  else if (op === 'GRAFT' || op === 'SWAP') pick = all.find((m) => m.to === arg);
  else if (op === 'ANAGRAM') pick = all.find((m) => m.to === arg);
  if (!pick) {
    return { ok: false, reason: `${(arg || '').toUpperCase()} is not a word` };
  }
  const mult = chainMultiplier(chainStep, curse);
  let damage = Math.round(OP_DAMAGE[op] * mult);
  if (op === 'SLICE' && relics.includes('sharpSlice')) damage += 10;
  // RARE FANG doubles damage when the spent hand letter is rare (J K Q X Z).
  // ANAGRAM spends no hand letter, so it never triggers.
  if (relics.includes('rareFang') && pick.letter && RARE_LETTERS.has(pick.letter.toUpperCase())) damage *= 2;
  return { ok: true, mutation: pick, damage, mult };
}

/** Chain multiplier for a step (1-based), capped by MORPHAX's iron chain. */
export function chainMultiplier(chainStep, curse) {
  const idx = Math.min(chainStep, CHAIN_MULT.length) - 1;
  let mult = CHAIN_MULT[idx];
  if (curse === 'ironChain') mult = Math.min(mult, 2.2);
  return mult;
}

/**
 * Score a finished chain: total damage of its morphs.
 * `morphs` is [{ op, damage }] in order.
 */
export function evaluateMorphChain(morphs) {
  return morphs.reduce((sum, m) => sum + (m.damage || 0), 0);
}

/**
 * BFS over the mutation graph: distinct end words reachable from `word`
 * in exactly `depth` steps with this `hand`. Used by the dealer to guarantee
 * the dealt hand is solvable.
 */
export function findReachableChains(word, hand, depth) {
  let current = new Set([word]);
  for (let d = 0; d < depth; d++) {
    const next = new Set();
    for (const w of current) {
      const all = findValidMutations(w, hand);
      for (const op of ['SLICE', 'GRAFT', 'SWAP', 'ANAGRAM']) {
        for (const m of all[op]) next.add(m.to);
      }
    }
    current = next;
    if (current.size === 0) break;
  }
  return current;
}
