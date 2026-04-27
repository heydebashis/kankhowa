// Assamese phonetic engine — extracted from reference/transliterator.js
// Single self-contained IIFE that exposes window.AsmEngine.

(function () {
  'use strict';

  const VOWEL_INDEPENDENT = {
    'a':'অ', 'aa':'আ','A':'আ',
    'i':'ই', 'ii':'ঈ','I':'ঈ',
    'u':'উ', 'uu':'ঊ','U':'ঊ',
    'rri':'ঋ',
    'e':'এ', 'E':'এ',
    'oi':'ঐ','OI':'ঐ',
    'o':'ও', 'O':'ও',
    'ou':'ঔ','OU':'ঔ',
  };
  const VOWEL_MATRA = {
    'a':'',  'aa':'া','A':'া',
    'i':'ি','ii':'ী','I':'ী',
    'u':'ু','uu':'ূ','U':'ূ',
    'rri':'ৃ',
    'e':'ে','E':'ে',
    'oi':'ৈ','OI':'ৈ',
    'o':'ো','O':'ো',
    'ou':'ৌ','OU':'ৌ',
  };
  const CONSONANT = {
    'k':'ক','kh':'খ','g':'গ','gh':'ঘ','Ng':'ঙ',
    'c':'চ','ch':'ছ','j':'জ','jh':'ঝ','NG':'ঞ',
    'T':'ট','Th':'ঠ','D':'ড','Dh':'ঢ','N':'ণ',
    't':'ত','th':'থ','d':'দ','dh':'ধ','n':'ন',
    'p':'প','ph':'ফ','f':'ফ',
    'b':'ব','bh':'ভ','v':'ভ','m':'ম',
    'y':'য','z':'য','Y':'য়',
    'r':'ৰ',
    'l':'ল',
    'w':'ৱ',
    'sh':'শ','Sh':'ষ','s':'স','x':'স','h':'হ',
    'RR':'ড়','DH':'ঢ়',
  };
  const SPECIAL = {
    'M':'ং','H':'ঃ','~':'ঁ','.':'্','//':'ৎ',
  };
  const DIGITS = {'0':'০','1':'১','2':'২','3':'৩','4':'৪','5':'৫','6':'৬','7':'৭','8':'৮','9':'৯'};
  const PUNCT = {'|':'।','||':'॥'};
  const ALIASES = {
    'kkha':'kSha','kkhe':'kShe','kkhi':'kShi','kkho':'kSho','kkhu':'kShu',
    'kkhI':'kShI','kkhU':'kShU','kkhA':'kShA',
    'kkh':'kSh',
    'gya':'jNGA','gye':'jNGe','gyi':'jNGi','gyo':'jNGo','gyu':'jNGu',
    'jna':'jNGA','jne':'jNGe','jni':'jNGi','jno':'jNGo','jnu':'jNGu',
    'gy':'jNG','jn':'jNG',
  };
  const WORD_OVERRIDES = {
    'moi':'মই','Moi':'মই',
    'xi':'সি','Xi':'সি',
    'axom':'অসম','Axom':'অসম','oxom':'অসম',
    'axomia':'অসমীয়া','axomiya':'অসমীয়া','asomiya':'অসমীয়া',
    'nomoskar':'নমস্কাৰ',
    'dhonyobad':'ধন্যবাদ',
    'bhal':'ভাল','bhaal':'ভাল',
    'kene':'কেনে','kenekoi':'কেনেকৈ',
    'apuni':'আপুনি','tumi':'তুমি','toi':'তই',
    'ki':'কি','kot':'কত','kiyo':'কিয়',
    'hol':'হল','hoi':'হয়','nohoi':'নহয়',
    'ghor':'ঘৰ','pani':'পানী','bhat':'ভাত',
    'ma':'মা','deuta':'দেউতা','kokaideu':'ককাইদেউ','baideu':'বাইদেউ',
  };
  const HALANT = '্';
  const SPLIT_MARKER = '`';

  const VOWEL_KEYS = Object.keys(VOWEL_INDEPENDENT);
  const CONSONANT_KEYS = Object.keys(CONSONANT);
  const SPECIAL_KEYS = Object.keys(SPECIAL);
  const PUNCT_KEYS = Object.keys(PUNCT);
  const VOWEL_SET = new Set(VOWEL_KEYS);
  const CONSONANT_SET = new Set(CONSONANT_KEYS);
  const SPECIAL_SET = new Set(SPECIAL_KEYS);
  const PUNCT_SET = new Set(PUNCT_KEYS);
  const ALL_TOKENS = [...VOWEL_KEYS, ...CONSONANT_KEYS, ...SPECIAL_KEYS, ...PUNCT_KEYS]
    .sort((a, b) => b.length - a.length);
  const ALIAS_KEYS = Object.keys(ALIASES).sort((a, b) => b.length - a.length);
  const WHITESPACE_RE = /(\s+)/;
  const TRAILING_PUNCT_RE = /[.,;:!?'"()\[\]{}]+$/;
  const LEADING_PUNCT_RE  = /^[.,;:!?'"()\[\]{}]+/;

  function transliterate(input) {
    if (!input) return '';
    return input.split(WHITESPACE_RE).map(p =>
      WHITESPACE_RE.test(p) ? p : transliterateWord(p)
    ).join('');
  }
  function transliterateWord(word) {
    if (!word) return '';
    if (WORD_OVERRIDES[word]) return WORD_OVERRIDES[word];
    const tail = word.match(TRAILING_PUNCT_RE);
    if (tail && tail[0] !== word) return transliterateWord(word.slice(0, -tail[0].length)) + tail[0];
    const head = word.match(LEADING_PUNCT_RE);
    if (head && head[0] !== word) return head[0] + transliterateWord(word.slice(head[0].length));
    let working = word;
    for (const a of ALIAS_KEYS) if (working.indexOf(a) !== -1) working = working.split(a).join(ALIASES[a]);
    return assemble(tokenize(working));
  }
  function tokenize(input) {
    const tokens = []; let i = 0;
    while (i < input.length) {
      if (input[i] === SPLIT_MARKER) { tokens.push({type:'split'}); i++; continue; }
      let matched = null;
      for (const tok of ALL_TOKENS) if (input.startsWith(tok, i)) { matched = tok; break; }
      if (matched) { tokens.push({type: classify(matched), value: matched}); i += matched.length; }
      else { tokens.push({type:'literal', value: input[i]}); i++; }
    }
    return tokens;
  }
  function classify(t) {
    if (VOWEL_SET.has(t)) return 'vowel';
    if (CONSONANT_SET.has(t)) return 'consonant';
    if (SPECIAL_SET.has(t)) return 'special';
    if (PUNCT_SET.has(t)) return 'punct';
    return 'literal';
  }
  function assemble(tokens) {
    let out = ''; let state = 'NONE';
    for (const tok of tokens) {
      switch (tok.type) {
        case 'vowel':
          out += (state === 'CON_OPEN') ? VOWEL_MATRA[tok.value] : VOWEL_INDEPENDENT[tok.value];
          state = 'NONE'; break;
        case 'consonant':
          out += (state === 'CON_OPEN') ? (HALANT + CONSONANT[tok.value]) : CONSONANT[tok.value];
          state = 'CON_OPEN'; break;
        case 'special':
          if (tok.value === '.') { if (state === 'CON_OPEN') out += HALANT; }
          else out += SPECIAL[tok.value];
          state = 'NONE'; break;
        case 'punct': out += PUNCT[tok.value]; state = 'NONE'; break;
        case 'split': state = 'NONE'; break;
        case 'literal':
          const c = tok.value;
          if (/[0-9]/.test(c)) out += DIGITS[c];
          else if (!/[A-Za-z]/.test(c)) out += c;
          state = 'NONE'; break;
      }
    }
    return out;
  }

  // Dictionary of common Assamese words (romanization → Assamese)
  // used for live word suggestions.
  const DICT = [
    ['axom','অসম','Assam'],
    ['axomia','অসমীয়া','Assamese'],
    ['axomiya','অসমীয়া','Assamese'],
    ['nomoskar','নমস্কাৰ','hello / greetings'],
    ['dhonyobad','ধন্যবাদ','thank you'],
    ['moi','মই','I'],
    ['tumi','তুমি','you'],
    ['apuni','আপুনি','you (formal)'],
    ['toi','তই','you (informal)'],
    ['xi','সি','he/she'],
    ['bhal','ভাল','good'],
    ['bhaal','ভাল','good'],
    ['ghor','ঘৰ','home'],
    ['pani','পানী','water'],
    ['bhat','ভাত','rice / meal'],
    ['ma','মা','mother'],
    ['deuta','দেউতা','father'],
    ['kokaideu','ককাইদেউ','elder brother'],
    ['baideu','বাইদেউ','elder sister'],
    ['kene','কেনে','how'],
    ['kenekoi','কেনেকৈ','how (manner)'],
    ['ki','কি','what'],
    ['kot','কত','where'],
    ['kiyo','কিয়','why'],
    ['hol','হল','was/became'],
    ['hoi','হয়','yes'],
    ['nohoi','নহয়','no'],
    ['kolkata','কলকাতা','Kolkata'],
    ['guwahati','গুৱাহাটী','Guwahati'],
    ['dispur','দিছপুৰ','Dispur'],
    ['bihu','বিহু','Bihu'],
    ['gamosa','গামোচা','gamosa'],
    ['xadhu','সাধু','story / monk'],
    ['kitap','কিতাপ','book'],
    ['likh','লিখ','write'],
    ['porh','পঢ়','read'],
    ['kha','খা','eat'],
    ['ja','যা','go'],
    ['aha','আহা','come'],
    ['sa','চা','look'],
    ['bhala','ভাল','good'],
    ['bor','বৰ','very / big'],
    ['sundor','সুন্দৰ','beautiful'],
    ['bondhu','বন্ধু','friend'],
    ['bhogowan','ভগৱান','god'],
    ['manuh','মানুহ','human / person'],
    ['lora','লৰা','boy'],
    ['suwali','ছোৱালী','girl'],
    ['nam','নাম','name'],
    ['kam','কাম','work'],
    ['din','দিন','day'],
    ['rati','ৰাতি','night'],
    ['beli','বেলি','sun / time'],
    ['jon','জোন','moon'],
    ['fagun','ফাগুন','spring month'],
    ['bohag','বহাগ','Bohag (new year)'],
  ];
  const DICT_CLEAN = DICT;

  function suggestions(prefix, limit = 6, recents = []) {
    if (!prefix) return [];
    const p = prefix.toLowerCase();
    const hits = [];
    const seen = new Set();

    // 1. Recent words (from user history) — prefix match
    for (const r of recents) {
      if (!r) continue;
      if (r.rom && r.rom.toLowerCase().startsWith(p) && !seen.has(r.asm)) {
        hits.push({ ...r, match: 'recent' });
        seen.add(r.asm);
      }
    }
    // 2. Dictionary prefix matches
    for (const [rom, asm, gloss] of DICT_CLEAN) {
      if (rom.toLowerCase().startsWith(p) && !seen.has(asm)) {
        hits.push({ rom, asm, gloss, match: 'prefix' });
        seen.add(asm);
      }
    }
    // 3. Engine's own rendering of the prefix — always include if different
    const engineRender = transliterate(prefix);
    if (engineRender && engineRender !== prefix && !seen.has(engineRender)) {
      hits.unshift({ rom: prefix, asm: engineRender, gloss: '', match: 'engine' });
      seen.add(engineRender);
    }
    // 4. Fuzzy: substring match if we don't have enough
    if (hits.length < limit) {
      for (const [rom, asm, gloss] of DICT_CLEAN) {
        if (!seen.has(asm) && rom.toLowerCase().includes(p)) {
          hits.push({ rom, asm, gloss, match: 'fuzzy' });
          seen.add(asm);
          if (hits.length >= limit * 2) break;
        }
      }
    }
    return hits.slice(0, limit);
  }

  window.AsmEngine = {
    transliterate,
    suggestions,
    DICT: DICT_CLEAN,
    // Every single-character input the engine can meaningfully consume
    // (letters that START at least one token, plus specials, digits, punctuation).
    VALID_INPUT_CHARS: (() => {
      const set = new Set();
      for (const t of ALL_TOKENS) if (t.length) set.add(t[0]);
      for (const k of ALIAS_KEYS) if (k.length) set.add(k[0]);
      for (const d of Object.keys(DIGITS)) set.add(d);
      // whitespace + common punctuation handled elsewhere, but allow them through
      ' .,;:!?\'"()[]{}-'.split('').forEach(c => set.add(c));
      return set;
    })(),
  };
})();
