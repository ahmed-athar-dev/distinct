// اختيار الدولة (فلسطين افتراضيًا / مصر / الأردن): يُحفظ على جهاز المستخدم، ويبدّل ملفات البيانات والمظهر.
import { getCountry, setCountry, COUNTRY_KEY } from './data.js';

export const COUNTRIES = [
  { id: 'ps', flag: '🇵🇸', name: 'فلسطين', sub: 'المنهاج الفلسطيني' },
  { id: 'jo', flag: '🇯🇴', name: 'الأردن', sub: 'التوجيهي الأردني (الصفان 11 و12)' },
  { id: 'eg', flag: '🇪🇬', name: 'مصر', sub: 'الثانوية العامة والبكالوريا المصرية' },
];
export function applyCountry() { document.documentElement.dataset.country = getCountry(); }
applyCountry();

export function switchCountry(c) {
  if (c === getCountry()) return;
  setCountry(c);
  // الملف التعليمي المحفوظ لدولة أخرى لا يُحذف؛ الصفحة الرئيسية تتجاهل مرحلة لا توجد في بيانات الدولة الحالية.
  location.href = new URL('index.html', location.href).href;
}

// أزرار تبديل الدولة داخل عنصر
export function mountCountrySwitch(el) {
  if (!el) return;
  const cur = getCountry();
  el.innerHTML = COUNTRIES.map(c => `<button type="button" class="btn sm ${c.id === cur ? '' : 'ghost'}" data-country-pick="${c.id}" aria-pressed="${c.id === cur}">${c.flag} ${c.name}</button>`).join('');
  el.querySelectorAll('[data-country-pick]').forEach(b => b.addEventListener('click', () => switchCountry(b.dataset.countryPick)));
}

// أول زيارة (زائر جديد تمامًا: لا اختيار سابق ولا ملف تعليمي ولا نتائج): نافذة اختيار. المستخدمون الحاليون لا يرون شيئًا ويبقون على فلسطين.
export function maybeAskCountry() {
  let isNew = false;
  try { isNew = localStorage.getItem(COUNTRY_KEY) === null && !localStorage.getItem('nabiq.profile') && !localStorage.getItem('nabiq.results') && !localStorage.getItem('nabiq.activity'); } catch {}
  if (!isNew || document.getElementById('country-ask')) return;
  const d = document.createElement('div'); d.id = 'country-ask';
  d.style.cssText = 'position:fixed;inset:0;z-index:9990;background:rgba(2,6,23,.72);display:flex;align-items:center;justify-content:center;padding:16px';
  d.innerHTML = `<div class="card" role="dialog" aria-modal="true" aria-label="اختر دولتك" style="max-width:420px;width:100%;background:var(--surface-solid)">
    <h2 style="font-size:20px;margin-bottom:6px">اختر دولتك</h2>
    <p class="muted small" style="margin-bottom:14px">يظهر لك منهاج دولتك. يمكنك التبديل لاحقًا من الصفحة الرئيسية.</p>
    ${COUNTRIES.map(c => `<button type="button" class="btn" data-ask="${c.id}" style="width:100%;margin-bottom:8px;justify-content:flex-start"><span style="text-align:start"><strong>${c.flag} ${c.name}</strong><br><span class="small" style="opacity:.85">${c.sub}</span></span></button>`).join('')}
  </div>`;
  d.querySelectorAll('[data-ask]').forEach(b => b.addEventListener('click', () => {
    const c = b.dataset.ask; setCountry(c); d.remove(); applyCountry();
    if (c !== 'ps') location.href = new URL('index.html', location.href).href; else location.reload();
  }));
  document.body.appendChild(d);
}
