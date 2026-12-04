// Distinct — صوت المدرس: قراءة جواب المدرس صوتيًا عبر نطق المتصفح (Web Speech API)
// مجاني بالكامل: لا خادم ولا خدمة مدفوعة، الصوت من جهاز الطالب نفسه.
// لجعلها ميزة PRO لاحقًا: غيّر VOICE_ACCESS إلى 'pro' واربط الفحص بخطة المستخدم.
export const VOICE_ACCESS = 'free'; // 'free' | 'pro'

const state = { voice: null, speakingFor: null };

export function voiceSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

function pickArabicVoice() {
  const vs = window.speechSynthesis.getVoices();
  if (!vs.length) return null;
  // فضّل صوتًا عربيًا فصيحًا، ثم أي صوت عربي
  return vs.find(v => /^ar[-_]/i.test(v.lang) && /arabic|ar[-_]sa/i.test(v.lang + v.name))
      || vs.find(v => /^ar[-_]/i.test(v.lang))
      || null;
}

export function voiceInfo() {
  if (!voiceSupported()) return { ok: false, reason: 'unsupported' };
  const v = state.voice || pickArabicVoice();
  if (v) { state.voice = v; return { ok: true, arabic: true, name: v.name }; }
  return { ok: true, arabic: false, name: null };
}

if (voiceSupported()) {
  window.speechSynthesis.onvoiceschanged = () => { state.voice = pickArabicVoice(); };
}

export function stopVoice() {
  if (voiceSupported()) window.speechSynthesis.cancel();
  state.speakingFor = null;
}

// يضيف زر «استمع»/«إيقاف» إلى رسالة المدرس. el: عنصر الرسالة، text: نص الجواب
export function attachVoiceButton(el, text) {
  if (!voiceSupported() || VOICE_ACCESS === 'pro') return; // pro: لا زر حتى يُربط بالاشتراك
  const info = voiceInfo();
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'chip';
  btn.style.cssText = 'margin-top:8px;display:inline-flex;align-items:center;gap:6px;cursor:pointer';
  const label = () => { btn.innerHTML = ''; btn.appendChild(Object.assign(document.createElement('i'), {}));
    btn.firstChild.setAttribute('data-lucide', state.speakingFor === btn ? 'square' : 'volume-2');
    btn.appendChild(document.createTextNode(state.speakingFor === btn ? ' إيقاف' : ' استمع')); };
  label();
  if (window.lucide) window.lucide.createIcons({ attrs: {}, nameAttr: 'data-lucide', root: btn });
  btn.addEventListener('click', () => {
    if (state.speakingFor === btn) { stopVoice(); label(); if (window.lucide) window.lucide.createIcons({ root: btn }); return; }
    stopVoice();
    const u = new SpeechSynthesisUtterance(text);
    const v = state.voice || pickArabicVoice();
    if (v) { u.voice = v; u.lang = v.lang; } else { u.lang = 'ar-SA'; }
    u.rate = 0.95;
    state.speakingFor = btn;
    u.onend = u.onerror = () => { if (state.speakingFor === btn) { state.speakingFor = null; label(); if (window.lucide) window.lucide.createIcons({ root: btn }); } };
    window.speechSynthesis.speak(u);
    label(); if (window.lucide) window.lucide.createIcons({ root: btn });
    if (!info.arabic) {
      const note = document.createElement('div');
      note.className = 'muted';
      note.style.cssText = 'font-size:.8rem;margin-top:4px';
      note.textContent = 'جهازك لا يحمل صوتًا عربيًا، فقد يكون النطق غير دقيق.';
      btn.after(note);
    }
  });
  el.appendChild(btn);
}
