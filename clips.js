// Finds 30-second preview clips for songs through the iTunes Search API (JSONP, no key needed).
// Works on a normal web host (e.g. GitHub Pages). Pages that block outside scripts get Clips.available === false.
const Clips = (() => {
  let available = null; // null = not known yet
  const mem = new Map();
  let chain = Promise.resolve(), last = 0;
  const LS = 'ft-clip-v1:';
  const BAD = /karaoke|tribute|instrumental|made famous|in the style of|cover version|lullaby|8-bit|piano version/i;

  const termOf = s => s.search || [s.title, (s.artists || [])[0]].filter(Boolean).join(' ');
  const keyOf = s => (s.itunes ? 'id' + s.itunes : termOf(s).toLowerCase());

  function jsonp(url) {
    return new Promise((res, rej) => {
      const cb = 'itcb' + Math.random().toString(36).slice(2);
      const el = document.createElement('script');
      const done = () => { clearTimeout(t); delete window[cb]; el.remove(); };
      const t = setTimeout(() => { done(); rej(new Error('timeout')); }, 9000);
      window[cb] = d => { done(); res(d); };
      el.onerror = () => { done(); rej(new Error('blocked')); };
      el.src = url + (url.includes('?') ? '&' : '?') + 'callback=' + cb;
      document.head.appendChild(el);
    });
  }
  // keep requests at least 350 ms apart (Apple allows roughly 20 a minute per visitor, bursts are fine)
  function queue(fn) {
    const run = chain.then(async () => {
      const wait = Math.max(0, last + 350 - Date.now());
      if (wait) await new Promise(r => setTimeout(r, wait));
      last = Date.now();
      return fn();
    });
    chain = run.catch(() => {});
    return run;
  }
  const clean = t => String(t || '').replace(/\s*[([].*?(remaster|version|edit|mix|feat|ft\.|live|mono|stereo|from).*?[)\]]/gi, '').trim();
  function score(r, s) {
    let sc = 0;
    const titles = [s.title, ...(s.alt_titles || [])];
    if (titles.some(t => Matcher.check(clean(r.trackName), t, { literal: true }).ok || Matcher.check(t, clean(r.trackName), { literal: true }).ok)) sc += 3;
    const an = (r.artistName || '').toLowerCase();
    if ((s.artists || []).some(a => an.includes(a.toLowerCase()) || Matcher.check(r.artistName, a, { literal: true }).ok)) sc += 3;
    if (BAD.test(`${r.trackName} ${r.artistName} ${r.collectionName}`)) sc -= 4;
    return sc;
  }
  function find(s) {
    const k = keyOf(s);
    if (mem.has(k)) return mem.get(k);
    try {
      const c = JSON.parse(localStorage.getItem(LS + k) || 'null');
      if (c && Date.now() - c.t < 7 * 864e5) { const p = Promise.resolve(c.v); mem.set(k, p); return p; }
    } catch (e) {}
    const p = queue(async () => {
      const url = s.itunes
        ? `https://itunes.apple.com/lookup?id=${encodeURIComponent(s.itunes)}&entity=song`
        : `https://itunes.apple.com/search?media=music&entity=song&limit=15&term=${encodeURIComponent(termOf(s))}`;
      const d = await jsonp(url);
      available = true;
      const rs = (d.results || []).filter(r => r.previewUrl);
      if (!rs.length) return null;
      const ranked = rs.map((r, i) => [score(r, s) - i * 0.01, r]).sort((a, b) => b[0] - a[0]);
      const [sc, best] = s.itunes ? [9, rs[0]] : ranked[0];
      const v = { url: best.previewUrl, link: best.trackViewUrl, track: best.trackName, artist: best.artistName, id: best.trackId, sure: sc >= (s.ask === 'show' ? 0 : 5.9) };
      try { localStorage.setItem(LS + k, JSON.stringify({ t: Date.now(), v })); } catch (e) {}
      return v;
    }).catch(e => { if (available !== true) available = false; mem.delete(k); throw e; });
    mem.set(k, p);
    return p;
  }
  function probe() {
    return queue(() => jsonp('https://itunes.apple.com/search?media=music&entity=song&limit=1&term=beatles'))
      .then(() => (available = true), () => (available = false));
  }
  return { find, probe, get available() { return available; } };
})();
