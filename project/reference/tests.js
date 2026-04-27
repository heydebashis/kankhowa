// Asomiya Phonetic Engine — Golden Test Cases
//
// Every Assamese word our keyboard claims to support is enumerated here.
// These same cases get exported as JSON for the Swift and C++ ports — any
// divergence between platforms is a bug.

export const TEST_CASES = [
  // ─── 1. Independent vowels ────────────────────────────────────────────────
  { input: 'a',     expected: 'অ',   note: 'independent অ' },
  { input: 'aa',    expected: 'আ',   note: 'independent আ (long)' },
  { input: 'A',     expected: 'আ',   note: 'capital A = আ' },
  { input: 'i',     expected: 'ই',   note: 'independent ই' },
  { input: 'ii',    expected: 'ঈ',   note: 'independent ঈ' },
  { input: 'u',     expected: 'উ',   note: 'independent উ' },
  { input: 'rri',   expected: 'ঋ',   note: 'independent ঋ' },
  { input: 'e',     expected: 'এ',   note: 'independent এ' },
  { input: 'oi',    expected: 'ঐ',   note: 'independent ঐ' },
  { input: 'o',     expected: 'ও',   note: 'independent ও' },
  { input: 'ou',    expected: 'ঔ',   note: 'independent ঔ' },

  // ─── 2. Consonants with inherent vowel ────────────────────────────────────
  { input: 'k',     expected: 'ক',   note: 'consonant + inherent অ' },
  { input: 'kh',    expected: 'খ',   note: 'aspirated kh' },
  { input: 'g',     expected: 'গ',   note: '' },
  { input: 'r',     expected: 'ৰ',   note: '⭐ Assamese ৰ (U+09F0)' },
  { input: 'w',     expected: 'ৱ',   note: '⭐ Assamese ৱ (U+09F1)' },
  { input: 'z',     expected: 'য',   note: 'antasthya ya' },
  { input: 'y',     expected: 'য়',   note: 'ya with nukta (soft y)' },
  { input: 'sh',    expected: 'শ',   note: 'palatal sibilant' },
  { input: 'Sh',    expected: 'ষ',   note: 'retroflex sibilant' },
  { input: 's',     expected: 'স',   note: 'dental sibilant' },
  { input: 'x',     expected: 'স',   note: 'Assamese-style x = স' },

  // ─── 3. Consonant + vowel matra ───────────────────────────────────────────
  { input: 'ka',    expected: 'ক',   note: 'inherent vowel — matra empty' },
  { input: 'kaa',   expected: 'কা',  note: 'k + আ matra' },
  { input: 'ki',    expected: 'কি',  note: 'k + ি' },
  { input: 'kii',   expected: 'কী',  note: 'k + ী' },
  { input: 'ku',    expected: 'কু',  note: 'k + ু' },
  { input: 'ke',    expected: 'কে',  note: 'k + ে' },
  { input: 'koi',   expected: 'কৈ',  note: 'k + ৈ' },
  { input: 'ko',    expected: 'কো',  note: 'k + ো' },
  { input: 'kou',   expected: 'কৌ',  note: 'k + ৌ' },

  // ─── 4. Conjuncts (consonant + consonant via halant) ──────────────────────
  { input: 'kr',    expected: 'ক্ৰ',  note: 'k + halant + ৰ' },
  { input: 'kt',    expected: 'ক্ত',  note: 'k + halant + t' },
  { input: 'sht',   expected: 'শ্ত',  note: 'sh + halant + t' },
  { input: 'tr',    expected: 'ত্ৰ',  note: '⭐ Assamese ত্ৰ (with ৰ)' },
  { input: 'pr',    expected: 'প্ৰ',  note: 'p + halant + ৰ' },
  { input: 'br',    expected: 'ব্ৰ',  note: 'b + halant + ৰ' },
  { input: 'kkh',   expected: 'ক্ষ',  note: 'alias kkh → ক্ষ' },
  { input: 'khy',   expected: 'ক্ষ',  note: 'alias khy → ক্ষ' },
  { input: 'kSh',   expected: 'ক্ষ',  note: 'k + Sh → ক্ষ direct' },
  { input: 'gy',    expected: 'জ্ঞ',  note: 'alias gy → জ্ঞ' },
  { input: 'jn',    expected: 'জ্ঞ',  note: 'alias jn → জ্ঞ' },

  // ─── 5. Diacritics ────────────────────────────────────────────────────────
  { input: 'oM',    expected: 'ওং',  note: 'anusvara' },
  { input: 'duHkho', expected: 'দুঃখো', note: 'visarga' },
  { input: 'ca~da', expected: 'চঁদ',  note: 'chandrabindu' },

  // ─── 6. Halant (explicit) ─────────────────────────────────────────────────
  { input: 'k.',    expected: 'ক্',   note: 'explicit halant' },

  // ─── 7. Khanda-ta ─────────────────────────────────────────────────────────
  { input: 'bha//', expected: 'ভৎ',   note: 'khanda ta via //' },

  // ─── 8. Split marker ──────────────────────────────────────────────────────
  { input: 'm`oi',  expected: 'মঐ',  note: 'split breaks consonant→matra (m alone, then ঐ)' },

  // ─── 9. Common Assamese words (whole-word overrides) ──────────────────────
  { input: 'moi',     expected: 'মই',         note: '⭐ "I" — override' },
  { input: 'axom',    expected: 'অসম',        note: '⭐ "Assam" — override' },
  { input: 'oxom',    expected: 'অসম',        note: 'alt spelling — override' },
  { input: 'axomiya', expected: 'অসমীয়া',     note: '⭐ "Assamese" — override' },
  { input: 'bhal',    expected: 'ভাল',        note: '⭐ "good" — override' },
  { input: 'nomoskar',expected: 'নমস্কাৰ',     note: '⭐ "namaskar" — override' },
  { input: 'dhonyobad',expected: 'ধন্যবাদ',   note: '⭐ "thank you" — override' },

  // ─── 10. Multi-syllable words built from rules ────────────────────────────
  { input: 'tumi',    expected: 'তুমি',        note: '"you" (familiar)' },
  { input: 'tumaak',  expected: 'তুমাক',       note: '"to you"' },
  { input: 'paao',    expected: 'পাও',         note: '"get" — vowel cluster' },
  { input: 'kotha',   expected: 'কথা',         note: '"word" — k + অ + th + আ' },
  { input: 'baat',    expected: 'বাত',         note: '"path"' },
  { input: 'ghor',    expected: 'ঘৰ',          note: '"home" — uses ৰ' },
  { input: 'jol',     expected: 'জল',          note: '"water"' },
  { input: 'phul',    expected: 'ফুল',         note: '"flower"' },
  { input: 'rongali', expected: 'ৰঙালি',       note: '"Rongali" festival — Ng + matras' },
  { input: 'biduyt',  expected: 'বিদুয়ত',     note: 'colloquial "electricity"' },
  { input: 'shri',    expected: 'শ্ৰি',        note: '"shri" honorific (short i)' },
  { input: 'shrii',   expected: 'শ্ৰী',        note: '"shri" with long ii' },

  // ─── 11. Sentences ────────────────────────────────────────────────────────
  { input: 'moi axom',    expected: 'মই অসম',  note: 'sentence with overrides' },
  { input: 'tumi bhal',   expected: 'তুমি ভাল', note: 'two-word sentence' },
  { input: 'moi tumaak bhal pao',
    expected: 'মই তুমাক ভাল পাও',
    note: '⭐ "I love you"' },

  // ─── 12. Numerals ─────────────────────────────────────────────────────────
  { input: '0123456789', expected: '০১২৩৪৫৬৭৮৯', note: 'Assamese numerals' },
  { input: '2026',       expected: '২০২৬',       note: 'year' },

  // ─── 13. Punctuation ──────────────────────────────────────────────────────
  { input: 'moi|',       expected: 'মই।',        note: 'danda full stop' },
  { input: 'moi||',      expected: 'মই॥',        note: 'double danda' },
  { input: 'moi,',       expected: 'মই,',        note: 'comma passes through' },
];

/**
 * Run all tests against a transliteration function.
 * @param {(s: string) => string} fn
 * @returns {{passed:number, failed:number, results: Array}}
 */
export function runTests(fn) {
  const results = TEST_CASES.map((tc) => {
    let actual = '';
    let error = null;
    try {
      actual = fn(tc.input);
    } catch (e) {
      error = e.message;
    }
    return {
      ...tc,
      actual,
      error,
      pass: !error && actual === tc.expected,
    };
  });
  const passed = results.filter((r) => r.pass).length;
  const failed = results.length - passed;
  return { passed, failed, total: results.length, results };
}
