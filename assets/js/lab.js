// المختبر (المرحلة G): منطق خالص. التشغيل نفسه يجري في iframe معزول (sandbox بلا allow-same-origin) داخل lab.html.
export const LAB_KEY = 'nabiq.lab';

const EXPLAIN = {
  SyntaxError: 'خطأ في كتابة الكود نفسه (قواعد اللغة). افحص الأقواس والنقطتين : وعلامات الاقتباس في السطر المذكور أو الذي قبله.',
  IndentationError: 'مشكلة في المسافات البادئة. في بايثون تحدد المسافات أي سطور تتبع الدالة أو الحلقة أو الشرط. استخدم 4 مسافات بشكل ثابت.',
  TabError: 'خلطت بين مسافات وعلامات Tab. استخدم المسافات فقط.',
  NameError: 'استخدمت اسمًا غير معرّف. تأكد من كتابة اسم المتغير أو الدالة بشكل مطابق وأنك عرّفته قبل استخدامه.',
  TypeError: 'استخدمت قيمة من نوع لا يناسب العملية، مثل جمع نص مع رقم أو استدعاء دالة بعدد أخطاء من المعاملات. افحص أنواع القيم.',
  ValueError: 'القيمة من النوع الصحيح لكنها غير مقبولة، مثل تحويل نص غير رقمي إلى int.',
  ZeroDivisionError: 'قسمت على صفر. افحص المقام قبل القسمة.',
  IndexError: 'طلبت عنصرًا برقم خارج حدود القائمة. تذكّر أن الترقيم يبدأ من 0 وآخر رقم هو len(xs) - 1.',
  KeyError: 'طلبت مفتاحًا غير موجود في القاموس. استخدم d.get(key) أو افحص وجود المفتاح بـ in.',
  AttributeError: 'استدعيت خاصية أو دالة غير موجودة على هذا النوع من القيم. افحص النوع واسم الدالة.',
  ModuleNotFoundError: 'المكتبة غير متاحة في هذا المختبر. المتاح المكتبة القياسية لبايثون.',
  ImportError: 'تعذّر الاستيراد. المتاح في المختبر المكتبة القياسية فقط.',
  RecursionError: 'استدعاء ذاتي بلا نهاية. تأكد من وجود حالة أساسية توقف الاستدعاء.',
  EOFError: 'الكود يطلب قراءة مدخل بـ input() لكن لا يوجد مدخل متاح.',
  TimeoutError: 'انتهت مهلة التشغيل (8 ثوانٍ). غالبًا حلقة لا تنتهي، افحص شرط التوقف.',
};

// يحلل نص الخطأ (traceback) ويعيد {type, message, line, explain}
export function explainError(text) {
  const s = String(text || '').trim();
  if (!s) return null;
  const lines = s.split('\n').map(l => l.trimEnd()).filter(Boolean);
  const last = [...lines].reverse().find(l => /^[A-Za-z_][A-Za-z0-9_.]*(Error|Exception|Exit|Interrupt)?\b.*:|^[A-Za-z_]+(Error|Exception)$/.test(l)) || lines[lines.length - 1];
  const m = last.match(/^([A-Za-z_][A-Za-z0-9_.]*)(?::\s*(.*))?$/);
  const type = m ? m[1].split('.').pop() : 'Error';
  const lineHits = [...s.matchAll(/File "<(?:exec|string)>", line (\d+)/g)];
  const line = lineHits.length ? +lineHits[lineHits.length - 1][1] : null;
  return { type, message: m?.[2] || '', line, explain: EXPLAIN[type] || 'حدث خطأ أثناء التشغيل. اقرأ آخر سطر في رسالة الخطأ: يذكر نوع الخطأ وسببه.' };
}

export const norm = s => String(s ?? '').replace(/\r/g, '').split('\n').map(l => l.trimEnd()).join('\n').trim();

// تقييم نتائج الاختبارات: results = [{ok, stdout, error}] بنفس ترتيب tests
export function judge(tests, results) {
  const rows = tests.map((t, i) => {
    const r = results[i] || { ok: false, stdout: '', error: 'لم يُشغَّل' };
    const got = norm(r.stdout), want = norm(t.expect);
    return { pass: r.ok && got === want, want, got, error: r.ok ? '' : r.error, shownInput: t.append || (t.stdin ? 'مدخل: ' + t.stdin.join(' ، ') : '') };
  });
  return { passed: rows.filter(r => r.pass).length, total: rows.length, ok: rows.length > 0 && rows.every(r => r.pass), rows };
}

export function loadLab() { try { return JSON.parse(localStorage.getItem(LAB_KEY)) || {}; } catch { return {}; } }
export function recordLab(id, ok) {
  const all = loadLab(), e = all[id] || { attempts: 0, solved: false, failed: 0 };
  e.attempts++; if (!ok) e.failed++; if (ok && !e.solved) { e.solved = true; e.solvedAt = new Date().toISOString(); }
  e.lastAt = new Date().toISOString(); all[id] = e;
  try { localStorage.setItem(LAB_KEY, JSON.stringify(all)); } catch {}
  return e;
}
export const canShowSolution = e => !!e && (e.failed || 0) >= 3;
