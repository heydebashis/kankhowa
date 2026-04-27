// Asomiya Phonetic Engine — Character Mappings
// Source of truth for macOS (Swift) and Windows (C++) ports.
//
// Script: Eastern Nagari (Bengali-Assamese), Unicode block U+0980–U+09FF.
// Assamese-specific:
//   ৰ U+09F0 (RA)  — not Bengali র U+09B0
//   ৱ U+09F1 (WA)  — not Bengali ব U+09AC

// ─── Vowels ─────────────────────────────────────────────────────────────────
// Two shapes: independent (start of word / after vowel) and matra (after consonant).
// Key = what the user types.

export const VOWEL_INDEPENDENT = Object.freeze({
  'a':   'অ',
  'aa':  'আ',  'A':  'আ',
  'i':   'ই',
  'ii':  'ঈ',  'I':  'ঈ',
  'u':   'উ',
  'uu':  'ঊ',  'U':  'ঊ',
  'rri': 'ঋ',
  'e':   'এ',
  'oi':  'ঐ',  'OI': 'ঐ',
  'o':   'ও',
  'ou':  'ঔ',  'OU': 'ঔ',
});

export const VOWEL_MATRA = Object.freeze({
  'a':   '',      // inherent vowel — visually nothing
  'aa':  'া',  'A':  'া',
  'i':   'ি',
  'ii':  'ী',  'I':  'ী',
  'u':   'ু',
  'uu':  'ূ',  'U':  'ূ',
  'rri': 'ৃ',
  'e':   'ে',
  'oi':  'ৈ',  'OI': 'ৈ',
  'o':   'ো',
  'ou':  'ৌ',  'OU': 'ৌ',
});

// ─── Consonants ─────────────────────────────────────────────────────────────

export const CONSONANT = Object.freeze({
  // velars
  'k':   'ক',  'kh':  'খ',  'g':  'গ',  'gh': 'ঘ',  'Ng': 'ঙ',
  // palatals
  'c':   'চ',  'ch':  'ছ',  'j':  'জ',  'jh': 'ঝ',  'NG': 'ঞ',
  // retroflexes
  'T':   'ট',  'Th':  'ঠ',  'D':  'ড',  'Dh': 'ঢ',  'N':  'ণ',
  // dentals
  't':   'ত',  'th':  'থ',  'd':  'দ',  'dh': 'ধ',  'n':  'ন',
  // labials
  'p':   'প',  'ph':  'ফ',  'f':  'ফ',
  'b':   'ব',  'bh':  'ভ',  'v':  'ভ',  'm':  'ম',
  // semivowels / liquids — ASSAMESE-specific
  'z':   'য',          // antasthya ya (Assamese: often "z" sound)
  'y':   'য়',         // ya with nukta (softer y)
  'r':   'ৰ',          // ⭐ ASSAMESE RA (U+09F0)
  'l':   'ল',
  'w':   'ৱ',          // ⭐ ASSAMESE WA (U+09F1)
  // sibilants
  'sh':  'শ',          // palatal
  'Sh':  'ষ',          // retroflex
  's':   'স',          // dental / alveolar
  'x':   'স',          // Assamese "x" sound — alias for স
  'h':   'হ',
  // nukta letters
  'RR':  'ড়',  'DH': 'ঢ়',  'Y': 'য়',
});

// ─── Specials / diacritics ──────────────────────────────────────────────────

export const SPECIAL = Object.freeze({
  'M': 'ং',      // anusvara (ending nasal)
  'H': 'ঃ',      // visarga
  '~': 'ঁ',      // chandrabindu (nasalization)
  '.': '্',      // explicit halant — suppresses inherent vowel
  '//': 'ৎ',     // khanda ta (joined-t)
});

