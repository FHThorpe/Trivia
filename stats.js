// Per-question answer stats, shared by everyone who plays.
// Each answer is posted to a Google Form (Question, Correct, Attempt); totals are read back from its response Sheet.
// config.json: "statsForm":  pre-filled link of a form with three short-answer questions: Question = test, Correct = 0, Attempt = 1
//              "statsSheet": link to the responses Sheet, shared as "Anyone with the link can view"
// An "I was right" override posts Correct = 1, Attempt = 0, so it adds a correct answer without adding a try.
const Stats = (() => {
  let form = null, sheet = null, gid = '';
  const tally = new Map(); // id -> {n: tries, c: correct}

  function configure(c) {
    const fm = String(c.statsForm || '').match(/forms\/d\/e\/([\w-]+)\/viewform\?(.*)$/);
    if (fm) {
      const e = Object.fromEntries([...fm[2].matchAll(/entry\.(\d+)=([^&]*)/g)].map(m => [decodeURIComponent(m[2]).trim().toLowerCase(), m[1]]));
      if (e.test && e['0'] && e['1']) form = { id: fm[1], q: e.test, c: e['0'], a: e['1'] };
    }
    const sm = String(c.statsSheet || '').match(/spreadsheets\/d\/([\w-]+)/);
    if (sm) { sheet = sm[1]; gid = (String(c.statsSheet).match(/gid=(\d+)/) || [])[1] || ''; }
  }

  function jsonp(url) {
    return new Promise((res, rej) => {
      const cb = 'stcb' + Math.random().toString(36).slice(2);
      const el = document.createElement('script');
      const done = () => { clearTimeout(t); delete window[cb]; el.remove(); };
      const t = setTimeout(() => { done(); rej(new Error('timeout')); }, 12000);
      window[cb] = d => { done(); res(d); };
      el.onerror = () => { done(); rej(new Error('blocked')); };
      el.src = url.replace('RESPONSE_HANDLER', cb);
      document.head.appendChild(el);
    });
  }
  const gv = q => jsonp(`https://docs.google.com/spreadsheets/d/${sheet}/gviz/tq?tqx=responseHandler:RESPONSE_HANDLER${gid ? '&gid=' + gid : ''}&tq=${encodeURIComponent(q)}`);
  const num = v => { const x = parseFloat(v); return Number.isFinite(x) ? x : 0; };
  const add = (id, n, c) => { const t = tally.get(id) || { n: 0, c: 0 }; t.n += n; t.c += c; tally.set(id, t); };

  // columns: A Timestamp, B Question, C Correct, D Attempt
  async function load() {
    if (!sheet) return false;
    let d = await gv('select B, sum(C), sum(D) group by B');
    if (d.status === 'error') { // numbers stored as text: add them up here instead
      d = await gv('select B, C, D');
      if (d.status === 'error') throw new Error('sheet error');
      for (const r of d.table.rows || []) { const c = r.c || []; if (c[1]?.v != null) add(String(c[1].v).trim(), num(c[3]?.v), num(c[2]?.v)); }
      return true;
    }
    for (const r of d.table.rows || []) { const c = r.c || []; if (c[0]?.v != null) add(String(c[0].v).trim(), num(c[2]?.v), num(c[1]?.v)); }
    return true;
  }

  function record(id, correct, attempt = 1) {
    add(id, attempt, correct ? 1 : 0);
    if (!form) return;
    const data = new URLSearchParams();
    data.append(`entry.${form.q}`, id);
    data.append(`entry.${form.c}`, correct ? '1' : '0');
    data.append(`entry.${form.a}`, String(attempt));
    fetch(`https://docs.google.com/forms/d/e/${form.id}/formResponse`, { method: 'POST', mode: 'no-cors', body: data }).catch(() => {});
  }

  const get = id => tally.get(id) || { n: 0, c: 0 };
  return { configure, load, record, get, get ready() { return !!(form && sheet); }, get readable() { return !!sheet; } };
})();
if (typeof module !== 'undefined') module.exports = Stats;
