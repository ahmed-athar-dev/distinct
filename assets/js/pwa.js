// تثبيت التطبيق ومؤشر العمل دون اتصال. لا إشعارات ولا تتبع.
let deferred = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; addEventListener('load', () => {}); document.dispatchEvent(new Event('distinct:installable')); });
addEventListener('appinstalled', () => { deferred = null; try { localStorage.setItem('distinct.installed', '1'); } catch {} document.dispatchEvent(new Event('distinct:installed')); });
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
export const canInstall = () => !standalone() && (!!deferred || isIOS());
// host: عنصر يستقبل بطاقة التثبيت؛ compact يخفي الشرح الطويل ويسمح بالإغلاق
export function mountInstall(host, { compact = false } = {}) {
  if (!host) return;
  const KEY = 'distinct.installDismissed';
  const render = () => {
    if (!canInstall()) { host.innerHTML = ''; return; }
    if (compact) { try { if (localStorage.getItem(KEY)) { host.innerHTML = ''; return; } } catch {} }
    const ios = isIOS() && !deferred;
    host.innerHTML = `<div class="card" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><div style="flex:1;min-width:200px"><strong><i data-lucide="download"></i> ثبّت Distinct على هاتفك</strong><div class="muted small" style="margin-top:4px">${ios ? 'في سفاري: اضغط زر المشاركة ثم «إضافة إلى الشاشة الرئيسية». يفتح كتطبيق ويعمل بلا اتصال بعد زيارتك الأولى.' : 'يفتح كتطبيق بأيقونة على شاشتك ويعمل بلا اتصال بعد زيارتك الأولى. مجاني ولا يطلب أي صلاحيات.'}</div></div>${ios ? '' : '<button class="btn sm" id="pwa-go" type="button">تثبيت</button>'}${compact ? '<button class="btn sm ghost" id="pwa-x" type="button" aria-label="إخفاء">لاحقًا</button>' : ''}</div>`;
    host.querySelector('#pwa-go')?.addEventListener('click', async () => { if (!deferred) return; deferred.prompt(); try { await deferred.userChoice; } catch {} deferred = null; render(); });
    host.querySelector('#pwa-x')?.addEventListener('click', () => { try { localStorage.setItem(KEY, '1'); } catch {} host.innerHTML = ''; });
    if (window.lucide) window.lucide.createIcons();
  };
  document.addEventListener('distinct:installable', render); document.addEventListener('distinct:installed', render);
  render();
}
// مؤشر بلا اتصال: شريط صغير يظهر فقط عند انقطاع الشبكة
function offlinePill() {
  let el = null, t = 0;
  const show = (txt, tone) => { if (!el) { el = document.createElement('div'); el.setAttribute('role', 'status'); el.style.cssText = 'position:fixed;inset-inline:12px;bottom:78px;z-index:9000;max-width:420px;margin:0 auto;padding:10px 14px;border-radius:12px;font-size:14px;font-weight:700;text-align:center;box-shadow:0 6px 20px rgba(0,0,0,.25);color:#fff'; document.body.appendChild(el); } clearTimeout(t); el.style.background = tone; el.textContent = txt; el.style.display = ''; };
  const off = () => show('أنت بلا اتصال. ما زلت تتصفح ما تم حفظه على جهازك، وتقدّمك يُحفظ ويُزامَن عند عودة الإنترنت.', '#b45309');
  const on = () => { show('عاد الاتصال', '#0f766e'); t = setTimeout(() => { if (el) el.style.display = 'none'; }, 2500); };
  addEventListener('offline', off); addEventListener('online', on);
  if (!navigator.onLine) off();
}
if (typeof document !== 'undefined') { if (document.body) offlinePill(); else addEventListener('DOMContentLoaded', offlinePill); }