// Digits — Assamese numerals.
// Users can hit digits directly; we map them. Original digits stay if user prefers Latin
// (toggle in settings — v1 defaults to Assamese digits while IME is active).
export const DIGITS = Object.freeze({
  '0': '০', '1': '১', '2': '২', '3': '৩', '4': '৪',
  '5': '৫', '6': '৬', '7': '৭', '8': '৮', '9': '৯',
});

// ─── Assamese punctuation ───────────────────────────────────────────────────
// Danda (।) is the full stop in Assamese.

export const PUNCTUATION = Object.freeze({
  '|': '।',      // single danda (full stop)
  '||': '॥',     // double danda (verse separator)
});

// ─── Aliases: multichar phonetic shortcuts ──────────────────────────────────
// Applied as pre-processing before tokenization. Longest matches replaced first.
// These exist because the "natural" English spelling of certain Assamese sounds
// doesn't map cleanly to the phoneme rules above.

export const ALIASES = Object.freeze({
  // ক্ষ family — "kkh" and "khy" both expand to k + Sh (retroflex)
  'kkha': 'kSha',  'kkhe': 'kShe',  'kkhi': 'kShi',  'kkho': 'kSho',  'kkhu': 'kShu',
  'kkhI': 'kShI',  'kkhU': 'kShU',
  'khya': 'kShA',  'khye': 'kShe',  'khyi': 'kShi',  'khyo': 'kSho',  'khyu': 'kShu',
  'kkh':  'kSh',   'khy':  'kSh',

  // জ্ঞ family — j + ঞ (NG = palatal nasal)
  'gya':  'jNGA',  'gye':  'jNGe',  'gyi':  'jNGi',  'gyo':  'jNGo',  'gyu':  'jNGu',
  'jna':  'jNGA',  'jne':  'jNGe',  'jni':  'jNGi',  'jno':  'jNGo',  'jnu':  'jNGu',
  'gy':   'jNG',   'jn':   'jNG',

  // ত্ৰ — "tra" is natural but we want Assamese ৰ. Already correct via engine.
  // No alias needed (t + r → ত্ৰ automatically).

  // ঞ্জ / ঞ্চ — "nja", "ncha" common spellings
  'nja':  'NGja',  'njo':  'NGjo',  'nji':  'NGji',
  'ncha': 'NGcha', 'ncho': 'NGcho', 'nchi': 'NGchi',

  // Common Assamese-specific: "oxom" → অসম (Axomiya speakers write "x" for স)
  // Already handled via x→স in CONSONANT map.

  // Khanda-ta shortcut — "tt" at word-end is ambiguous, so users must type "//"
  // explicitly for ৎ. No alias.
});

// ─── Hard-coded whole-word corrections ──────────────────────────────────────
// Highest-frequency Assamese words that need special handling (independent
// vowels after consonants, irregular spellings). Applied as whole-word match
// BEFORE any other processing. Keyed by romanized input → literal output.

export const WORD_OVERRIDES = Object.freeze({
  'moi':   'মই',           // "I" (Assamese pronoun)
  'Moi':   'মই',
  'xi':    'সি',           // "he/she" colloquial
  'Xi':    'সি',
  'axom':  'অসম',          // "Assam"
  'Axom':  'অসম',
  'oxom':  'অসম',
  'axomia':  'অসমীয়া',
  'axomiya': 'অসমীয়া',
  'asomiya': 'অসমীয়া',
  'nomoskar': 'নমস্কাৰ',
  'dhonyobad': 'ধন্যবাদ',
  'bhal':   'ভাল',
  'bhaal':  'ভাল',
});

// ─── Zero-width joiner / non-joiner ─────────────────────────────────────────
// Rendering hints for conjuncts. The backtick is a "split" marker the user
// can insert to break a would-be conjunct (e.g. "ma`i" → মই not মৈ).

export const SPLIT_MARKER = '`';       // user-typed hint — produces nothing
export const ZWNJ = '\u200C';          // zero-width non-joiner
export const ZWJ  = '\u200D';          // zero-width joiner
export const HALANT = '্';              // U+09CD
