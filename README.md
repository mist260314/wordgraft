[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/mist260314/wordgraft/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/mist260314/wordgraft/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

# WORDGRAFT

A morphological spell-duel word game for [make.fun's "Build a Word Game People Want to Play" bounty](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01).

Morph the enemy's word with four surgeries — every step must be a valid English word:

- **SLICE** — remove 1–2 letters
- **GRAFT** — insert a letter from your hand
- **SWAP** — replace a letter with one from your hand
- **ANAGRAM** — rearrange all the letters

Chain moves to raise the multiplier (x1.0 → x1.5 → x2.2 → x3.0). Shrink the word to 3 letters or fewer, or hit a bonus constraint, to trigger **WORD SHATTER!** for double counterattack damage.

## How to play

Open `game/index.html` in a browser (keyboard required). Click **START DUEL** (or press any key) to begin. Three-boss gauntlet — KURO, VEXA, MORPHAX — 90 seconds per boss, 5 catalyst letter cards and 3 AP per turn, pick 1 of 3 relics after each boss.

## Shots

`?shot=start|play|shatter|end&seed=1` stages a reproducible scene for screenshots.

## Tech

Canvas 2D, fixed-step simulation, 31,355-word lexicon. No dependencies, no network.
