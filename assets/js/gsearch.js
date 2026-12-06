// بحث شامل في كل المنصة: زر في الشريط العلوي يفتح نافذة بحث على كل الصفحات (دروس، مواد، اختبارات، امتحانات، فيديوهات، مصادر)
const esc = x => String(x ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let box = null, timer = null, filter = 'all';
export async function openSearch(initial = '') {
  const S = await import('./search.js');
  if (!box) {
    box = document.createElement('div');
    box.className = 'gs-wrap'; box.hidden = true;
    box.innerHTML = `<div class="gs-card" role="dialog" aria-label="بحث في المنصة">
      <div class="gs-bar"><input id="gs-q" type="search" placeholder="ابحث في الدروس والمواد والاختبارات والامتحانات…" autocomplete="off" enterkeyhint="search"><button type="button" class="icon-btn" id="gs-x" aria-label="إغلاق"><i data-lucide="x"></i></button></div>
      <div class="gs-chips" id="gs-chips">${S.SEARCH_FILTERS.map(([k, t]) => `<button type="button" class="chip${k === 'all' ? ' info' : ''}" data-f="${k}">${t}</button>`).join('')}</div>
      <div class="gs-res" id="gs-res"><p class="muted small" style="padding:8px">اكتب كلمة للبحث في كل المراحل والمواد.</p></div></div>`;
    document.body.appendChild(box);
    const q = box.querySelector('#gs-q'), res = box.querySelector('#gs-res');
    const run = async () => {
      const v = q.value.trim();
      if (!v) { res.innerHTML = '<p class="muted small" style="padding:8px">اكتب كلمة للبحث في كل المراحل والمواد.</p>'; return; }
      res.innerHTML = await S.renderResults(v, filter);
      window.lucide?.createIcons?.();
    };
    q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 180); });
    box.querySelector('#gs-chips').addEventListener('click', e => {
      const b = e.target.closest('[data-f]'); if (!b) return; filter = b.dataset.f;
      box.querySelectorAll('#gs-chips .chip').forEach(c => c.classList.toggle('info', c === b)); run();
    });
    const close = () => { box.hidden = true; document.body.style.overflow = ''; };
    box.querySelector('#gs-x').addEventListener('click', close);
    box.addEventListener('click', e => { if (e.target === box) close(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) close(); });
  }
  box.hidden = false; document.body.style.overflow = 'hidden';
  const q = box.querySelector('#gs-q'); if (initial) { q.value = initial; q.dispatchEvent(new Event('input')); }
  q.focus();
  window.lucide?.createIcons?.();
}
export function mountGlobalSearch(btn) {
  btn?.addEventListener('click', () => openSearch());
  document.addEventListener('keydown', e => {
    const t = e.target, typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) { e.preventDefault(); openSearch(); }
  });
}
