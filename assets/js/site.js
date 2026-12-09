// lukebriscoe.com: theme toggle, scroll reveal, reading progress and blog search/filters.
// The theme itself is set before first paint by the inline snippet in _includes/head.html.
(() => {
  const root = document.documentElement;
  root.classList.remove('no-js');

  /* ---------- Theme toggle ---------- */
  const btn = document.getElementById('theme');
  function setTheme(t, save) {
    root.setAttribute('data-theme', t);
    if (btn) btn.setAttribute('aria-label', t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    if (save) { try { localStorage.setItem('theme', t); } catch (e) {} }
  }
  setTheme(root.getAttribute('data-theme') || 'light', false);
  if (btn) btn.addEventListener('click', () => setTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark', true));
  // Keep following the system until the visitor picks a theme themselves
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => {
    let saved = null; try { saved = localStorage.getItem('theme'); } catch (_) {}
    if (!saved) setTheme(e.matches ? 'dark' : 'light', false);
  });

  /* ---------- Email links ---------- */
  // The address is only ever split across data attributes in the HTML; build the mailto when clicked.
  document.addEventListener('click', e => {
    const a = e.target.closest('a[data-mail-user]'); if (!a) return;
    e.preventDefault();
    const s = a.dataset.mailSubject ? '?subject=' + encodeURIComponent(a.dataset.mailSubject) : '';
    location.href = 'mailto:' + a.dataset.mailUser + '@' + a.dataset.mailDomain + s;
  });

  /* ---------- Reveal on scroll ---------- */
  const els = document.querySelectorAll('.rv');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { threshold: .12 });
    els.forEach(el => io.observe(el));
  } else els.forEach(el => el.classList.add('in'));

  /* ---------- Reading progress (posts) ---------- */
  const bar = document.getElementById('progress'), prose = document.querySelector('.prose');
  if (bar && prose) {
    const upd = () => {
      const r = prose.getBoundingClientRect(), total = r.height - innerHeight * .6;
      const done = total > 0 ? Math.min(1, Math.max(0, (-r.top + innerHeight * .3) / total)) : 1;
      bar.style.transform = `scaleX(${done})`;
    };
    addEventListener('scroll', upd, { passive: true }); addEventListener('resize', upd); upd();
  }

  /* ---------- Blog index: search + topic filters ---------- */
  const list = document.getElementById('post-list');
  if (list) {
    const q = document.getElementById('q'), filters = document.getElementById('filters');
    const count = document.getElementById('count'), empty = document.getElementById('empty');
    const items = [...list.querySelectorAll('li')].map(li => ({
      li, year: li.closest('.year'), titleEl: li.querySelector('.tt'),
      title: li.querySelector('.tt').textContent, tags: (li.dataset.tags || '').split('|').filter(Boolean)
    }));
    // Topic buttons: every tag in use, most-used first
    const tally = {};
    items.forEach(i => i.tags.forEach(t => { tally[t] = (tally[t] || 0) + 1; }));
    const topics = Object.keys(tally).sort((a, b) => tally[b] - tally[a] || a.localeCompare(b));
    let topic = new URLSearchParams(location.search).get('tag');
    if (!tally[topic]) topic = 'All';
    filters.innerHTML = ['All', ...topics].map(t =>
      `<button class="filter" type="button" data-t="${t}" aria-pressed="${t === topic}">${t}</button>`).join('');

    const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    function render() {
      const term = q.value.trim().toLowerCase();
      let shown = 0;
      items.forEach(i => {
        const ok = (topic === 'All' || i.tags.includes(topic)) && (!term || i.title.toLowerCase().includes(term));
        i.li.hidden = !ok; if (ok) shown++;
        const at = term ? i.title.toLowerCase().indexOf(term) : -1;
        i.titleEl.innerHTML = at < 0 ? esc(i.title)
          : esc(i.title.slice(0, at)) + '<mark>' + esc(i.title.slice(at, at + term.length)) + '</mark>' + esc(i.title.slice(at + term.length));
      });
      list.querySelectorAll('.year').forEach(y => { y.hidden = !y.querySelector('li:not([hidden])'); });
      count.textContent = (term || topic !== 'All') ? `${shown} of ${items.length} posts` : '';
      empty.hidden = shown > 0;
      const url = new URL(location.href);
      if (topic === 'All') url.searchParams.delete('tag'); else url.searchParams.set('tag', topic);
      history.replaceState(null, '', url);
    }
    filters.addEventListener('click', e => {
      const b = e.target.closest('.filter'); if (!b) return;
      topic = b.dataset.t;
      filters.querySelectorAll('.filter').forEach(x => x.setAttribute('aria-pressed', x === b));
      render();
    });
    q.addEventListener('input', render);
    document.getElementById('reset').addEventListener('click', e => {
      e.preventDefault(); q.value = ''; topic = 'All';
      filters.querySelectorAll('.filter').forEach(x => x.setAttribute('aria-pressed', x.dataset.t === 'All'));
      render();
    });
    addEventListener('keydown', e => {
      if (e.key === '/' && document.activeElement !== q && !e.target.closest('input,textarea')) { e.preventDefault(); q.focus(); }
    });
    render();
  }
})();
