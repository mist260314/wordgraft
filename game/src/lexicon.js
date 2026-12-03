// WORDGRAFT — lexicon: loads the wordlist, builds the lookup indexes.
// The wordlist ships as game/data/words.txt (one space-separated line,
// 31,355 real dictionary words, 3-8 letters) so the dossier source text
// stays small and the file counts as a single line of data.
// For the single-file playtest copy, main.js passes the text inline instead.

let WORDS = []; // sorted array of lowercase words
let WORD_SET = new Set();
let ANAGRAM_INDEX = new Map(); // sorted-letters signature -> [words]
let COMMON_WORDS = []; // frequent words only (boss words come from here)
let loaded = false;

/** Signature used for anagram lookup: the word's letters, sorted. */
export function anagramSignature(word) {
  return [...word].sort().join('');
}

/** Parse raw wordlist text (words separated by any whitespace) into the indexes. */
export function buildLexiconIndex(text) {
  WORDS = [];
  WORD_SET = new Set();
  ANAGRAM_INDEX = new Map();
  for (const raw of text.split(/\s+/)) {
    const w = raw.trim().toLowerCase();
    if (!/^[a-z]{3,8}$/.test(w)) continue;
    if (WORD_SET.has(w)) continue;
    WORD_SET.add(w);
    WORDS.push(w);
    const sig = anagramSignature(w);
    let bucket = ANAGRAM_INDEX.get(sig);
    if (!bucket) {
      bucket = [];
      ANAGRAM_INDEX.set(sig, bucket);
    }
    bucket.push(w);
  }
  WORDS.sort();
  loaded = true;
  return WORDS.length;
}

/** Parse the common-words text (frequent words only, for dealing boss words). */
export function buildCommonIndex(text) {
  COMMON_WORDS = [];
  const seen = new Set();
  for (const raw of text.split(/\s+/)) {
    const w = raw.trim().toLowerCase();
    if (!/^[a-z]{3,8}$/.test(w) || seen.has(w)) continue;
    seen.add(w);
    COMMON_WORDS.push(w);
  }
  COMMON_WORDS.sort();
  return COMMON_WORDS.length;
}

/** Load both lists. `inline` is the words.txt text for the single-file build
 *  (with `inlineCommon` the common.txt text); otherwise the files are
 *  fetched from data/ (served over HTTP). */
export async function loadLexicon(inline, inlineCommon) {
  let wordsText = inline;
  let commonText = inlineCommon || null;
  if (!wordsText) {
    wordsText = await (await fetch('data/words.txt')).text();
    commonText = await (await fetch('data/common.txt')).text();
  }
  const n = buildLexiconIndex(wordsText);
  if (commonText) buildCommonIndex(commonText);
  return n;
}

export function lexiconLoaded() {
  return loaded;
}

export function isWord(word) {
  return WORD_SET.has(String(word).toLowerCase());
}

/** All words of an exact length (used by the dealer). */
export function wordsOfLength(len) {
  return WORDS.filter((w) => w.length === len);
}

/** Common (frequent) words of an exact length — the boss-word pool. */
export function commonWordsOfLength(len) {
  return COMMON_WORDS.filter((w) => w.length === len);
}

/** Every valid word with exactly these letters, except the word itself. */
export function findAnagrams(word) {
  const bucket = ANAGRAM_INDEX.get(anagramSignature(word)) || [];
  return bucket.filter((w) => w !== word);
}

export function lexiconSize() {
  return WORDS.length;
}

export function commonSize() {
  return COMMON_WORDS.length;
}
