// WORDGRAFT — screenshot staging: ?shot=start|play|shatter|end&seed=N
// renders a fixed scene twice and sets window.__shotReady, exactly like the
// racing game's shots.js. Screenshots are real renders of the game's own code.
// Staged duels force the word STONE with a fixed hand so the chain is exact.

import { PHASE, createDuel, startGame, tryMorph, targetsFor, liveMoveCounts } from './duelState.js';
import { STEP } from './config.js';

function forceStoneDuel(duel) {
  startGame(duel);
  duel.word = 'stone';
  duel.hand = ['a', 'e', 't', 'n', 'r'];
  duel.ap = 3;
  duel.chain = [];
  duel.chainMult = 1;
}

export function stageShot(name, duel, ui, draw) {
  const paint = () => {
    draw(duel, ui, STEP);
    draw(duel, ui, STEP);
  };
  if (name === 'start') {
    // Title / attract: the demo chain is already morphing behind the logo.
    duel.phase = PHASE.TITLE;
    paint();
  } else if (name === 'play') {
    // Mid-duel, boss 1, a 2-chain in progress: STONE -> TONE -> NOTE.
    // SWAP is the staged selection: it has the richest target chips (4).
    forceStoneDuel(duel);
    tryMorph(duel, 'SLICE', 'tone');
    tryMorph(duel, 'ANAGRAM', 'note');
    duel.selectedOp = 'SWAP';
    duel.pendingTargets = targetsFor(duel, 'SWAP');
    ui.typed = 'non'; // mid-typing NONE, a SWAP target
    ui.counts = liveMoveCounts(duel); // boot() refreshed counts before the duel started
    paint();
  } else if (name === 'shatter') {
    // WORD SHATTER! moment: STONE -> TONE -> TOE (3 letters), boss stunned.
    forceStoneDuel(duel);
    tryMorph(duel, 'SLICE', 'tone');
    tryMorph(duel, 'SLICE', 'toe');
    ui.counts = liveMoveCounts(duel);
    paint();
  } else if (name === 'end') {
    // Victory screen after the gauntlet.
    startGame(duel);
    duel.bossHp = 0;
    duel.kills = 3;
    duel.score = 1240;
    duel.wordsMorphed = 14;
    duel.bestChain = 4;
    duel.shatters = 3;
    duel.phase = PHASE.VICTORY;
    paint();
  } else {
    paint();
  }
  window.__shotReady = true;
}
