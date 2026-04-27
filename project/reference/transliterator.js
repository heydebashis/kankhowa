// Asomiya Phonetic Engine — Transliteration Algorithm
//
// Converts romanized input into Assamese Unicode using a state machine.
// Pure function — no side effects. Same input always produces same output.
// This file is the spec. Swift and C++ ports must produce identical output.

import {
  VOWEL_INDEPENDENT, VOWEL_MATRA,
  CONSONANT, SPECIAL, DIGITS, PUNCTUATION,
  ALIASES, WORD_OVERRIDES,
  SPLIT_MARKER, HALANT,
} from './mappings.js';

// ─── Pre-built lookup structures ────────────────────────────────────────────

const VOWEL_KEYS = Object.keys(VOWEL_INDEPENDENT);
const CONSONANT_KEYS = Object.keys(CONSONANT);
const SPECIAL_KEYS = Object.keys(SPECIAL);
const PUNCT_KEYS = Object.keys(PUNCTUATION);

const VOWEL_SET = new Set(VOWEL_KEYS);
const CONSONANT_SET = new Set(CONSONANT_KEYS);
const SPECIAL_SET = new Set(SPECIAL_KEYS);
const PUNCT_SET = new Set(PUNCT_KEYS);

// All recognised tokens, sorted longest-first so greedy matching picks "aa" over "a".
const ALL_TOKENS = [...VOWEL_KEYS, ...CONSONANT_KEYS, ...SPECIAL_KEYS, ...PUNCT_KEYS]
  .sort((a, b) => b.length - a.length);

const ALIAS_KEYS = Object.keys(ALIASES).sort((a, b) => b.length - a.length);

// ─── Word boundaries ────────────────────────────────────────────────────────
// We segment input on whitespace so word-level overrides can apply.
// Punctuation like commas / periods are NOT word breaks — they pass through.

const WHITESPACE_RE = /(\s+)/;

// ─── State machine constants ────────────────────────────────────────────────

const STATE_NONE = 'NONE';                       // start of word, or after vowel
const STATE_CONSONANT_OPEN = 'CONSONANT_OPEN';   // last emit was a consonant — can take matra or join

// ─── Core transliteration ───────────────────────────────────────────────────

/**
 * Transliterate a single string.
 * @param {string} input  Romanized input (any length).
 * @param {object} [opts]
 * @param {boolean} [opts.assameseDigits=true]  Convert 0-9 to Assamese numerals.
 * @returns {string} Assamese Unicode.
 */
export function transliterate(input, opts = {}) {
  const { assameseDigits = true } = opts;
  if (!input) return '';

  // Split on whitespace so we can apply word-level overrides.
  const parts = input.split(WHITESPACE_RE);
  return parts
    .map((part) => (WHITESPACE_RE.test(part) ? part : transliterateWord(part, { assameseDigits })))
    .join('');
}

