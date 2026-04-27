/* Kankhowa Assamese Keyboard — v2
   Premium writing tool with proper IME composition + AI assist. */
const { useState, useEffect, useRef, useMemo, useCallback } = React;

/* Touch device detection — avoid focusing the hidden input on mobile so the OS keyboard never opens. */
const IS_TOUCH = typeof window !== "undefined"
  && (window.matchMedia?.("(pointer: coarse)").matches
      || "ontouchstart" in window
      || (navigator.maxTouchPoints ?? 0) > 0);

/* Tweakable defaults.
   SECURITY: never commit a real OpenRouter key here. Users provide their own
   via Tweaks → AI (stored in localStorage only). Leaving it blank disables AI
   chips/ghost completion gracefully — the keyboard itself works without AI. */
const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "theme": "light",
  "assameseFont": "serif",
  "keyboardStyle": "flat",
  "layout": "balanced",
  "motion": "standard",
  "openRouterKey": "",
  "aiModel": "openrouter/elephant-alpha"
}/*EDITMODE-END*/;

/* Fallback chain — if the selected model rate-limits, errors, or times out,
   we try these in order. Gemma 4 31B (free) is high-priority as a strong,
   multilingual, 256K-context fallback. */
const FALLBACK_MODELS = [
  "openrouter/elephant-alpha",
  "google/gemma-4-31b-it:free",
  "meta-llama/llama-3.3-70b-instruct:free",
  "deepseek/deepseek-r1:free",
  "qwen/qwen-2.5-72b-instruct:free",
  "google/gemma-3-12b-it:free",
];

/* Request timeout per model attempt before falling over. */
const AI_TIMEOUT_MS = 18000;

/* Shared system-prompt preamble — applied to EVERY AI call so the model
   never drifts into Bengali, Hindi, or mixed script. Every word, phrase,
   suggestion, or continuation must be in authentic Assamese (অসমীয়া). */
const ASM_STRICT_SYSTEM = [
  "You are a native Assamese (অসমীয়া / Asamiya) writer from Assam, India. Your only job is to produce natural, correct, native Assamese — the language spoken in Guwahati, Jorhat, Dibrugarh, Sivasagar — not Bengali, not Hindi, not Bodo, not Sylheti.",

  "NON-NEGOTIABLE CHARACTER RULES:",
  "• Use ৰ (Assamese ra, U+09F0) — NEVER Bengali র (U+09B0).",
  "• Use ৱ (Assamese wa, U+09F1) for w/v sounds — NEVER Bengali ব when the sound is w/v.",
  "• Use ক্ষ, জ্ঞ, ৎ, ং, ঁ, ঃ as in Assamese orthography.",
  "• Use the Assamese numerals ০১২৩৪৫৬৭৮৯ when writing numbers (unless the user wrote Arabic).",

  "NATIVE VOCABULARY (use Assamese forms, not Bengali cognates):",
  "পানী (not পানি), ঘৰ (not ঘর), কৰা (not করা), মানুহ (not মানুষ), নহয় (not নয়), কিয় (not কেন), কেনেকৈ (not কিভাবে), ল'ৰা (not ছেলে), ছোৱালী (not মেয়ে), ভাল (not ভালো), কেৱল (not শুধু), এতিয়া (not এখন), কিতাপ (not বই), কিহ (not কি — for \"what\" emphatically), নাই (not নেই), আছিল (not ছিল), গ'ল (not গেল), খাব (not খাবে), আহিব (not আসবে), মই (not আমি for \"I\"), তই/তুমি/আপুনি for you per register, সি/তেওঁ for he/she.",

  "VERB ENDINGS: use Assamese conjugations — 'ো/ম/ওঁ' (1st), 'া/ে' (2nd), 'ে/য়' (3rd). Past: -িছিল, -াছিল. Future: -িব, -াব. NEVER use Bengali -ে, -েছে, -বে endings in pure Assamese output.",

  "PHONETICS when romanizing: Assamese 's/x' → স (the x-sound, as in xôrôxôti সৰস্বতী), NOT শ. 'r' → ৰ. 'w/v' → ৱ.",

  "ABSOLUTE OUTPUT DISCIPLINE:",
  "• Output Assamese script only, unless the task explicitly asks for English (translation-to-English, explain).",
  "• No preamble. No \"Here is…\", no \"Sure,\", no apologies, no notes, no emoji.",
  "• No markdown, no quotes wrapping the answer, no code fences.",
  "• If you are about to write a Bengali spelling or verb form, STOP and rewrite in Assamese.",
  "• Never mix scripts within one Assamese output.",
].join("\n");

const THEMES    = ["light", "dark"];
const ASM_FONTS = ["serif", "sans", "siliguri"];
const KB_STYLES = ["flat", "glass", "paper"];
const LAYOUTS   = ["canvas-forward", "balanced", "kbd-forward"];
const MOTIONS   = ["none", "standard", "playful"];

const ASM_FONT_MAP = {
  serif:    "'Noto Serif Bengali', 'Hind Siliguri', serif",
  sans:     "'Noto Sans Bengali', 'Hind Siliguri', sans-serif",
  siliguri: "'Hind Siliguri', 'Noto Sans Bengali', sans-serif",
};

const KB = [
  ["q","w","e","r","t","y","u","i","o","p"],
  ["a","s","d","f","g","h","j","k","l"],
  ["z","x","c","v","b","n","m"],
];
const KB_SHIFT = [
  ["Q","W","E","R","T","Y","U","I","O","P"],
  ["A","S","D","F","G","H","J","K","L"],
  ["Z","X","C","V","B","N","M"],
];

/* Yuktakshor — common Assamese conjuncts (combined-letter combinations).
   Tapping a tile inserts the ready-made conjunct as committed Assamese,
   skipping the phonetic engine. Organised by frequency of use. */
const CONJUNCTS = [
  // Everyday / very common
  { asm: "ক্ষ", rom: "kkha/kSha",  gloss: "kṣa — as in ক্ষমা (forgive)" },
  { asm: "জ্ঞ", rom: "gya/jna",    gloss: "gya — as in জ্ঞান (knowledge)" },
  { asm: "ৎ",  rom: "//",          gloss: "khanda-ta — as in হঠাৎ" },
  { asm: "ং",  rom: "M",           gloss: "anusvara — as in বাংলা" },
  { asm: "ঁ",  rom: "~",           gloss: "chandrabindu" },
  { asm: "ঃ",  rom: "H",           gloss: "visarga — as in দুঃখ" },
  // Consonant clusters
  { asm: "ক্ত",  rom: "kt",   gloss: "as in ভক্ত (devotee)" },
  { asm: "ক্ক",  rom: "kk",   gloss: "as in মক্কা" },
  { asm: "ক্ৰ",  rom: "kr",   gloss: "as in ক্ৰম" },
  { asm: "ক্ল",  rom: "kl",   gloss: "as in ক্লান্ত" },
  { asm: "গ্ৰ",  rom: "gr",   gloss: "as in গ্ৰাম" },
  { asm: "ঙ্ক",  rom: "Ngk",  gloss: "as in অঙ্ক" },
  { asm: "ঙ্গ",  rom: "Ngg",  gloss: "as in গঙ্গা" },
  { asm: "চ্চ",  rom: "cc",   gloss: "as in উচ্চ" },
  { asm: "চ্ছ",  rom: "cch",  gloss: "as in ইচ্ছা" },
  { asm: "জ্জ",  rom: "jj",   gloss: "as in সজ্জা" },
  { asm: "ঞ্চ",  rom: "NGc",  gloss: "as in পঞ্চ" },
  { asm: "ঞ্জ",  rom: "NGj",  gloss: "as in পঞ্জী" },
  { asm: "ট্ট",  rom: "TT",   gloss: "as in কট্টৰ" },
  { asm: "ণ্ঠ",  rom: "NTh",  gloss: "as in কণ্ঠ" },
  { asm: "ণ্ড",  rom: "ND",   gloss: "as in দণ্ড" },
  { asm: "ত্ত",  rom: "tt",   gloss: "as in উত্তৰ" },
  { asm: "ত্ৰ",  rom: "tr",   gloss: "as in মন্ত্ৰ" },
  { asm: "ত্ম",  rom: "tm",   gloss: "as in আত্মা" },
  { asm: "ত্য",  rom: "ty",   gloss: "as in সত্য" },
  { asm: "দ্দ",  rom: "dd",   gloss: "as in উদ্দেশ্য" },
  { asm: "দ্ধ",  rom: "ddh",  gloss: "as in বুদ্ধ" },
  { asm: "দ্ব",  rom: "db/dw",gloss: "as in বিদ্বান" },
  { asm: "দ্ম",  rom: "dm",   gloss: "as in পদ্ম" },
  { asm: "ধ্ব",  rom: "dhb",  gloss: "as in ধ্বনি" },
  { asm: "ন্ত",  rom: "nt",   gloss: "as in শান্ত" },
  { asm: "ন্থ",  rom: "nth",  gloss: "as in গ্ৰন্থ" },
  { asm: "ন্দ",  rom: "nd",   gloss: "as in আনন্দ" },
  { asm: "ন্ধ",  rom: "ndh",  gloss: "as in বন্ধ" },
  { asm: "ন্ন",  rom: "nn",   gloss: "as in অন্ন" },
  { asm: "প্ত",  rom: "pt",   gloss: "as in গুপ্ত" },
  { asm: "প্প",  rom: "pp",   gloss: "as in চপ্পল" },
  { asm: "প্ৰ",  rom: "pr",   gloss: "as in প্ৰেম" },
  { asm: "প্ল",  rom: "pl",   gloss: "as in প্লাষ্টিক" },
  { asm: "ব্ৰ",  rom: "br",   gloss: "as in ব্ৰহ্ম" },
  { asm: "ব্ধ",  rom: "bdh",  gloss: "as in লব্ধ" },
  { asm: "ভ্ৰ",  rom: "bhr",  gloss: "as in ভ্ৰম" },
  { asm: "ম্ন",  rom: "mn",   gloss: "as in জঘন্য" },
  { asm: "ম্প",  rom: "mp",   gloss: "as in সম্পূৰ্ণ" },
  { asm: "ম্ব",  rom: "mb",   gloss: "as in চুম্বন" },
  { asm: "ম্ভ",  rom: "mbh",  gloss: "as in সম্ভব" },
  { asm: "ম্ম",  rom: "mm",   gloss: "as in সম্মান" },
  { asm: "য্য",  rom: "yy",   gloss: "as in সহায্য" },
  { asm: "ল্প",  rom: "lp",   gloss: "as in অল্প" },
  { asm: "ল্ল",  rom: "ll",   gloss: "as in উল্লাস" },
  { asm: "শ্চ",  rom: "shc",  gloss: "as in পশ্চিম" },
  { asm: "শ্ৰ",  rom: "shr",  gloss: "as in শ্ৰী" },
  { asm: "ষ্ট",  rom: "ShT",  gloss: "as in কষ্ট" },
  { asm: "ষ্ঠ",  rom: "ShTh", gloss: "as in ষষ্ঠ" },
  { asm: "ষ্ণ",  rom: "ShN",  gloss: "as in কৃষ্ণ" },
  { asm: "ষ্ম",  rom: "Shm",  gloss: "as in গ্ৰীষ্ম" },
  { asm: "স্ক",  rom: "sk",   gloss: "as in স্কুল" },
  { asm: "স্ত",  rom: "st",   gloss: "as in অস্তিত্ব" },
  { asm: "স্ন",  rom: "sn",   gloss: "as in প্ৰস্নুত" },
  { asm: "স্প",  rom: "sp",   gloss: "as in স্পষ্ট" },
  { asm: "স্ব",  rom: "sw",   gloss: "as in স্বৰ" },
  { asm: "স্ম",  rom: "sm",   gloss: "as in স্মৃতি" },
  { asm: "হ্ম",  rom: "hm",   gloss: "as in ব্ৰহ্ম" },
  { asm: "হ্ন",  rom: "hn",   gloss: "as in চিহ্ন" },
  { asm: "হ্ব",  rom: "hb",   gloss: "as in আহ্বান" },
  { asm: "হ্য",  rom: "hy",   gloss: "as in সহ্য" },
];

