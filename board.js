// Survival leaderboard: scores are posted to a Google Form, and read back from the form's response
// Sheet through the Google Visualization API (JSONP, so it works on any static host such as GitHub Pages).
// config.json: "leaderboardForm": pre-filled link of a form with two short-answer questions (Name = test, Streak = 1)
//              "leaderboardSheet": link to the responses Sheet, shared as "Anyone with the link can view"
const Board = (() => {
  let form = null, sheet = null;

  // ---- name filter: swearing is fine; slurs, hate and sexual-violence terms are not ----
  const ROOTS = ['nigg', 'faggot', 'fagot', 'kike', 'chink', 'wetback', 'raghead', 'towelhead', 'sandnig', 'tranny', 'trannie',
    'retard', 'hitler', 'nazi', 'siegheil', 'heilhit', 'whitepower', 'whitepride', 'kkk', 'klux', '1488', 'gaschamber', 'holohoax',
    'rapist', 'pedophil', 'paedophil', 'molest', 'childporn'];
  const WORDS = ['fag', 'fags', 'coon', 'coons', 'spic', 'spick', 'spics', 'gook', 'gooks', 'paki', 'pakis', 'beaner', 'beaners', 'dyke',
    'dykes', 'rape', 'raped', 'kys', 'nig', 'nigs', 'jap', 'japs', 'chinks', 'wop', 'gyp', 'gypped', 'heil', 'negro', 'mongoloid'];
  const LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', '$': 's', '!': 'i', '|': 'i', '+': 't', '6': 'g', '9': 'g' };
  const flat = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[01345679@$!|+8]/g, c => LEET[c] || c);
  function nameProblem(raw) {
    const name = String(raw || '').trim();
    if (name.length < 2) return 'Use at least 2 characters.';
    if (name.length > 20) return 'Keep it to 20 characters or fewer.';
    if (/https?:|www\.|\.(com|net|org|io)\b/i.test(name)) return 'No links, please.';
    const f = flat(name);
    const letters = f.replace(/[^a-z]/g, ''), squashed = letters.replace(/(.)\1+/g, '$1');
    const plain = name.toLowerCase().replace(/[^a-z0-9]/g, '');
    const sq = r => r.replace(/(.)\1+/g, '$1');
    if (ROOTS.some(r => plain.includes(r) || letters.includes(r) || (sq(r).length >= 5 && squashed.includes(sq(r))))) return 'Pick a different name.';
    const words = f.split(/[^a-z]+/).filter(Boolean);
    if (words.some(w => WORDS.includes(w) || WORDS.includes(w.replace(/(.)\1+/g, '$1')))) return 'Pick a different name.';
    return '';
  }

  function configure(c) {
    const fm = String(c.leaderboardForm || '').match(/forms\/d\/e\/([\w-]+)\/viewform\?(.*)$/);
    if (fm) {
      const entries = [...fm[2].matchAll(/entry\.(\d+)=([^&]*)/g)].map(m => [m[1], decodeURIComponent(m[2].replace(/\+/g, ' '))]);
      const streak = entries.find(([, v]) => /^\d+$/.test(v)), name = entries.find(e => e !== streak);
      if (streak && name) form = { id: fm[1], name: name[0], streak: streak[0] };
    }
    const sm = String(c.leaderboardSheet || '').match(/spreadsheets\/d\/([\w-]+)/);
    if (sm) sheet = sm[1];
  }

  function post(name, streak) {
    if (!form) return Promise.reject(new Error('no form'));
    const data = new URLSearchParams();
    data.append(`entry.${form.name}`, name);
    data.append(`entry.${form.streak}`, String(streak));
    return fetch(`https://docs.google.com/forms/d/e/${form.id}/formResponse`, { method: 'POST', mode: 'no-cors', body: data });
  }

  function jsonp(url) {
    return new Promise((res, rej) => {
      const cb = 'gvcb' + Math.random().toString(36).slice(2);
      const el = document.createElement('script');
      const done = () => { clearTimeout(t); delete window[cb]; el.remove(); };
      const t = setTimeout(() => { done(); rej(new Error('timeout')); }, 9000);
      window[cb] = d => { done(); res(d); };
      el.onerror = () => { done(); rej(new Error('blocked')); };
      el.src = url.replace('RESPONSE_HANDLER', cb);
      document.head.appendChild(el);
    });
  }

  // best streak per name, offensive names dropped, top n
  async function top(n = 10) {
    if (!sheet) throw new Error('no sheet');
    const q = 'select A, B, C'; // sort here: the Streak column may be stored as text, which sorts 10 before 9
    const d = await jsonp(`https://docs.google.com/spreadsheets/d/${sheet}/gviz/tq?tqx=responseHandler:RESPONSE_HANDLER&tq=${encodeURIComponent(q)}`);
    if (d.status === 'error') throw new Error('sheet error');
    const rows = (d.table.rows || []).map(r => r.c || []).map(c => ({ c, name: String(c[1]?.v ?? '').trim(), streak: parseInt(c[2]?.v, 10) }))
      .filter(r => r.name && Number.isFinite(r.streak) && r.streak >= 1 && r.streak <= 5000 && !nameProblem(r.name))
      .sort((a, b) => b.streak - a.streak);
    const seen = new Set(), out = [];
    for (const { c, name, streak } of rows) {
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ name, streak, when: String(c[0]?.f || '').split(' ')[0] });
      if (out.length >= n) break;
    }
    return out;
  }

  return { configure, post, top, nameProblem, get ready() { return !!(form && sheet); } };
})();
if (typeof module !== 'undefined') module.exports = Board;