function transliterateWord(word, opts) {
  if (!word) return '';

  // 1. Word-override fast path.
  if (WORD_OVERRIDES[word]) return WORD_OVERRIDES[word];

  // 2. Strip trailing punctuation, transliterate body, then reattach.
  //    Allows "moi," to match "moi" override and produce "মই,".
  const trailingPunctMatch = word.match(/[.,;:!?'"()\[\]{}]+$/);
  if (trailingPunctMatch && trailingPunctMatch[0] !== word) {
    const body = word.slice(0, -trailingPunctMatch[0].length);
    return transliterateWord(body, opts) + trailingPunctMatch[0];
  }
  const leadingPunctMatch = word.match(/^[.,;:!?'"()\[\]{}]+/);
  if (leadingPunctMatch && leadingPunctMatch[0] !== word) {
    const body = word.slice(leadingPunctMatch[0].length);
    return leadingPunctMatch[0] + transliterateWord(body, opts);
  }

  // 3. Apply aliases (longest-first string replacement).
  let working = word;
  for (const alias of ALIAS_KEYS) {
    if (working.includes(alias)) {
      working = working.split(alias).join(ALIASES[alias]);
    }
  }

  // 4. Tokenize.
  const tokens = tokenize(working);

  // 5. Assemble Unicode using state machine.
  return assemble(tokens, opts);
}

/**
 * Greedy longest-match tokenizer.
 * Unrecognised characters become 'literal' tokens (digits, punctuation, etc).
 */
function tokenize(input) {
  const tokens = [];
  let i = 0;
  const n = input.length;

  while (i < n) {
    // Split marker — emits no token, just resets state downstream.
    if (input[i] === SPLIT_MARKER) {
      tokens.push({ type: 'split' });
      i += 1;
      continue;
    }

    let matched = null;
    for (const tok of ALL_TOKENS) {
      if (input.startsWith(tok, i)) {
        matched = tok;
        break;
      }
    }

    if (matched) {
      tokens.push({ type: classify(matched), value: matched });
      i += matched.length;
    } else {
      tokens.push({ type: 'literal', value: input[i] });
      i += 1;
    }
  }
  return tokens;
}

function classify(tok) {
  if (VOWEL_SET.has(tok)) return 'vowel';
  if (CONSONANT_SET.has(tok)) return 'consonant';
  if (SPECIAL_SET.has(tok)) return 'special';
  if (PUNCT_SET.has(tok)) return 'punct';
  return 'literal';
}

/**
 * State-machine assembly:
 *   • vowel after consonant   → matra (vowel sign)
 *   • vowel otherwise         → independent vowel
 *   • consonant after consonant → halant + consonant (forms conjunct)
 *   • consonant otherwise     → standalone consonant
 *   • '.' after consonant     → halant (suppress inherent vowel)
 *   • M/H/~ → diacritics, attach to current syllable
 *   • '//' → ৎ (khanda ta), detaches from preceding consonant
 *   • split marker (`)        → reset state, emit nothing
 */
function assemble(tokens, opts) {
  let out = '';
  let state = STATE_NONE;

  for (const tok of tokens) {
    switch (tok.type) {
      case 'vowel': {
        if (state === STATE_CONSONANT_OPEN) {
          out += VOWEL_MATRA[tok.value];
        } else {
          out += VOWEL_INDEPENDENT[tok.value];
        }
        state = STATE_NONE;
        break;
      }
      case 'consonant': {
        if (state === STATE_CONSONANT_OPEN) {
          out += HALANT + CONSONANT[tok.value];
        } else {
          out += CONSONANT[tok.value];
        }
        state = STATE_CONSONANT_OPEN;
        break;
      }
      case 'special': {
        if (tok.value === '.') {
          if (state === STATE_CONSONANT_OPEN) out += HALANT;
          state = STATE_NONE;
        } else if (tok.value === '//') {
          // Khanda-ta: if preceded by an open consonant, that consonant gets
          // its inherent vowel (state break), then ৎ.
          out += SPECIAL[tok.value];
          state = STATE_NONE;
        } else {
          // M, H, ~ — diacritics. Don't change consonant chain meaningfully,
          // but they sit on a vowel-bearing syllable, so break the chain.
          out += SPECIAL[tok.value];
          state = STATE_NONE;
        }
        break;
      }
      case 'punct': {
        out += PUNCTUATION[tok.value];
        state = STATE_NONE;
        break;
      }
      case 'split': {
        state = STATE_NONE;
        break;
      }
      case 'literal': {
        const c = tok.value;
        if (opts.assameseDigits && /[0-9]/.test(c)) {
          out += DIGITS[c];
        } else if (!/[A-Za-z]/.test(c)) {
          out += c;
        }
        // Orphan ASCII letters are dropped — we never emit English glyphs.
        state = STATE_NONE;
        break;
      }
    }
  }
  return out;
}

// ─── Live-typing helper (for IME integration) ───────────────────────────────
//
// IMEs need to know "given the user's current composition buffer, what should
// the visible preedit string look like, and is this a 'committed' state?".
//
// For our phonetic engine, every keystroke produces a valid intermediate render.
// Composition commits on whitespace, punctuation, or Enter — handled by the
// platform layer, not here.

/**
 * Render the live composition buffer.
 * @param {string} buffer  Current keystrokes accumulated since last commit.
 * @returns {string} Live Assamese rendering.
 */
export function renderComposition(buffer) {
  return transliterate(buffer);
}