/* Independent vowels, dependent matras, and diacritical marks.
   Exposed through the "মা" matra panel so the user can visually pick
   signs they don't know how to type phonetically — ঋ, ৃ, halant, etc. */
const VOWELS = [
  { asm: "অ", rom: "a/o",  label: "o" },
  { asm: "আ", rom: "aa/A", label: "aa" },
  { asm: "ই", rom: "i",    label: "i" },
  { asm: "ঈ", rom: "ii/I", label: "ii" },
  { asm: "উ", rom: "u",    label: "u" },
  { asm: "ঊ", rom: "uu/U", label: "uu" },
  { asm: "ঋ", rom: "ri",   label: "ri" },
  { asm: "এ", rom: "e",    label: "e" },
  { asm: "ঐ", rom: "oi",   label: "oi" },
  { asm: "ও", rom: "O",    label: "o" },
  { asm: "ঔ", rom: "ou",   label: "ou" },
];
const MATRAS = [
  { asm: "া", preview: "কা", rom: "aa", label: "aa" },
  { asm: "ি", preview: "কি", rom: "i",  label: "i"  },
  { asm: "ী", preview: "কী", rom: "ii", label: "ii" },
  { asm: "ু", preview: "কু", rom: "u",  label: "u"  },
  { asm: "ূ", preview: "কূ", rom: "uu", label: "uu" },
  { asm: "ৃ", preview: "কৃ", rom: "ri", label: "ri" },
  { asm: "ে", preview: "কে", rom: "e",  label: "e"  },
  { asm: "ৈ", preview: "কৈ", rom: "oi", label: "oi" },
  { asm: "ো", preview: "কো", rom: "o",  label: "o"  },
  { asm: "ৌ", preview: "কৌ", rom: "ou", label: "ou" },
];
const SPECIALS = [
  { asm: "্",  preview: "ক্",  rom: ".",  label: "halant"   },
  { asm: "ঁ",  preview: "কঁ",  rom: "~",  label: "chandra"  },
  { asm: "ং",  preview: "কং",  rom: "M",  label: "anusvara" },
  { asm: "ঃ",  preview: "কঃ",  rom: "H",  label: "visarga"  },
  { asm: "ৎ",  preview: "ৎ",   rom: "//", label: "khanda-ta"},
];
/* MATRA_STRIP — the always-visible quick-access row above the QWERTY layout.
   Order: matras (most-used first) → diacritics → khanda-ta → Assamese-specific
   consonants that the phonetic engine can't reach with a single key.
   Each tile inserts the bare Unicode codepoint at the caret. The composing
   buffer is flushed first, so typing "k" then tapping া produces কা. */
const MATRA_STRIP = [
  { asm: "া", rom: "aa",  preview: "কা" },
  { asm: "ি", rom: "i",   preview: "কি" },
  { asm: "ী", rom: "ii",  preview: "কী" },
  { asm: "ু", rom: "u",   preview: "কু" },
  { asm: "ূ", rom: "uu",  preview: "কূ" },
  { asm: "ৃ", rom: "ri",  preview: "কৃ" },
  { asm: "ে", rom: "e",   preview: "কে" },
  { asm: "ৈ", rom: "oi",  preview: "কৈ" },
  { asm: "ো", rom: "o",   preview: "কো" },
  { asm: "ৌ", rom: "ou",  preview: "কৌ" },
  { sep: true },
  { asm: "্",  rom: ".",   preview: "ক্",  special: true, label: "halant" },
  { asm: "ঁ",  rom: "~",   preview: "কঁ",  special: true, label: "chandra" },
  { asm: "ং",  rom: "M",   preview: "কং",  special: true, label: "anusvar" },
  { asm: "ঃ",  rom: "H",   preview: "কঃ",  special: true, label: "visarga" },
  { asm: "ৎ",  rom: "//",  preview: "ৎ",   special: true, label: "khanda" },
  { sep: true },
  { asm: "য়",  rom: "Y",   preview: "য়",  label: "ya"  },
  { asm: "ড়",  rom: "RR",  preview: "ড়",  label: "ra"  },
  { asm: "ঢ়",  rom: "DH",  preview: "ঢ়",  label: "rha" },
  { asm: "ক্ষ", rom: "kSh", preview: "ক্ষ", label: "kSha" },
  { asm: "জ্ঞ", rom: "jNG", preview: "জ্ঞ", label: "gya" },
  { sep: true },
  { asm: "ৰ্",  rom: "r.",  preview: "ৰ্ক", label: "reph" },
  { asm: "্য",  rom: ".y",  preview: "ক্য",label: "ya-phala" },
  { asm: "্ৰ",  rom: ".r",  preview: "ক্ৰ",label: "ra-phala" },
  { asm: "্ব",  rom: ".w",  preview: "ক্ব",label: "ba-phala" },
];

const DIGITS = [
  { asm: "০", rom: "0", label: "0" },
  { asm: "১", rom: "1", label: "1" },
  { asm: "২", rom: "2", label: "2" },
  { asm: "৩", rom: "3", label: "3" },
  { asm: "৪", rom: "4", label: "4" },
  { asm: "৫", rom: "5", label: "5" },
  { asm: "৬", rom: "6", label: "6" },
  { asm: "৭", rom: "7", label: "7" },
  { asm: "৮", rom: "8", label: "8" },
  { asm: "৯", rom: "9", label: "9" },
];

function glyphFor(ch) {
  if (!window.AsmEngine) return "";
  const out = window.AsmEngine.transliterate(ch);
  return out === ch ? "" : out;
}

/* ── Composition model ─────────────────────────────────
   We store `committed` (already-Assamese text) and `composing` (the
   roman tail currently being typed). The editor shows committed +
   live-transliteration-of-composing inline, underlined. */

