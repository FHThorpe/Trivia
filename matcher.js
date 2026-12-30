// Fuzzy answer checking for Fox Trivia. check(input, answer, ctx) -> {ok, got, need, tie?, off?}
const Matcher = (() => {
  const NUM = { zero:0, one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10, eleven:11, twelve:12,
    first:1, second:2, third:3, fourth:4, fifth:5, sixth:6, seventh:7, eighth:8, ninth:9, tenth:10, eleventh:11, twelfth:12 };
  const ROMAN = { ii:2, iii:3, iv:4, vi:6, vii:7, viii:8, ix:9, xi:11, xii:12, xiii:13, xiv:14, xv:15, xvi:16 };
  const STOP = new Set(['the', 'a', 'an', 'of', 'and', 'jr', 'sr']);
  const STATES = { al:'alabama', ak:'alaska', az:'arizona', ar:'arkansas', ca:'california', co:'colorado', ct:'connecticut', de:'delaware', dc:'district of columbia', fl:'florida', ga:'georgia', hi:'hawaii', id:'idaho', il:'illinois', in:'indiana', ia:'iowa', ks:'kansas', ky:'kentucky', la:'louisiana', me:'maine', md:'maryland', ma:'massachusetts', mi:'michigan', mn:'minnesota', ms:'mississippi', mo:'missouri', mt:'montana', ne:'nebraska', nv:'nevada', nh:'new hampshire', nj:'new jersey', nm:'new mexico', ny:'new york', nc:'north carolina', nd:'north dakota', oh:'ohio', ok:'oklahoma', or:'oregon', pa:'pennsylvania', ri:'rhode island', sc:'south carolina', sd:'south dakota', tn:'tennessee', tx:'texas', ut:'utah', vt:'vermont', va:'virginia', wa:'washington', wv:'west virginia', wi:'wisconsin', wy:'wyoming' };

  function norm(s) {
    s = String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^a-z0-9.]+/g, ' ').replace(/(?<!\d)\.|\.(?!\d)/g, ' ');
    return s.split(/\s+/).filter(Boolean).flatMap(t => {
      t = t.replace(/^(\d+)(st|nd|rd|th)$/, '$1');
      if (t === 'versus' || t === 'vs') return ['v']; // "Roe versus Wade" ~ "Roe v. Wade"
      if (t in NUM) return [String(NUM[t])];
      if (t in ROMAN) return [String(ROMAN[t])];
      if (t in STATES && STATES[t].includes(' ')) return STATES[t].split(' '); // ny -> new york
      return [t];
    });
  }
  const sig = toks => { const f = toks.filter(t => !STOP.has(t)); return f.length ? f : toks; };

  function dist(a, b) { // Damerau-Levenshtein (optimal string alignment)
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[m][n];
  }
  const allow = len => len <= 3 ? 0 : len <= 6 ? 1 : len <= 10 ? 2 : Math.floor(len * 0.25);
  const close = (a, b, max) => {
    if (a === b) return true;
    if (STATES[a] === b || STATES[b] === a) return true; // ca ~ california
    if (/^\d+$/.test(a) || /^\d+$/.test(b)) return false; // numbers must match exactly
    return dist(a, b) <= Math.min(max ?? 99, allow(Math.max(a.length, b.length)));
  };
  // same words, each spelled close enough ("Jonny Cash" ~ "johnny cash"); or the same letters with different spacing ("pinkeye")
  // different word counts only count when it is purely spacing: same total letters ("pinkeye" ~ "pink eye").
  // Without the length guard, "B-Gap" matched "A Gap" (stop-word removal leaves "gap", and "bgap" is 1 edit away).
  const sameWords = (A, B) => A.length === B.length ? A.every((a, i) => close(a, B[i]))
    : A.join('').length === B.join('').length && close(A.join(''), B.join(''), 1);

  // does the typed text match one accepted variant?
  function matchOne(inp, variant, partialOK) {
    // trailing "style"/"pizza" is decoration, not identity: "Detroit style" ~ "Detroit",
    // "New Haven" ~ "New Haven-style pizza" (regional pizza styles section)
    const trimStyle = toks => { const t = [...toks]; while (t.length > 1 && (t[t.length - 1] === 'style' || t[t.length - 1] === 'pizza')) t.pop(); return t; };
    const A = trimStyle(sig(norm(inp))), B = trimStyle(sig(norm(variant)));
    if (!A.length || !B.length) return false;
    if (sameWords(A, B)) return true;
    if (!partialOK) return false;
    // "Cruise" for "Tom Cruise", "Baikal" for "Lake Baikal", "Rubicon" for "Crossing the Rubicon"
    if (B.length === 2 && A.length === 1 && B[1].length >= 4 && close(A[0], B[1], 1)) return true;
    // "Eric Remarque" for "Erich Maria Remarque": several typed words, all in the answer, including its first and last words
    // (first word required so "Republic of Congo" does not count for "Democratic Republic of the Congo")
    if (A.length >= 2 && A.length < B.length && close(A[0], B[0], 1) && close(A[A.length - 1], B[B.length - 1], 1) && A.every(a => B.some(b => close(a, b, 1)))) return true;
    // typed more than needed: "Lake Baikal in Russia" contains every word of the answer
    if (A.length > B.length && B.length >= 2 && B.every(b => A.some(a => close(a, b)))) return true;
    return false;
  }

  // break an answer string into required parts, each with accepted variants
  function parse(answer, ctx) {
    let a = String(answer || '').replace(/\s+/g, ' ').trim();
    const pair = /homophone|homograph|homonym/i.test(ctx.cat || '');
    if (ctx.literal) { // song titles / band names: no "or", list or slash splitting
      const out = new Set([a]); const noPar = a.replace(/\([^)]*\)/g, ' ').trim(); if (noPar) out.add(noPar);
      return { parts: [[...out]], any: false };
    }
    const anyOf = /\bany\b|\beither\b/i.test(a + ' ' + (ctx.q || ''));
    // host notes such as "I will accept any of 3 correct answers / La Paz, Sucre, Quito"
    let chunks = a.split(/\s\/\s/).map(s => s.trim()).filter(Boolean);
    const tb = chunks.findIndex(c => /^tie\s*break/i.test(c) || /^simon says\b/i.test(c) || /^-{3,}/.test(c) || /^anagrams\b[^/]*:/i.test(c));
    if (tb > 0) chunks = chunks.slice(0, tb); // embedded host notes (tie-breaks, Simon Says, section dividers) are not answer variants
    chunks = chunks.filter(c => !/\b(accept|answers?|acceptable)\b/i.test(c) || chunks.length === 1);
    // ", or" is an Oxford-comma list ("education, employment, or training"), not an alternative
    const alts = chunks.flatMap(c => c.split(/(?<!,)\s+(?:or|OR)\s+|;\s*/));
    const variantsOf = s => {
      const out = new Set([s]);
      const noPar = s.replace(/\([^)]*\)/g, ' ').trim();
      if (noPar) out.add(noPar);
      for (const m of s.matchAll(/\(([^)]*)\)/g)) if (m[1].trim().length > 1) out.add(m[1].trim());
      for (const x of [...out]) {
        if (x.includes('/') && !pair) x.split('/').forEach(y => y.trim() && out.add(y.trim()));
        const dash = x.split(/\s[-–—]{1,3}\s/); if (dash.length > 1) out.add(dash[0].trim());
      }
      return [...out];
    };
    // homophones: "Billed/Build" needs both words
    if (pair) {
      const words = (alts.length > 1 ? alts : alts[0].split('/')).map(x => x.trim()).filter(Boolean);
      const uniq = [...new Map(words.map(w => [norm(w).join(' '), w])).values()];
      if (uniq.length > 1) return { parts: uniq.map(w => [w]), any: false };
      return { parts: [uniq], any: false };
    }
    // lists: "Canada, Mexico, Russia..." needs all (unless the question says any)
    if (alts.length === 1) {
      const items = alts[0].replace(/\([^)]*\)/g, m => m.replace(/,/g, ' ')).split(/,\s*|\s+and\s+(?=[A-Z])/).map(s => s.trim()).filter(Boolean);
      if (items.length >= 3 || (items.length === 2 && /\sand\s/.test(alts[0]) && !alts[0].includes(','))) return { parts: items.map(variantsOf), any: anyOf };
      if (items.length === 2) {
        // "San Jose, California": the first part alone is fine
        return { parts: [[...variantsOf(alts[0]), ...variantsOf(items[0]), ...(anyOf ? variantsOf(items[1]) : [])]], any: false, pairList: items };
      }
    }
    return { parts: [alts.flatMap(variantsOf)], any: false };
  }

  function numberOf(s) {
    const m = String(s).replace(/,/g, '').match(/-?\d+(\.\d+)?/);
    if (!m) return null;
    let v = parseFloat(m[0]);
    const tail = String(s).slice(m.index + m[0].length).trim().toLowerCase();
    if (/^(m\b|million)/.test(tail)) v *= 1e6; else if (/^(k\b|thousand)/.test(tail)) v *= 1e3; else if (/^(b\b|billion)/.test(tail)) v *= 1e9;
    return v;
  }

  function check(input, answer, ctx = {}) {
    const inp = String(input || '').trim();
    if (!inp) return { ok: false, got: 0, need: 1 };
    if (ctx.kind === 'tiebreak') {
      const want = numberOf(answer), got = numberOf(inp);
      if (want != null && got != null) {
        const off = want === 0 ? Math.abs(got) : Math.abs(got - want) / Math.abs(want);
        return { ok: off <= 0.1, tie: true, off, got: off <= 0.1 ? 1 : 0, need: 1 };
      }
    }
    const partialOK = !/acronym|abbreviation/i.test(ctx.cat || '');
    const { parts, any } = parse(answer, ctx);
    // the typed text may name several things: split on commas / "and" / slashes / semicolons
    let pieces = parts.length > 1 ? inp.split(/\s*[,;/&]\s*|\s+and\s+/i).filter(Boolean) : [inp];
    if (pieces.length < parts.length && parts.every(v => !/\s/.test(v[0]))) pieces = inp.split(/[\s,;/&]+/).filter(Boolean);
    // typed the whole answer in one go (e.g. a list without commas)
    const whole = String(answer).split(/\s\/\s/).find(c => !/\baccept/i.test(c)) || '';
    const flat = s => s.replace(/\([^)]*\)/g, ' ').replace(/[,;/]/g, ' ');
    const noOr = s => s.replace(/\bor\b/gi, ' '); // Oxford-comma "or" may be typed or dropped
    if (parts.length > 1 && (matchOne(flat(inp), flat(whole), false) || matchOne(noOr(flat(inp)), noOr(flat(whole)), false)))
      return { ok: true, got: parts.length, need: parts.length };
    if (pieces.length > parts.length + 2) return { ok: false, got: 0, need: parts.length, tooMany: true };
    let got = 0;
    const used = new Set();
    for (const variants of parts) {
      const hit = pieces.findIndex((p, i) => !used.has(i) && variants.some(v => matchOne(p, v, partialOK)));
      if (hit >= 0) { used.add(hit); got++; }
      else if (parts.length > 1 && variants.some(v => matchOne(inp, v, partialOK))) got++;
    }
    const need = any ? 1 : parts.length >= 5 ? parts.length - 1 : parts.length; // long lists: one miss is fine
    // wrong-guess leniency scales with set size: at most 1 wrong on up to 4 parts, 2 on longer
    const maxWrong = parts.length <= 4 ? 1 : 2;
    const wrong = parts.length > 1 && !any
      ? pieces.filter((p, i) => !used.has(i) && !parts.some(variants => variants.some(v => matchOne(p, v, partialOK)))).length
      : 0;
    return { ok: got >= need && wrong <= maxWrong, got: Math.min(got, parts.length), need: parts.length, any, wrong, maxWrong };
  }
  // does the typed text contain one accepted variant? Whole-text match, or every
  // significant word of the variant appears (fuzzily) among the typed words.
  function containsVariant(inp, variant) {
    if (matchOne(inp, variant, true)) return true;
    const A = sig(norm(inp)), B = sig(norm(variant));
    return B.length > 0 && B.every(b => A.some(a => close(a, b, 1)));
  }
  const needMet = (inp, variants) => variants.some(v => containsVariant(inp, v));

  // multi-blank questions: blanks = [{label, need: [[variants...], [variants...]]}]
  // every blank must meet every need group (e.g. coach AND school in one blank)
  function checkBlanks(inputs, blanks) {
    let got = 0;
    blanks.forEach((blank, i) => {
      const inp = String(inputs[i] || '').trim();
      if (inp && blank.need.every(variants => needMet(inp, variants))) got++;
    });
    return { ok: got === blanks.length, got, need: blanks.length };
  }

  // name-N-of-M list questions: list = {need, maxWrong, items: [[variants...], ...]}
  function checkList(input, list) {
    const pieces = String(input || '').split(/\s*[,;/&]\s*|\s+and\s+/i).map(s => s.trim()).filter(Boolean);
    const hit = new Set(); let wrong = 0;
    for (const p of pieces) {
      const i = list.items.findIndex(variants => needMet(p, variants));
      if (i >= 0) hit.add(i); else wrong++;
    }
    return { ok: hit.size >= list.need && wrong <= list.maxWrong, got: hit.size, need: list.need, wrong, maxWrong: list.maxWrong };
  }

  return { check, checkBlanks, checkList, norm, dist };
})();
if (typeof module !== 'undefined') module.exports = Matcher;