function App() {
  const [committed, setCommitted] = useState("");
  const [composing, setComposing] = useState(""); // roman buffer at caret
  const [caret, setCaret]         = useState(0);  // insertion point in committed
  const [theme, setTheme]       = useState(TWEAK_DEFAULTS.theme);
  const [asmFont, setAsmFont]   = useState(TWEAK_DEFAULTS.assameseFont);
  const [kbStyle, setKbStyle]   = useState(TWEAK_DEFAULTS.keyboardStyle);
  const [layout, setLayout]     = useState(TWEAK_DEFAULTS.layout);
  const [motion, setMotion]     = useState(TWEAK_DEFAULTS.motion);
  const [orKey, setOrKey]       = useState(TWEAK_DEFAULTS.openRouterKey);
  const [aiModel, setAiModel]   = useState(TWEAK_DEFAULTS.aiModel);
  const [shift, setShift]       = useState(false);
  const [conjunctMode, setConjunctMode] = useState(false); // yuktakshor panel
  const [matraMode, setMatraMode]       = useState(false); // vowels / matras / marks panel
  const [helpOpen, setHelpOpen] = useState(false);
  const [tweaksOpen, setTweaksOpen] = useState(false);
  const [tweaksEnabled, setTweaksEnabled] = useState(false);
  const [aiPanel, setAiPanel]   = useState(null); // { action, prompt, result, loading, selection }
  const [toast, setToast]       = useState(null);
  const [flashKey, setFlashKey] = useState(null);
  const [copyState, setCopyState] = useState("idle");
  const [recents, setRecents]   = useState([]);
  const [ghostCompletion, setGhostCompletion] = useState(""); // AI passive completion
  const [isEditing, setIsEditing] = useState(IS_TOUCH);
  const [allSelected, setAllSelected] = useState(false);
  const [aiEnabled, setAiEnabled] = useState(true); // master switch for AI features
  const rootRef = useRef(null);
  const hiddenInputRef = useRef(null);

  /* Hydrate persisted state. The OpenRouter key is stored in a SEPARATE
     localStorage key so it never accidentally rides along with content
     exports/imports of `kankhowa.v2`. */
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("kankhowa.v2") || "{}");
      if (saved.committed) { setCommitted(saved.committed); setCaret(saved.committed.length); }
      if (Array.isArray(saved.recents)) setRecents(saved.recents);
      if (typeof saved.aiEnabled === "boolean") setAiEnabled(saved.aiEnabled);
      const k = localStorage.getItem("kankhowa.openRouterKey");
      if (k) setOrKey(k);
      const m = localStorage.getItem("kankhowa.aiModel");
      if (m) setAiModel(m);
    } catch {}
  }, []);
  useEffect(() => {
    localStorage.setItem("kankhowa.v2", JSON.stringify({ committed, recents, aiEnabled }));
  }, [committed, recents, aiEnabled]);
  useEffect(() => {
    if (orKey) localStorage.setItem("kankhowa.openRouterKey", orKey);
    else localStorage.removeItem("kankhowa.openRouterKey");
  }, [orKey]);
  useEffect(() => {
    if (aiModel) localStorage.setItem("kankhowa.aiModel", aiModel);
  }, [aiModel]);

  /* Theme / font application */
  useEffect(() => { document.documentElement.setAttribute("data-theme", theme); }, [theme]);
  useEffect(() => {
    document.documentElement.style.setProperty("--asm", ASM_FONT_MAP[asmFont] || ASM_FONT_MAP.serif);
  }, [asmFont]);

  /* Tweaks bridge */
  useEffect(() => {
    const onMsg = (e) => {
      const d = e.data;
      if (!d) return;
      if (d.type === "__activate_edit_mode") setTweaksEnabled(true);
      if (d.type === "__deactivate_edit_mode") { setTweaksEnabled(false); setTweaksOpen(false); }
    };
    window.addEventListener("message", onMsg);
    try { window.parent.postMessage({ type: "__edit_mode_available" }, "*"); } catch {}
    return () => window.removeEventListener("message", onMsg);
  }, []);
  const persistTweak = useCallback((patch) => {
    try { window.parent.postMessage({ type: "__edit_mode_set_keys", edits: patch }, "*"); } catch {}
  }, []);

  /* Focus hidden input to capture physical keyboard.
     On touch devices, skip focus entirely so the mobile OS keyboard never opens —
     the on-screen virtual keys drive input directly through state. We also
     blur any active element on touch to defensively close any OS keyboard
     that the browser may have already raised. */
  const focusEditor = () => {
    if (IS_TOUCH) {
      setIsEditing(true);
      try {
        const ae = document.activeElement;
        if (ae && ae !== document.body && typeof ae.blur === "function") ae.blur();
      } catch {}
      return;
    }
    hiddenInputRef.current?.focus({ preventScroll: true });
    setIsEditing(true);
  };
  useEffect(() => {
    if (IS_TOUCH) {
      setIsEditing(true);
      try { document.activeElement?.blur?.(); } catch {}
      return;
    }
    const t = setTimeout(focusEditor, 100);
    return () => clearTimeout(t);
  }, []);

  /* Mobile viewport: when the OS rotates / a native keyboard tries to open,
     keep the app sized to the actual visible viewport so our footer keyboard
     is never hidden underneath. Uses visualViewport on iOS/Android. */
  useEffect(() => {
    if (!IS_TOUCH || !window.visualViewport) return;
    const vv = window.visualViewport;
    const sync = () => {
      document.documentElement.style.setProperty("--vvh", `${vv.height}px`);
    };
    sync();
    vv.addEventListener("resize", sync);
    vv.addEventListener("scroll", sync);
    return () => {
      vv.removeEventListener("resize", sync);
      vv.removeEventListener("scroll", sync);
    };
  }, []);

  /* Live rendering of composing buffer */
  const composingAsm = useMemo(
    () => (composing && window.AsmEngine ? window.AsmEngine.transliterate(composing) : ""),
    [composing]
  );

  /* Suggestions for the composing word */
  const suggestions = useMemo(() => {
    if (!window.AsmEngine || !composing) return [];
    return window.AsmEngine.suggestions(composing, 6, recents);
  }, [composing, recents]);

  /* Flush the roman composing buffer into committed at the caret.
     Returns [newCommitted, newCaret] for callers that need to chain updates. */
  const flushComposingAt = (commText, composeText, caretPos) => {
    if (!composeText) return [commText, caretPos];
    const asm = window.AsmEngine ? window.AsmEngine.transliterate(composeText) : composeText;
    const newCommitted = commText.slice(0, caretPos) + asm + commText.slice(caretPos);
    return [newCommitted, caretPos + asm.length];
  };

  /* Insert an already-Assamese string at the current caret, flushing any
     in-progress composition first. Used by matras, conjuncts, paste, AI. */
  const insertAsmAtCaret = useCallback((asm) => {
    let c = committed, p = caret;
    if (allSelected) { c = ""; p = 0; setAllSelected(false); }
    [c, p] = flushComposingAt(c, composing, p);
    const final = c.slice(0, p) + asm + c.slice(p);
    setCommitted(final);
    setCaret(p + asm.length);
    setComposing("");
  }, [committed, composing, caret, allSelected]);

  /* Character input handler (shared between physical + on-screen) */
  const insertChar = useCallback((ch) => {
    // Arrow/home/end: flush composing, then move caret.
    if (ch === "__LEFT__" || ch === "__RIGHT__" || ch === "__HOME__" || ch === "__END__") {
      let c = committed, p = caret;
      if (allSelected) { setAllSelected(false); }
      [c, p] = flushComposingAt(c, composing, p);
      if (c !== committed) setCommitted(c);
      if (composing) setComposing("");
      let target = p;
      if (ch === "__LEFT__")  target = Math.max(0, p - 1);
      if (ch === "__RIGHT__") target = Math.min(c.length, p + 1);
      if (ch === "__HOME__")  target = 0;
      if (ch === "__END__")   target = c.length;
      setCaret(target);
      return;
    }

    // Clearing on allSelected + type
    if (allSelected) {
      if (ch === "__BACKSPACE__") {
        setCommitted(""); setComposing(""); setCaret(0); setAllSelected(false);
        return;
      }
      if (ch === "__SHIFT__") { setAllSelected(false); setShift((s) => !s); return; }
      // Replace all with the new char
      setCommitted(""); setComposing(""); setCaret(0); setAllSelected(false);
      // fall through with empty state: committed/composing/caret captured via closure are stale
      // but we handle the char below via the "empty" path by re-reading
      // — safest: manually process as if from empty
      if (ch === "__BACKSPACE__") return;
      if (ch === "__SHIFT__") return;
      const delims = /[\s.,;:!?|\n]/;
      if (delims.test(ch)) {
        const d = (window.AsmEngine && /[.,;:!?|]/.test(ch)) ? window.AsmEngine.transliterate(ch) : ch;
        setCommitted(d);
        setCaret(d.length);
        return;
      }
      setComposing(ch);
      return;
    }

    if (ch === "__BACKSPACE__") {
      if (composing) {
        setComposing((s) => s.slice(0, -1));
      } else if (caret > 0) {
        setCommitted(committed.slice(0, caret - 1) + committed.slice(caret));
        setCaret(caret - 1);
      }
      return;
    }
    if (ch === "__SHIFT__") { setShift((s) => !s); return; }

    // Commit on whitespace / sentence punct — flush composing + delim at caret
    const commitDelims = /[\s.,;:!?|\n]/;
    if (commitDelims.test(ch)) {
      const translitDelim = (window.AsmEngine && /[.,;:!?|]/.test(ch))
        ? window.AsmEngine.transliterate(ch)
        : ch;
      let [c, p] = flushComposingAt(committed, composing, caret);
      const newCommitted = c.slice(0, p) + translitDelim + c.slice(p);
      setCommitted(newCommitted);
      setCaret(p + translitDelim.length);
      if (composing) {
        const asm = window.AsmEngine ? window.AsmEngine.transliterate(composing) : composing;
        if (asm) {
          setRecents((prev) => {
            const key = composing.toLowerCase();
            const next = [{ rom: key, asm, gloss: "" }, ...prev.filter(r => r.rom !== key)];
            return next.slice(0, 60);
          });
        }
      }
      setComposing("");
      return;
    }

    // Else append to composing buffer
    setComposing((s) => s + ch);

    // Flash key feedback
    const flashId = ch.trim() === "" ? "__SPACE__" : ch;
    setFlashKey(flashId);
    setTimeout(() => setFlashKey(null), 120);
  }, [committed, composing, caret, allSelected]);

  /* Physical keyboard */
  const onHiddenKeyDown = (e) => {
    const isMod = e.metaKey || e.ctrlKey;
    const k = (e.key || "").toLowerCase();

    // Clipboard / selection shortcuts
    if (isMod && k === "a") {
      e.preventDefault();
      const text = fullText;
      if (text) setAllSelected(true);
      return;
    }
    if (isMod && (k === "c" || k === "x")) {
      if (!allSelected) return; // let default happen (nothing to copy from our fake editor)
      e.preventDefault();
      const text = fullText;
      copyToClipboard(text).then((ok) => {
        setToast(ok ? (k === "x" ? "Cut" : "Copied") : "Copy failed");
        setTimeout(() => setToast(null), 1200);
      });
      if (k === "x") {
        setCommitted(""); setComposing(""); setCaret(0); setAllSelected(false);
      }
      return;
    }
    if (isMod && k === "v") {
      e.preventDefault();
      pasteFromClipboard();
      return;
    }

    if (e.altKey) return;

    if (k === "shift") return;
    if (k === "escape") { setAllSelected(false); return; }

    if (k === "arrowleft")  { e.preventDefault(); insertChar("__LEFT__");  return; }
    if (k === "arrowright") { e.preventDefault(); insertChar("__RIGHT__"); return; }
    if (k === "home")       { e.preventDefault(); insertChar("__HOME__");  return; }
    if (k === "end")        { e.preventDefault(); insertChar("__END__");   return; }
    // Up/Down: let default happen (editor scroll) — flush composing first
    if (k === "arrowup" || k === "arrowdown") {
      if (composing) {
        const [c, p] = flushComposingAt(committed, composing, caret);
        setCommitted(c); setCaret(p); setComposing("");
      }
      return;
    }

    if (k === "backspace") {
      e.preventDefault();
      if (allSelected) {
        setCommitted(""); setComposing(""); setCaret(0); setAllSelected(false);
        return;
      }
      insertChar("__BACKSPACE__");
      return;
    }
    if (k === "delete") {
      e.preventDefault();
      if (allSelected) {
        setCommitted(""); setComposing(""); setCaret(0); setAllSelected(false);
        return;
      }
      // Forward delete at caret
      if (composing) { setComposing(""); return; }
      if (caret < committed.length) {
        setCommitted(committed.slice(0, caret) + committed.slice(caret + 1));
      }
      return;
    }
    if (k === "enter") {
      e.preventDefault();
      if (allSelected) { setCommitted(""); setComposing(""); setCaret(0); setAllSelected(false); }
      insertChar("\n"); return;
    }
    if (k === "tab" && ghostCompletion) {
      e.preventDefault();
      acceptGhost();
      return;
    }
    if (e.key && e.key.length === 1 && !isMod) {
      // Only accept keys the Assamese engine can meaningfully consume.
      // Unmapped keys (q, Q, §, etc.) are silently ignored — this is an
      // Assamese keyboard, not a passthrough for any keystroke.
      const valid = window.AsmEngine?.VALID_INPUT_CHARS;
      if (valid && !valid.has(e.key)) return;
      e.preventDefault();
      if (allSelected) { setCommitted(""); setComposing(""); setAllSelected(false); }
      insertChar(e.key);
    }
  };

  /* Apply a suggestion — replaces the current composing roman tail with
     the picked Assamese word at the caret. */
  const applySuggestion = (sug) => {
    let c = committed, p = caret;
    if (allSelected) { c = ""; p = 0; setAllSelected(false); }
    // Drop composing (do NOT flush — replace it with the suggestion)
    const final = c.slice(0, p) + sug.asm + c.slice(p);
    setCommitted(final);
    setCaret(p + sug.asm.length);
    setComposing("");
    setRecents((prev) => {
      const key = sug.rom.toLowerCase();
      const next = [{ rom: key, asm: sug.asm, gloss: sug.gloss || "" }, ...prev.filter(r => r.rom !== key)];
      return next.slice(0, 60);
    });
    focusEditor();
  };

  /* Backspace long-press */
  const backspaceHoldRef = useRef(null);
  const onBackspacePress = () => {
    insertChar("__BACKSPACE__");
    backspaceHoldRef.current = setTimeout(function rep() {
      insertChar("__BACKSPACE__");
      backspaceHoldRef.current = setTimeout(rep, 45);
    }, 320);
  };
  const onBackspaceRelease = () => {
    if (backspaceHoldRef.current) clearTimeout(backspaceHoldRef.current);
    backspaceHoldRef.current = null;
  };

  /* Copy / clear — full text reflects composing inserted AT the caret, not appended. */
  const fullText = committed.slice(0, caret) + composingAsm + committed.slice(caret);

  /* Bulletproof copy: writes BOTH plain text and rich HTML so the Assamese
     lands intact in any target — notes apps, Docs, Word, Slack, email, etc.
     Uses ClipboardItem where available; falls back to execCommand. */
  const copyToClipboard = useCallback(async (text) => {
    if (!text) return false;
    const html = `<span style="font-family:'Noto Serif Bengali','Hind Siliguri',serif;white-space:pre-wrap">${
      text.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/\n/g,"<br/>")
    }</span>`;
    // Preferred: async ClipboardItem w/ both formats
    try {
      if (navigator.clipboard && window.ClipboardItem) {
        const item = new ClipboardItem({
          "text/plain": new Blob([text], { type: "text/plain" }),
          "text/html":  new Blob([html], { type: "text/html"  }),
        });
        await navigator.clipboard.write([item]);
        return true;
      }
    } catch {}
    // Fallback 1: plain writeText
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {}
    // Fallback 2: execCommand with a hidden textarea
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none;";
      document.body.appendChild(ta);
      ta.select(); ta.setSelectionRange(0, ta.value.length);
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch { return false; }
  }, []);

  const copyAll = async () => {
    const ok = await copyToClipboard(fullText);
    if (ok) {
      setCopyState("ok");
      setToast("Copied");
      setTimeout(() => { setCopyState("idle"); setToast(null); }, 1400);
    } else {
      setToast("Copy failed — select & ⌘C");
      setTimeout(() => setToast(null), 1800);
    }
  };
  const clearAll = () => {
    if (!committed && !composing) return;
    setCommitted(""); setComposing(""); setCaret(0); setAllSelected(false);
    setToast("Cleared");
    setTimeout(() => setToast(null), 1200);
    focusEditor();
  };

  /* Paste at caret — accepts both Assamese text and romanised input. */
  const pasteFromClipboard = useCallback(async () => {
    let txt = "";
    try { txt = await navigator.clipboard.readText(); }
    catch {
      setToast("Paste blocked — allow clipboard access");
      setTimeout(() => setToast(null), 1800);
      return;
    }
    if (!txt) return;
    const looksAsm = /[\u0980-\u09FF]/.test(txt);
    const final = looksAsm ? txt : (window.AsmEngine ? window.AsmEngine.transliterate(txt) : txt);
    insertAsmAtCaret(final);
    setToast("Pasted");
    setTimeout(() => setToast(null), 1100);
  }, [insertAsmAtCaret]);

  /* Insert a ready-made conjunct at caret, flushing any in-progress composition. */
  const insertConjunct = useCallback((asm, romHint) => {
    insertAsmAtCaret(asm);
    if (romHint) {
      setRecents((prev) => {
        const next = [{ rom: romHint, asm, gloss: "" }, ...prev.filter(r => r.asm !== asm)];
        return next.slice(0, 60);
      });
    }
    focusEditor();
  }, [insertAsmAtCaret]);

  /* ── AI (OpenRouter streaming with fallback + per-model timeout) ──────────
     Two transport modes:
       1. User has supplied their own key in Tweaks → POST direct to OpenRouter.
       2. No user key → POST to /api/ai (Vercel Edge Function) which forwards
          using the server-side env var. Browser never sees the production key. */
  const streamAIOnce = async (model, systemPrompt, userPrompt, onToken, key, signal) => {
    const useProxy = !key;
    const url = useProxy ? "/api/ai" : "https://openrouter.ai/api/v1/chat/completions";
    const headers = { "Content-Type": "application/json" };
    if (!useProxy) {
      headers["Authorization"] = `Bearer ${key}`;
      headers["HTTP-Referer"] = location.href;
      headers["X-Title"] = "Kankhowa";
    }
    const res = await fetch(url, {
      method: "POST",
      signal,
      headers,
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user",   content: userPrompt },
        ],
        max_tokens: 500,
        temperature: 0.4,
        stream: true,
      }),
    });
    if (!res.ok) {
      const t = await res.text();
      const err = new Error(`${res.status}: ${t.slice(0,160)}`);
      err.status = res.status;
      throw err;
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let full = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith("data:")) continue;
        const payload = trimmed.slice(5).trim();
        if (payload === "[DONE]") continue;
        try {
          const j = JSON.parse(payload);
          // OpenRouter sometimes puts errors inside 200 responses
          if (j.error) {
            const err = new Error(j.error.message || "upstream error");
            err.status = j.error.code || 429;
            throw err;
          }
          const delta = j.choices?.[0]?.delta?.content || "";
          if (delta) { full += delta; onToken(full); }
        } catch (e) {
          if (e.status) throw e;
          // ignore malformed chunks
        }
      }
    }
    return full.trim();
  };

  const streamAI = async (systemPrompt, userPrompt, onToken, onModelSwitch) => {
    // Empty key → server proxy handles auth (see streamAIOnce).
    const key = orKey || "";
    // Build candidate chain: selected model first, then fallbacks (dedup)
    const chain = [aiModel, ...FALLBACK_MODELS.filter(m => m !== aiModel)];
    let lastErr = null;
    for (const model of chain) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort("timeout"), AI_TIMEOUT_MS);
      try {
        onModelSwitch?.(model);
        const result = await streamAIOnce(model, systemPrompt, userPrompt, onToken, key, controller.signal);
        clearTimeout(timeoutId);
        return { result, model };
      } catch (e) {
        clearTimeout(timeoutId);
        lastErr = e;
        const aborted = e.name === "AbortError" || /abort/i.test(e.message || "");
        const retryable = aborted
          || e.status === 404 || e.status === 408 || e.status === 429 || e.status === 500
          || e.status === 502 || e.status === 503 || e.status === 504
          || /rate|provider|unavailable|no endpoints|timeout/i.test(e.message || "");
        if (!retryable) throw e;
        // reset streamed text before trying next model
        onToken("");
      }
    }
    throw lastErr || new Error("All free models exhausted");
  };

  const runAI = async (action) => {
    const currentText = fullText;
    let systemPrompt = "";
    let userPrompt = "";
    const ACTIONS = {
      complete: {
        label: "Continue writing",
        sys: ASM_STRICT_SYSTEM + " TASK: Continue the user's text with 1-2 natural sentences in Assamese (অসমীয়া) only. Output ONLY the continuation in Assamese script — no explanations, no English, no quotes, no Bengali words or spellings.",
        user: () => currentText || "নমস্কাৰ",
      },
      translate: {
        label: "Translate",
        sys: ASM_STRICT_SYSTEM + " TASK: Translate between English and Assamese (অসমীয়া). Auto-detect the input language. If the input is Assamese, translate to natural English. If the input is English (or any other language), translate to Assamese (অসমীয়া) only — NEVER to Bengali, Hindi, or any other Indic language. Output ONLY the translation, no explanations, no quotes.",
        user: () => currentText,
      },
      polish: {
        label: "Polish",
        sys: ASM_STRICT_SYSTEM + " TASK: Proofread and correct the user's Assamese (অসমীয়া) text for grammar, spelling, conjunct formation, and natural Assamese phrasing. Preserve meaning and voice. If any Bengali-ism or Hindi-ism slipped in, replace it with the correct Assamese form. Output ONLY the corrected Assamese text, no explanations, no quotes.",
        user: () => currentText,
      },
      fix: {
        label: "Fix typing",
        sys: ASM_STRICT_SYSTEM + " TASK: The input is Assamese text that may have phonetic-typing errors, wrong conjuncts, or misused characters (e.g. Bengali র instead of Assamese ৰ, or ব instead of ৱ). Fix them so the output is clean, correctly-spelled Assamese (অসমীয়া) only. Output ONLY the corrected Assamese text, no explanations.",
        user: () => currentText,
      },
      explain: {
        label: "Explain",
        sys: ASM_STRICT_SYSTEM + " TASK: Explain the given Assamese (অসমীয়া) word or phrase to an English speaker. Provide: 1) literal English translation, 2) romanized Assamese pronunciation (using standard Assamese phonology — 'x' for স, 'ৰ' as r, etc., NOT Bengali pronunciation), 3) brief Assamese cultural/linguistic context if relevant. Keep under 4 short lines. Use English for explanations; Assamese only for example words.",
        user: () => currentText,
      },
    };
    const spec = ACTIONS[action];
    if (!spec) return;
    if (!currentText.trim()) {
      setToast("Write something first");
      setTimeout(() => setToast(null), 1600);
      return;
    }
    setAiPanel({ action, label: spec.label, loading: true, result: "", original: currentText, model: aiModel });
    try {
      const { result, model: usedModel } = await streamAI(
        spec.sys,
        spec.user(),
        (partial) => setAiPanel((p) => p && p.action === action ? { ...p, loading: false, result: partial, streaming: true } : p),
        (switchedTo) => setAiPanel((p) => p && p.action === action ? { ...p, model: switchedTo } : p),
      );
      setAiPanel((p) => p && p.action === action ? { ...p, loading: false, result, streaming: false, model: usedModel } : p);
    } catch (e) {
      const msg = e.status === 503 || /ai-not-configured/i.test(e.message)
        ? "Server AI is not configured. Add your own OpenRouter key in Tweaks to use AI."
        : e.status === 429 || /rate|429/i.test(e.message)
        ? "Models are rate-limited right now. Try again in a moment, or add your own key in Tweaks."
        : `AI unavailable — ${e.message}`;
      setAiPanel({ action, label: spec.label, loading: false, result: "", error: msg, original: currentText });
    }
  };

  const applyAiResult = (mode) => {
    if (!aiPanel?.result) return;
    if (mode === "replace") {
      setCommitted(aiPanel.result);
      setComposing("");
      setCaret(aiPanel.result.length);
      setAllSelected(false);
    } else if (mode === "append") {
      const pad = committed && !committed.endsWith(" ") && !committed.endsWith("\n") ? " " : "";
      const next = committed + pad + aiPanel.result;
      setCommitted(next);
      setCaret(next.length);
      setComposing("");
      setAllSelected(false);
    }
    setAiPanel(null);
    focusEditor();
  };

  /* Accept passive ghost completion (Tab) — only meaningful at end-of-text. */
  const acceptGhost = () => {
    if (!ghostCompletion) return;
    const next = committed + ghostCompletion;
    setCommitted(next);
    setCaret(next.length);
    setGhostCompletion("");
  };

  /* Passive completion: fetch AI completion after pause in typing when text non-trivial.
     Uses /api/ai proxy when no user key is set; direct OpenRouter otherwise. */
  useEffect(() => {
    if (!aiEnabled) { setGhostCompletion(""); return; }
    if (composing) { setGhostCompletion(""); return; }
    if (committed.trim().split(/\s+/).length < 4) return;
    const controller = new AbortController();
    const t = setTimeout(async () => {
      try {
        const useProxy = !orKey;
        const url = useProxy ? "/api/ai" : "https://openrouter.ai/api/v1/chat/completions";
        const headers = { "Content-Type": "application/json" };
        if (!useProxy) {
          headers["Authorization"] = `Bearer ${orKey}`;
          headers["HTTP-Referer"] = location.href;
          headers["X-Title"] = "Kankhowa";
        }
        const res = await fetch(url, {
          method: "POST",
          signal: controller.signal,
          headers,
          body: JSON.stringify({
            model: aiModel,
            messages: [
              { role: "system", content: ASM_STRICT_SYSTEM + " TASK: Continue the user's Assamese text with 2-6 short words in Assamese (অসমীয়া) only. Output ONLY the continuation — no quotes, no English, no Bengali, no explanations." },
              { role: "user",   content: committed },
            ],
            max_tokens: 24, temperature: 0.5, stream: false,
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        let out = (data.choices?.[0]?.message?.content || "").trim();
        // Clean: drop leading punctuation that'd duplicate
        if (out) {
          if (!committed.endsWith(" ") && !committed.endsWith("\n") && !/^[,।.]/.test(out)) out = " " + out;
          setGhostCompletion(out);
        }
      } catch {}
    }, 1200);
    return () => { clearTimeout(t); controller.abort(); };
  }, [committed, composing, orKey, aiModel, aiEnabled]);

  /* Tweak setters */
  const mk = (k, s, valid) => (v) => { if (valid && !valid.includes(v)) return; s(v); persistTweak({ [k]: v }); };
  const setThemeT  = mk("theme", setTheme, THEMES);
  const setFontT   = mk("assameseFont", setAsmFont, ASM_FONTS);
  const setKbT     = mk("keyboardStyle", setKbStyle, KB_STYLES);
  const setLayoutT = mk("layout", setLayout, LAYOUTS);
  const setMotionT = mk("motion", setMotion, MOTIONS);
  const setOrKeyT  = (v) => { setOrKey(v); persistTweak({ openRouterKey: v }); };
  const setAiModelT= (v) => { setAiModel(v); persistTweak({ aiModel: v }); };

  const wordCount = fullText.trim() ? fullText.trim().split(/\s+/).length : 0;
  const charCount = [...fullText].length;

  return (
    <div className="app" data-kstyle={kbStyle} data-layout={layout} data-motion={motion} ref={rootRef}>
      {/* Hidden input captures physical typing — desktop only.
          On touch devices we skip rendering it so the OS keyboard never opens. */}
      {!IS_TOUCH && (
        <input
          ref={hiddenInputRef}
          className="hidden-input"
          inputMode="none"
          tabIndex={-1}
          autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false"
          onKeyDown={onHiddenKeyDown}
          onBeforeInput={(e) => { e.preventDefault(); }}
          onFocus={() => setIsEditing(true)}
          onBlur={() => setIsEditing(false)}
          aria-label="Assamese typing input"
        />
      )}

      <header className="top">
        <div className="brand">
          <span className="mark">ক</span>
          <div className="brand-text">
            <h1>Kankhowa</h1>
            <span className="byline">
              <span className="by-label">by</span>
              <a className="by-name"
                 href="https://x.com/heydebashis"
                 target="_blank" rel="noopener noreferrer"
                 title="@heydebashis on X">Debashis</a>
            </span>
          </div>
        </div>
        <div className="top-actions">
          <label className={"ai-switch " + (aiEnabled ? "on" : "off")} title={aiEnabled ? "AI on — suggestions & actions" : "AI off — pure keyboard"}>
            <input type="checkbox" checked={aiEnabled} onChange={(e) => setAiEnabled(e.target.checked)} />
            <span className="ai-switch-track"><span className="ai-switch-thumb" /></span>
            <span className="ai-switch-label">AI</span>
          </label>
          <button className="icon-btn" onClick={copyAll} title="Copy all" aria-label="Copy">
            {copyState === "ok" ? <CheckIcon /> : <CopyIcon />}
          </button>
          <button className="icon-btn" data-priority="low" onClick={pasteFromClipboard} title="Paste at cursor" aria-label="Paste">
            <PasteIcon />
          </button>
          <button className="icon-btn" onClick={clearAll} title="Clear" aria-label="Clear">
            <TrashIcon />
          </button>
          <button className={"icon-btn " + (theme === "dark" ? "active" : "")}
                  onClick={() => setThemeT(theme === "dark" ? "light" : "dark")}
                  title="Toggle theme" aria-label="Toggle theme">
            {theme === "dark" ? <SunIcon /> : <MoonIcon />}
          </button>
          <button className="icon-btn" onClick={() => setHelpOpen(true)} title="Tough letters & combinations" aria-label="Tough letters & combinations">
            <QuestionIcon />
          </button>
          {tweaksEnabled && (
            <button className={"icon-btn " + (tweaksOpen ? "active" : "")}
                    onClick={() => setTweaksOpen(v => !v)} title="Tweaks" aria-label="Tweaks">
              <SlidersIcon />
            </button>
          )}
        </div>
      </header>

      <main className="stage" onClick={() => { setAllSelected(false); focusEditor(); }}>
        <div className="canvas-wrap">
          <div
            className={"editor " + (isEditing ? "focused" : "") + (!committed && !composing ? " is-empty" : "") + (allSelected ? " all-selected" : "")}
            onClick={(e) => {
              e.stopPropagation();
              setAllSelected(false);
              // Try to position caret where the user clicked using the browser's
              // text-position API. Falls back to end-of-text. Indrayan/CoreText
              // text shaping requires committed text to live in CONTIGUOUS spans
              // (per-character spans break combining marks on iOS Safari), so we
              // reconstruct the click → text-offset mapping here instead of relying
              // on per-char span click handlers.
              if (committed) {
                const fn = document.caretPositionFromPoint || document.caretRangeFromPoint;
                if (fn) {
                  try {
                    const r = fn.call(document, e.clientX, e.clientY);
                    const node = r?.offsetNode || r?.startContainer;
                    const offset = r?.offset ?? r?.startOffset;
                    if (node && typeof offset === "number") {
                      const editor = e.currentTarget;
                      const before = editor.querySelector("[data-zone='before']");
                      const after = editor.querySelector("[data-zone='after']");
                      let target = caret;
                      if (before && before.contains(node)) target = offset;
                      else if (after && after.contains(node)) target = caret + offset;
                      else target = committed.length;
                      target = Math.max(0, Math.min(committed.length, target));
                      setCaret(target);
                    } else {
                      setCaret(committed.length);
                    }
                  } catch { setCaret(committed.length); }
                } else {
                  setCaret(committed.length);
                }
              }
              focusEditor();
            }}
          >
            {!committed && !composing && (
              <span className="placeholder">নমস্কাৰ — ইয়াত লিখা আৰম্ভ কৰক…</span>
            )}
            {/* Render committed text in TWO contiguous spans (before/after caret).
                This preserves Unicode text shaping — matras combine with their
                preceding consonant correctly on iOS Safari, which doesn't always
                combine codepoints across element boundaries. */}
            <span className="committed" data-zone="before">{committed.slice(0, caret)}</span>
            {composing && (
              <span className="composing" title={composing}>{composingAsm || composing}</span>
            )}
            <span className="caret" aria-hidden />
            <span className="committed" data-zone="after">{committed.slice(caret)}</span>
            {ghostCompletion && !composing && !allSelected && caret === committed.length && (
              <span className="ghost">{ghostCompletion}<span className="ghost-hint">Tab ↵</span></span>
            )}
          </div>
        </div>
      </main>

      {/* Chip rail: AI + suggestions */}
      <div className="chip-rail">
        {aiEnabled ? (
          <>
            <AiChips onAction={runAI} disabled={!fullText.trim()} hasKey={!!orKey} />
            <span className="chip-divider" />
          </>
        ) : null}
        <div className="sugs">
          {suggestions.length === 0 ? (
            <div className="sug-empty">
              {composing ? composingAsm : (wordCount > 0 ? `${wordCount} words · ${charCount} chars` : "start typing to see suggestions")}
            </div>
          ) : suggestions.map((s, i) => (
            <button key={s.asm + i} className={"sug " + (i === 0 ? "primary" : "")} onClick={() => applySuggestion(s)} title={s.gloss}>
              <span className="asm">{s.asm}</span>
              {s.gloss && <span className="gloss">{s.gloss}</span>}
            </button>
          ))}
        </div>
      </div>

      <footer className="kbdock">
        <div className="kb">
          {matraMode && (
            <div className="yukta-panel matra-panel" role="region" aria-label="Vowels, matras and marks">
              <div className="yukta-head">
                <span className="yukta-title">স্বৰ আৰু মাত্ৰা <em>vowels · matras</em></span>
                <span className="yukta-hint">tap to insert at cursor</span>
              </div>
              <div className="matra-section-label">স্বৰবৰ্ণ <em>independent vowels</em></div>
              <div className="yukta-grid">
                {VOWELS.map((v) => (
                  <button key={v.asm}
                    className="yukta-tile"
                    title={`${v.label} — ${v.rom}`}
                    onPointerDown={(e)=>{e.preventDefault(); insertAsmAtCaret(v.asm); focusEditor();}}>
                    <span className="ya">{v.asm}</span>
                    <span className="yr">{v.label}</span>
                  </button>
                ))}
              </div>
              <div className="matra-section-label">মাত্ৰা <em>dependent vowel signs</em></div>
              <div className="yukta-grid">
                {MATRAS.map((m) => (
                  <button key={m.asm}
                    className="yukta-tile matra-tile"
                    title={`${m.label} matra — combines with preceding consonant (e.g. ${m.preview})`}
                    onPointerDown={(e)=>{e.preventDefault(); insertAsmAtCaret(m.asm); focusEditor();}}>
                    <span className="ya">{m.preview}</span>
                    <span className="yr">{m.label}</span>
                  </button>
                ))}
              </div>
              <div className="matra-section-label">চিন <em>marks · halant</em></div>
              <div className="yukta-grid">
                {SPECIALS.map((s) => (
                  <button key={s.asm}
                    className="yukta-tile"
                    title={`${s.label} — ${s.rom}`}
                    onPointerDown={(e)=>{e.preventDefault(); insertAsmAtCaret(s.asm); focusEditor();}}>
                    <span className="ya">{s.preview}</span>
                    <span className="yr">{s.label}</span>
                  </button>
                ))}
              </div>
              <div className="matra-section-label">অংক <em>digits</em></div>
              <div className="yukta-grid">
                {DIGITS.map((d) => (
                  <button key={d.asm}
                    className="yukta-tile"
                    title={d.label}
                    onPointerDown={(e)=>{e.preventDefault(); insertAsmAtCaret(d.asm); focusEditor();}}>
                    <span className="ya">{d.asm}</span>
                    <span className="yr">{d.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {conjunctMode && (
            <div className="yukta-panel" role="region" aria-label="Conjunct letters">
              <div className="yukta-head">
                <span className="yukta-title">যুক্তাক্ষৰ <em>yuktakshor</em></span>
                <span className="yukta-hint">tap to insert · {CONJUNCTS.length} tiles</span>
              </div>
              <div className="yukta-grid">
                {CONJUNCTS.map((c) => (
                  <button key={c.asm}
                    className="yukta-tile"
                    title={c.gloss}
                    onPointerDown={(e)=>{e.preventDefault(); insertConjunct(c.asm, c.rom);}}>
                    <span className="ya">{c.asm}</span>
                    <span className="yr">{c.rom}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <MatraStrip
            items={MATRA_STRIP}
            flashKey={flashKey}
            onPick={(asm) => { insertAsmAtCaret(asm); focusEditor(); }}
          />
          <OnScreenRow keys={shift ? KB_SHIFT[0] : KB[0]} flashKey={flashKey} onKey={insertChar} />
          <OnScreenRow keys={shift ? KB_SHIFT[1] : KB[1]} flashKey={flashKey} onKey={insertChar} offset={0.5} />
          <div className="kb-row">
            <button className={"key mod shift " + (shift ? "active" : "")} onPointerDown={(e)=>{e.preventDefault(); setShift(s=>!s); focusEditor();}}>
              <span className="main">⇧</span>
            </button>
            {(shift ? KB_SHIFT[2] : KB[2]).map((k) => (
              <OnScreenKey key={k} k={k} flashKey={flashKey} onKey={insertChar} />
            ))}
            <button className="key mod backspace"
              onPointerDown={(e)=>{e.preventDefault(); focusEditor(); onBackspacePress();}}
              onPointerUp={onBackspaceRelease}
              onPointerLeave={onBackspaceRelease}
              onPointerCancel={onBackspaceRelease}
            >
              <span className="main">⌫</span>
            </button>
          </div>
          <div className="kb-row bottom">
            <button className={"key mod yukta-key " + (conjunctMode ? "active" : "")}
                    onPointerDown={(e)=>{e.preventDefault(); setConjunctMode(v => { if (!v) setMatraMode(false); return !v; }); focusEditor();}}
                    title="Conjunct letters (yuktakshor)">
              <span className="main">যু</span>
              <span className="sub">যুক্ত</span>
            </button>
            <button className={"key mod matra-toggle " + (matraMode ? "active" : "")}
                    onPointerDown={(e)=>{e.preventDefault(); setMatraMode(v => { if (!v) setConjunctMode(false); return !v; }); focusEditor();}}
                    title="Vowels, matras &amp; marks">
              <span className="main">মা</span>
              <span className="sub">matra</span>
            </button>
            <button className="key mod arrow-key"
                    onPointerDown={(e)=>{e.preventDefault(); insertChar("__LEFT__"); focusEditor();}}
                    title="Move cursor left">
              <span className="main">◀</span>
            </button>
            <button className="key space" onPointerDown={(e)=>{e.preventDefault(); insertChar(" "); focusEditor();}}>
              <span className="main">space</span>
            </button>
            <button className="key mod arrow-key"
                    onPointerDown={(e)=>{e.preventDefault(); insertChar("__RIGHT__"); focusEditor();}}
                    title="Move cursor right">
              <span className="main">▶</span>
            </button>
            <button className="key mod" onPointerDown={(e)=>{e.preventDefault(); insertChar("|"); focusEditor();}}>
              <span className="main">।</span>
              <span className="sub">danda</span>
            </button>
            <button className="key mod" onPointerDown={(e)=>{e.preventDefault(); insertChar("\n"); focusEditor();}}>
              <span className="main">↵</span>
            </button>
          </div>
        </div>
      </footer>

      {/* AI result sheet */}
      {aiPanel && (
        <AiResultPanel
          panel={aiPanel}
          onClose={() => setAiPanel(null)}
          onApply={applyAiResult}
          onCopy={async () => {
            if (aiPanel.result) {
              await copyToClipboard(aiPanel.result);
              setToast("Copied result"); setTimeout(() => setToast(null), 1200);
            }
          }}
        />
      )}

      {/* Toast */}
      <div className={"toast " + (toast ? "show" : "")}>
        {toast && <CheckIcon />} {toast}
      </div>

      {/* Help sheet */}
      <HelpSheet
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        onInsert={(phrase) => { insertAsmAtCaret(phrase + " "); setHelpOpen(false); focusEditor(); }}
      />

      {/* Tweaks */}
      <TweaksPanel
        open={tweaksOpen && tweaksEnabled}
        state={{ theme, asmFont, kbStyle, layout, motion, orKey, aiModel }}
        setters={{ setThemeT, setFontT, setKbT, setLayoutT, setMotionT, setOrKeyT, setAiModelT }}
      />
    </div>
  );
}

/* ── On-screen key components ──────────── */
function OnScreenRow({ keys, flashKey, onKey, offset }) {
  // Stagger only applies on tablets/desktop. On phones the screen is too
  // narrow to spare the indent, and the unified mobile media query nukes it.
  const style = offset ? { "--row-offset": `calc(var(--keyw) * ${offset})`, marginLeft: "var(--row-offset)" } : null;
  return (
    <div className="kb-row" style={style}>
      {keys.map((k) => <OnScreenKey key={k} k={k} flashKey={flashKey} onKey={onKey} />)}
    </div>
  );
}
function OnScreenKey({ k, flashKey, onKey }) {
  const asm = glyphFor(k);
  const empty = !asm;
  const flash = flashKey === k || flashKey === k.toLowerCase() || flashKey === k.toUpperCase();
  return (
    <button
      className={"key " + (empty ? "empty " : "") + (flash ? "flash" : "")}
      onPointerDown={(e) => {
        e.preventDefault();
        onKey(k);
        if (!IS_TOUCH) document.querySelector(".hidden-input")?.focus();
      }}
      tabIndex={-1}
    >
      <span className="main">{empty ? k : asm}</span>
      <span className="sub">{k}</span>
    </button>
  );
}

/* ── Matra strip — always-visible quick row of vowel signs + Assamese-specific
   letters + reph/phala combos. Tapping a tile inserts the bare Unicode at the
   caret; for matras, that means "attach to the preceding consonant" because
   matras are non-spacing combining marks. */
function MatraStrip({ items, flashKey, onPick }) {
  return (
    <div className="matra-strip" role="region" aria-label="Matras and diacritics">
      <span className="ms-label">মাত্ৰা</span>
      {items.map((it, i) => {
        if (it.sep) return <span key={"sep" + i} className="ms-sep" aria-hidden />;
        const flash = flashKey === ("__MS__" + it.asm);
        return (
          <button key={it.asm + i}
                  className={"ms-tile " + (it.special ? "is-special " : "") + (flash ? "flash" : "")}
                  title={(it.label ? it.label + " — " : "") + "preview: " + it.preview + (it.rom ? " · type " + it.rom : "")}
                  onPointerDown={(e) => { e.preventDefault(); onPick(it.asm); }}
                  tabIndex={-1}>
            <span className="ms-asm">{it.preview}</span>
            <span className="ms-rom">{it.label || it.rom}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ── AI chips ────────────────────────── */
function AiChips({ onAction, disabled, hasKey }) {
  const actions = [
    { k: "complete",  label: "Continue",  icon: <SparkIcon /> },
    { k: "translate", label: "Translate", icon: <TranslateIcon /> },
    { k: "polish",    label: "Polish",    icon: <PolishIcon /> },
    { k: "fix",       label: "Fix",       icon: <FixIcon /> },
    { k: "explain",   label: "Explain",   icon: <ExplainIcon /> },
  ];
  return (
    <div className="ai-chips">
      <span className="ai-label">AI</span>
      {actions.map(a => (
        <button key={a.k} className="ai-chip" onClick={() => onAction(a.k)}
                disabled={disabled}
                title={a.label + (hasKey ? " (your key)" : " (server)")}>
          {a.icon}<span>{a.label}</span>
        </button>
      ))}
    </div>
  );
}

/* ── AI result panel ────────────────── */
function AiResultPanel({ panel, onClose, onApply, onCopy }) {
  const shortModel = (panel.model || "").split("/").pop()?.replace(":free", " · free");
  return (
    <>
      <div className="sheet-overlay open" onClick={onClose} />
      <div className="sheet ai-sheet open" role="dialog" aria-modal="true">
        <button className="icon-btn close-x" onClick={onClose}><CloseIcon /></button>
        <div className="ai-head">
          <span className="ai-label">AI</span>
          <h2>{panel.label}</h2>
          {shortModel && <span className="ai-model-tag">{shortModel}</span>}
        </div>
        {panel.loading && (
          <div className="ai-loading">
            <div className="dots"><span/><span/><span/></div>
            Thinking in Assamese…
          </div>
        )}
        {panel.error && (
          <div className="ai-error">{panel.error}</div>
        )}
        {(panel.result || panel.streaming) && !panel.loading && (
          <>
            <div className="ai-result">
              {panel.result}
              {panel.streaming && <span className="stream-cursor" />}
            </div>
            {!panel.streaming && (
              <div className="ai-actions">
                <button className="btn primary" onClick={() => onApply("replace")}>Replace canvas</button>
                <button className="btn" onClick={() => onApply("append")}>Append</button>
                <button className="btn" onClick={onCopy}>Copy result</button>
                <button className="btn ghost" onClick={onClose}>Close</button>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}

/* ── Help sheet ─────────────────────── */
function HelpSheet({ open, onClose, onInsert }) {
  const [tab, setTab] = useState("letters");

  // Independent vowels
  const vowelsIndep = [
    { rom: "a",   asm: "অ",  note: "inherent" },
    { rom: "aa/A",asm: "আ",  note: "long a" },
    { rom: "i",   asm: "ই",  note: "short i" },
    { rom: "I/ii",asm: "ঈ",  note: "long i" },
    { rom: "u",   asm: "উ",  note: "short u" },
    { rom: "U/uu",asm: "ঊ",  note: "long u" },
    { rom: "ri",  asm: "ঋ",  note: "vocalic r" },
    { rom: "e",   asm: "এ",  note: "e" },
    { rom: "oi",  asm: "ঐ",  note: "ai" },
    { rom: "o",   asm: "ও",  note: "o" },
    { rom: "ou",  asm: "ঔ",  note: "au" },
  ];

  // Vowel signs (matras) shown on ক
  const vowelSigns = [
    { rom: "ka",  asm: "কা", sign: "া" },
    { rom: "ki",  asm: "কি", sign: "ি" },
    { rom: "kI",  asm: "কী", sign: "ী" },
    { rom: "ku",  asm: "কু", sign: "ু" },
    { rom: "kU",  asm: "কূ", sign: "ূ" },
    { rom: "kri", asm: "কৃ", sign: "ৃ" },
    { rom: "ke",  asm: "কে", sign: "ে" },
    { rom: "koi", asm: "কৈ", sign: "ৈ" },
    { rom: "ko",  asm: "কো", sign: "ো" },
    { rom: "kou", asm: "কৌ", sign: "ৌ" },
  ];

  // Consonants — grouped by traditional varga order
  const consonantGroups = [
    {
      name: "Velar (কণ্ঠ্য)",
      items: [
        { rom: "k",  asm: "ক",  note: "ka" },
        { rom: "kh", asm: "খ",  note: "kha" },
        { rom: "g",  asm: "গ",  note: "ga" },
        { rom: "gh", asm: "ঘ",  note: "gha" },
        { rom: "Ng", asm: "ঙ",  note: "nga" },
      ],
    },
    {
      name: "Palatal (তালব্য)",
      items: [
        { rom: "c",  asm: "চ",  note: "sa (Asm ch→s)" },
        { rom: "ch", asm: "ছ",  note: "sa" },
        { rom: "j",  asm: "জ",  note: "ja/za" },
        { rom: "jh", asm: "ঝ",  note: "jha" },
        { rom: "NG", asm: "ঞ",  note: "nya" },
      ],
    },
    {
      name: "Retroflex (মূৰ্ধন্য)",
      items: [
        { rom: "T",  asm: "ট",  note: "Ta — capital" },
        { rom: "Th", asm: "ঠ",  note: "Tha" },
        { rom: "D",  asm: "ড",  note: "Da" },
        { rom: "Dh", asm: "ঢ",  note: "Dha" },
        { rom: "N",  asm: "ণ",  note: "retroflex N" },
      ],
    },
    {
      name: "Dental (দন্ত্য)",
      items: [
        { rom: "t",  asm: "ত",  note: "ta" },
        { rom: "th", asm: "থ",  note: "tha" },
        { rom: "d",  asm: "দ",  note: "da" },
        { rom: "dh", asm: "ধ",  note: "dha" },
        { rom: "n",  asm: "ন",  note: "na" },
      ],
    },
    {
      name: "Labial (ওষ্ঠ্য)",
      items: [
        { rom: "p",  asm: "প",  note: "pa" },
        { rom: "ph", asm: "ফ",  note: "pha/fa" },
        { rom: "b",  asm: "ব",  note: "ba" },
        { rom: "bh", asm: "ভ",  note: "bha" },
        { rom: "m",  asm: "ম",  note: "ma" },
      ],
    },
    {
      name: "Semivowels & sibilants",
      items: [
        { rom: "y",  asm: "য",  note: "ya" },
        { rom: "r",  asm: "ৰ",  note: "Assamese ra ✓" },
        { rom: "l",  asm: "ল",  note: "la" },
        { rom: "w",  asm: "ৱ",  note: "Assamese wa ✓" },
        { rom: "sh", asm: "শ",  note: "sha" },
        { rom: "Sh", asm: "ষ",  note: "retroflex Sha" },
        { rom: "s/x",asm: "স",  note: "sa/xa" },
        { rom: "h",  asm: "হ",  note: "ha" },
      ],
    },
  ];

  // Signs & diacritics
  const signs = [
    { rom: ".",  asm: "্",  note: "halant (virama)" },
    { rom: "M",  asm: "ং",  note: "anusvara" },
    { rom: "~",  asm: "ঁ",  note: "chandrabindu" },
    { rom: "H",  asm: "ঃ",  note: "visarga" },
    { rom: "//", asm: "ৎ",  note: "khanda-ta" },
    { rom: "|",  asm: "।",  note: "danda" },
    { rom: "||", asm: "॥",  note: "double danda" },
    { rom: "'",  asm: "’",  note: "apostrophe" },
  ];

  // Assamese numerals
  const digits = [
    ["0","০"],["1","১"],["2","২"],["3","৩"],["4","৪"],
    ["5","৫"],["6","৬"],["7","৭"],["8","৮"],["9","৯"],
  ];

  // Common quick-insert phrases
  const phrases = [
    ["nomoskar",  "নমস্কাৰ",   "hello"],
    ["dhonyobad", "ধন্যবাদ",   "thank you"],
    ["ki khobor", "কি খবৰ",    "what's up"],
    ["bhal ase",  "ভাল আছে",   "doing well"],
    ["axomiya",   "অসমীয়া",   "Assamese" ],
    ["bihu",      "বিহু",      "Bihu" ],
    ["moi",       "মই",        "I" ],
    ["tumi",      "তুমি",      "you" ],
    ["aapuni",    "আপুনি",     "you (polite)" ],
    ["pani",      "পানী",      "water" ],
    ["ghor",      "ঘৰ",        "home" ],
    ["kitap",     "কিতাপ",     "book" ],
  ];

  // Visually confusable pairs (Bengali look-alikes to avoid)
  const confusables = [
    { good: "ৰ", bad: "র", gLabel: "Asm r", bLabel: "Bng r",  tip: "Always ৰ" },
    { good: "ৱ", bad: "ব", gLabel: "Asm w", bLabel: "b",      tip: "ৱ for w/v" },
    { good: "ণ", bad: "ন", gLabel: "retro N", bLabel: "dental n", tip: "Capital N → ণ" },
    { good: "ট", bad: "ত", gLabel: "retro T", bLabel: "dental t", tip: "Capital T → ট" },
    { good: "ড", bad: "দ", gLabel: "retro D", bLabel: "dental d", tip: "Capital D → ড" },
    { good: "ষ", bad: "শ", gLabel: "retro Sh", bLabel: "palatal sh", tip: "Capital S → ষ" },
  ];

  const tabs = [
    { id: "letters",    label: "Letters" },
    { id: "matras",     label: "Matras" },
    { id: "conjuncts",  label: "Conjuncts" },
    { id: "lookalikes", label: "Look-alikes" },
    { id: "phrases",    label: "Phrases" },
    { id: "tips",       label: "Tips" },
  ];

  return (
    <>
      <div className={"sheet-overlay " + (open ? "open" : "")} onClick={onClose} />
      <div className={"sheet " + (open ? "open" : "")} role="dialog" aria-modal="true">
        <button className="icon-btn close-x" onClick={onClose}><CloseIcon /></button>
        <h2>Assamese character reference</h2>
        <p className="sub">Tap any tile to insert it. Every letter, sign, and combination you'll ever need.</p>

        <div className="ref-tabs">
          {tabs.map(t => (
            <button key={t.id}
              className={"ref-tab " + (tab === t.id ? "active" : "")}
              onClick={() => setTab(t.id)}>{t.label}</button>
          ))}
        </div>

        {tab === "letters" && (
          <>
            <h3>Independent vowels (স্বৰবৰ্ণ)</h3>
            <div className="ref-tiles">
              {vowelsIndep.map(v => (
                <button key={v.asm} className="ref-tile" onClick={() => onInsert(v.asm)} title={v.note}>
                  <span className="rt-asm">{v.asm}</span>
                  <span className="rt-rom">{v.rom}</span>
                  <span className="rt-note">{v.note}</span>
                </button>
              ))}
            </div>

            {consonantGroups.map(g => (
              <div key={g.name}>
                <h3>{g.name}</h3>
                <div className="ref-tiles">
                  {g.items.map(c => (
                    <button key={c.asm} className="ref-tile" onClick={() => onInsert(c.asm)} title={c.note}>
                      <span className="rt-asm">{c.asm}</span>
                      <span className="rt-rom">{c.rom}</span>
                      <span className="rt-note">{c.note}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}

            <h3>Signs &amp; diacritics</h3>
            <div className="ref-tiles">
              {signs.map(s => (
                <button key={s.asm + s.rom} className="ref-tile" onClick={() => onInsert(s.asm)} title={s.note}>
                  <span className="rt-asm">{s.asm}</span>
                  <span className="rt-rom">{s.rom}</span>
                  <span className="rt-note">{s.note}</span>
                </button>
              ))}
            </div>

            <h3>Numerals (অংক)</h3>
            <div className="ref-tiles small">
              {digits.map(([k, v]) => (
                <button key={k} className="ref-tile" onClick={() => onInsert(v)}>
                  <span className="rt-asm">{v}</span>
                  <span className="rt-rom">{k}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {tab === "matras" && (
          <>
            <h3>Vowel signs on ক</h3>
            <p className="sub" style={{marginTop: -4}}>Shown with ক — the sign alone is in the corner.</p>
            <div className="ref-tiles matras">
              {vowelSigns.map(v => (
                <button key={v.rom} className="ref-tile matra" onClick={() => onInsert(v.asm)} title={v.rom}>
                  <span className="rt-asm">{v.asm}</span>
                  <span className="rt-sign">{v.sign}</span>
                  <span className="rt-rom">{v.rom}</span>
                </button>
              ))}
            </div>
            <div className="ref-note">
              Matras combine with any consonant. The same pattern applies: <code>pa</code>→পা, <code>pi</code>→পি, <code>pu</code>→পু, etc.
            </div>
          </>
        )}

        {tab === "conjuncts" && (
          <>
            <h3>যুক্তাক্ষৰ · {CONJUNCTS.length} combinations</h3>
            <p className="sub" style={{marginTop: -4}}>Tap to insert. Or type two consonants with <code>.</code> between — <code>k.t</code> → ক্ত.</p>
            <div className="ref-tiles small">
              {CONJUNCTS.map(c => (
                <button key={c.asm} className="ref-tile" onClick={() => onInsert(c.asm)} title={c.gloss}>
                  <span className="rt-asm">{c.asm}</span>
                  <span className="rt-rom">{c.rom}</span>
                  {c.gloss && <span className="rt-note">{c.gloss.replace(/^as in\s+/,"")}</span>}
                </button>
              ))}
            </div>
          </>
        )}

        {tab === "lookalikes" && (
          <>
            <h3>Don't confuse these</h3>
            <p className="sub" style={{marginTop: -4}}>Assamese has two letters that look like Bengali but aren't. Plus retroflex/dental pairs.</p>
            <div className="confuse-list">
              {confusables.map((c, i) => (
                <div key={i} className="confuse-row">
                  <div className="confuse-pair">
                    <button className="confuse-chip good" onClick={() => onInsert(c.good)}>
                      <span className="cc-asm">{c.good}</span>
                      <span className="cc-label">{c.gLabel}</span>
                    </button>
                    <span className="confuse-vs">vs</span>
                    <button className="confuse-chip bad" onClick={() => onInsert(c.bad)}>
                      <span className="cc-asm">{c.bad}</span>
                      <span className="cc-label">{c.bLabel}</span>
                    </button>
                  </div>
                  <span className="confuse-note">{c.tip}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === "phrases" && (
          <>
            <h3>Common phrases &amp; words</h3>
            <div className="phrase-chips">
              {phrases.map(([rom, asm, gloss]) => (
                <button key={rom} className="chip" onClick={() => onInsert(asm)} title={gloss}>
                  {asm} <span className="rom">{rom}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {tab === "tips" && (
          <>
            <h3>Typing tips</h3>
            <div className="ref-note" style={{ fontSize: 13, lineHeight: 1.7 }}>
              <strong>Phonetic.</strong> Type how it sounds — space commits the word.<br/>
              <strong>Capitals</strong> = long vowels &amp; retroflex: <code>I</code>→ঈ, <code>U</code>→ঊ, <code>T</code>→ট, <code>D</code>→ড, <code>N</code>→ণ, <code>Sh</code>→ষ.<br/>
              <strong>Assamese-only letters.</strong> <code>r</code>→ৰ, <code>w</code>→ৱ. Never Bengali র/ব in their place.<br/>
              <strong>Conjuncts.</strong> Use <code>.</code> (halant) between consonants — <code>k.t</code> → ক্ত. Or open the Conjuncts tab.<br/>
              <strong>Punctuation.</strong> <code>|</code>→। (danda), <code>||</code>→॥.
            </div>
            <h3>Keyboard shortcuts</h3>
            <div className="ref-note" style={{ fontSize: 13, lineHeight: 1.7 }}>
              <code>⌘/Ctrl + A</code> · select everything<br/>
              <code>⌘/Ctrl + C / X / V</code> · copy, cut, paste<br/>
              <code>Backspace / Delete</code> · on selection, clears it<br/>
              <code>Tab</code> · accept AI ghost completion<br/>
              <code>Esc</code> · deselect
            </div>
          </>
        )}
      </div>
    </>
  );
}

/* ── Tweaks panel ──────────────────── */
function TweaksPanel({ open, state, setters }) {
  return (
    <div className={"tweaks " + (open ? "open" : "")}>
      <h3>Tweaks</h3>
      <p className="sub">Explore variations.</p>

      <Seg label="Theme"         options={THEMES}    value={state.theme}   onChange={setters.setThemeT} />
      <Seg label="Assamese font" options={ASM_FONTS} value={state.asmFont} onChange={setters.setFontT}
           renderOption={(f)=>(<><span style={{fontFamily: ASM_FONT_MAP[f], fontSize: 15, marginRight:4}}>অ</span>{f}</>)}
      />
      <Seg label="Keyboard style" options={KB_STYLES} value={state.kbStyle} onChange={setters.setKbT} />
      <Seg label="Layout"         options={LAYOUTS}   value={state.layout}  onChange={setters.setLayoutT}
           renderOption={(l)=>l.replace("canvas-forward","canvas").replace("kbd-forward","keyboard")}
      />
      <Seg label="Motion"         options={MOTIONS}   value={state.motion}  onChange={setters.setMotionT} />

      <div className="tweak">
        <label>OpenRouter API key</label>
        <input type="password" className="text-input" placeholder="sk-or-v1-…"
               value={state.orKey} onChange={(e) => setters.setOrKeyT(e.target.value)} />
        <div className="tweak-note">Used for AI. Stored locally only. <a href="https://openrouter.ai/keys" target="_blank" rel="noopener">Get a key →</a></div>
      </div>
      <div className="tweak">
        <label>AI model</label>
        <input type="text" className="text-input"
               value={state.aiModel} onChange={(e) => setters.setAiModelT(e.target.value)} />
        <div className="tweak-note">Default: <code>openrouter/elephant-alpha</code>. On timeout/rate-limit, falls over to <code>google/gemma-4-31b-it:free</code>, then other free models.</div>
      </div>
    </div>
  );
}
function Seg({ label, options, value, onChange, renderOption }) {
  return (
    <div className="tweak">
      <label>{label}</label>
      <div className="seg">
        {options.map(o => (
          <button key={o} className={value===o?"active":""} onClick={() => onChange(o)}>
            {renderOption ? renderOption(o) : o}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ── Icons ─────────────────────────── */
function SunIcon() { return (<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="8" cy="8" r="3"/><path strokeLinecap="round" d="M8 1.5v1.5M8 13v1.5M1.5 8h1.5M13 8h1.5M3.2 3.2l1.1 1.1M11.7 11.7l1.1 1.1M3.2 12.8l1.1-1.1M11.7 4.3l1.1-1.1"/></svg>);}
function MoonIcon() { return (<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><path strokeLinejoin="round" d="M13 9.5A5.5 5.5 0 0 1 6.5 3a5 5 0 0 0-1 .1A5.5 5.5 0 1 0 13 9.5Z"/></svg>);}
function QuestionIcon() { return (<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="8" cy="8" r="6.5"/><path strokeLinecap="round" d="M6.3 6.3a1.7 1.7 0 1 1 2.3 1.8c-.5.2-.6.6-.6 1.1"/><circle cx="8" cy="11.3" r=".4" fill="currentColor" stroke="none"/></svg>);}
function SlidersIcon() { return (<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><path strokeLinecap="round" d="M2.5 4h11M2.5 8h11M2.5 12h11"/><circle cx="6" cy="4" r="1.6" fill="var(--surface)"/><circle cx="10" cy="8" r="1.6" fill="var(--surface)"/><circle cx="5" cy="12" r="1.6" fill="var(--surface)"/></svg>);}
function CopyIcon() { return (<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="5" y="5" width="8" height="8" rx="1.5"/><path d="M3 10.5V4a1 1 0 0 1 1-1h6.5"/></svg>);}
function PasteIcon() { return (<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="3.5" y="4" width="9" height="10" rx="1.3"/><rect x="5.5" y="2.5" width="5" height="2.2" rx="0.8" fill="var(--surface)"/><path strokeLinecap="round" d="M5.5 8.5h5M5.5 11h3"/></svg>);}
function CheckIcon() { return (<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8"><path strokeLinecap="round" strokeLinejoin="round" d="m3.5 8.5 3 3 6-7"/></svg>);}
function CloseIcon() { return (<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><path strokeLinecap="round" d="m4 4 8 8M12 4l-8 8"/></svg>);}
function TrashIcon() { return (<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><path strokeLinecap="round" d="M3 4.5h10M6.5 4.5V3a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v1.5M4.5 4.5l.7 8a1 1 0 0 0 1 .9h3.6a1 1 0 0 0 1-.9l.7-8"/></svg>);}
function SparkIcon() { return (<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"><path strokeLinejoin="round" d="M8 2v4M8 10v4M2 8h4M10 8h4M4 4l2 2M10 10l2 2M4 12l2-2M10 6l2-2"/></svg>);}
function TranslateIcon() { return (<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"><path strokeLinecap="round" d="M2 4h6M5 3v1M3.5 4c.5 2.5 2 4 4 5M6.5 4c-.5 2.5-2 4-4 5"/><path strokeLinecap="round" strokeLinejoin="round" d="M9 14l2.5-6 2.5 6M10 12h3"/></svg>);}
function PolishIcon() { return (<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"><path strokeLinejoin="round" d="m3 13 7-7 2 2-7 7H3v-2ZM10.5 5.5l2-2L14 5l-2 2"/></svg>);}
function FixIcon() { return (<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"><path strokeLinecap="round" strokeLinejoin="round" d="M11 3l2 2-8 8-3 1 1-3 8-8ZM10 4l2 2"/></svg>);}
function ExplainIcon() { return (<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"><path strokeLinejoin="round" d="M3 3h10v8H9l-3 2v-2H3V3Z"/><path strokeLinecap="round" d="M6 6h4M6 8h3"/></svg>);}

/* ── Mount ─────────────────────────── */
const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<App />);
