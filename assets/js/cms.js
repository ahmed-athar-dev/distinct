// أدوات إدارة المحتوى (قراءة وتحقق وتصدير فقط). لا تكتب على الموقع ولا تلمس بيانات الطلاب (nabiq.*).
// الاستيراد هنا تحقق ودمج في نسخة جديدة للتنزيل؛ النشر الفعلي يتم بتحديث ملفات المستودع.

const ID_RE = /^[a-z0-9-]+$/;

export function flatten(cur) {
  const subjects = [];
  for (const st of cur.stages || []) for (const tr of st.tracks || []) for (const s of tr.subjects || []) {
    const topics = s.topics || [];
    const lessons = topics.flatMap(t => (t.lessons || []).map(l => ({ ...l, topicId: t.id, topicName: t.name })));
    subjects.push({ id: s.id, name: s.name, stage: st.name || st.id, topics, lessons });
  }
  return subjects;
}

// حالة المادة تُحسب من المحتوى الفعلي فقط. لا تُعلن «مكتملة» تلقائيًا لأن اكتمال المنهاج لا يُقاس آليًا.
export function subjectStatus(lessonCount) {
  return lessonCount === 0 ? 'فارغة' : 'محتوى جزئي';
}

export function contentStats(cur, quizzes, resources) {
  const subs = flatten(cur);
  const qz = quizzes.quizzes || [];
  const lessons = subs.flatMap(s => s.lessons);
  const per = subs.map(s => ({
    id: s.id, name: s.name, stage: s.stage, track: s.track, topics: s.topics.length, lessons: s.lessons.length,
    quizzes: qz.filter(z => z.subjectId === s.id).length,
    unreviewed: s.lessons.filter(l => l.reviewStatus === 'original-intro').length,
    status: subjectStatus(s.lessons.length),
  }));
  return {
    subjects: subs.length,
    populated: per.filter(p => p.lessons > 0).length,
    empty: per.filter(p => p.lessons === 0).length,
    topics: subs.reduce((n, s) => n + s.topics.length, 0),
    lessons: lessons.length,
    quizzes: qz.length,
    questions: qz.reduce((n, z) => n + z.questions.length, 0),
    resources: (resources.resources || []).length,
    unreviewedLessons: lessons.filter(l => l.reviewStatus === 'original-intro').length,
    per,
  };
}

export function search(cur, text) {
  const q = String(text || '').trim().toLowerCase();
  if (q.length < 2) return [];
  const out = [];
  for (const s of flatten(cur)) {
    if ((s.name || '').toLowerCase().includes(q) || s.id.includes(q)) out.push({ kind: 'مادة', id: s.id, title: s.name });
    for (const t of s.topics) if ((t.name || '').toLowerCase().includes(q)) out.push({ kind: 'وحدة', id: t.id, title: t.name, subject: s.name });
    for (const l of s.lessons) if ((l.title || '').toLowerCase().includes(q) || l.id.includes(q)) out.push({ kind: 'درس', id: l.id, title: l.title, subject: s.name });
  }
  return out.slice(0, 50);
}

export function buildBackup(cur, quizzes, resources, now = new Date()) {
  const clone = x => JSON.parse(JSON.stringify(x));
  const st = contentStats(cur, quizzes, resources);
  return {
    format: 'distinct-content-backup', version: 1, exportedAt: now.toISOString(),
    counts: { subjects: st.subjects, topics: st.topics, lessons: st.lessons, quizzes: st.quizzes, questions: st.questions, resources: st.resources },
    curriculum: clone(cur), quizzes: clone(quizzes), resources: clone(resources),
  };
}

export function validateBackup(b) {
  const errs = [];
  if (!b || b.format !== 'distinct-content-backup') errs.push('ليست نسخة احتياطية من Distinct');
  else {
    if (b.version !== 1) errs.push('إصدار النسخة غير معروف');
    if (!b.curriculum || !Array.isArray(b.curriculum.stages)) errs.push('المنهاج مفقود');
    if (!b.quizzes || !Array.isArray(b.quizzes.quizzes)) errs.push('الاختبارات مفقودة');
    if (!b.resources || !Array.isArray(b.resources.resources)) errs.push('المصادر مفقودة');
  }
  return errs;
}

// تحقق من ملف مرشح بالصيغة نفسها لسكربت scripts/import-dryrun.mjs. لا يغيّر المدخلات.
export function validateCandidate(cur, quizzes, cand, resources) {
  const errs = [], ok = { topics: 0, lessons: 0, quizzes: 0, questions: 0, resources: 0 };
  const e = m => errs.push(m);
  if (!cand || typeof cand !== 'object' || Array.isArray(cand)) return { errs: ['الملف ليس كائن JSON بالصيغة المطلوبة'], ok };
  const subjIds = new Set(), topicIds = new Set(), lessonIds = new Set();
  for (const s of flatten(cur)) { subjIds.add(s.id); for (const t of s.topics) topicIds.add(t.id); for (const l of s.lessons) lessonIds.add(l.id); }
  const qz = quizzes.quizzes || [];
  const quizIds = new Set(qz.map(z => z.id)), qIds = new Set(qz.flatMap(z => z.questions.map(q => q.id)));
  const newLessons = new Set();
  // المصادر: لا استبدال، رابط https، ترخيص مذكور، وتحقق مسجل. المرجع في الدرس يجب أن يشير إلى مصدر موجود أو مضاف هنا.
  const resIds = new Set(((resources && resources.resources) || []).map(r => r.id));
  for (const r of cand.resources || []) {
    const id = r && r.id;
    if (!r || typeof r !== 'object') { e('مصدر غير صالح'); continue; }
    if (!ID_RE.test(id || '')) e(`مصدر ${id}: معرّف غير صالح`);
    else if (resIds.has(id)) e(`مصدر ${id}: المعرّف موجود (لا استبدال)`);
    const RF = { title: 'العنوان', org: 'الجهة', type: 'النوع', language: 'اللغة', description: 'الوصف', license: 'الترخيص' };
    for (const k of Object.keys(RF)) if (typeof r[k] !== 'string' || r[k].trim().length < 3) e(`مصدر ${id}: حقل ${RF[k]} ناقص`);
    if (typeof r.url !== 'string' || !/^https:\/\/[^\s/]+\.[^\s/]+/.test(r.url)) e(`مصدر ${id}: الرابط يجب أن يكون https صالحًا`);
    if (!['fetched', 'index-confirmed'].includes(r.verified)) e(`مصدر ${id}: حالة التحقق يجب أن تكون fetched أو index-confirmed بعد فتح الرابط فعلًا`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.verified_at || '')) e(`مصدر ${id}: تاريخ التحقق مطلوب بصيغة YYYY-MM-DD`);
    if (!Array.isArray(r.subjects) || !r.subjects.length || r.subjects.some(x => !subjIds.has(x))) e(`مصدر ${id}: المواد غير موجودة`);
    resIds.add(id); ok.resources++;
  }
  for (const it of cand.topics || []) {
    const t = it.topic || {};
    if (!subjIds.has(it.subjectId)) e(`وحدة ${t.id}: المادة ${it.subjectId} غير موجودة`);
    if (!ID_RE.test(t.id || '')) e(`وحدة ${t.id}: معرّف غير صالح`);
    else if (topicIds.has(t.id)) e(`وحدة ${t.id}: المعرّف موجود (لا استبدال)`);
    if (typeof t.name !== 'string' || t.name.length < 3) e(`وحدة ${t.id}: اسم ناقص`);
    topicIds.add(t.id); ok.topics++;
  }
  for (const it of cand.lessons || []) {
    const l = it.lesson || {};
    if (!topicIds.has(it.topicId)) e(`درس ${l.id}: الوحدة ${it.topicId} غير موجودة`);
    if (!ID_RE.test(l.id || '')) e(`درس ${l.id}: معرّف غير صالح`);
    else if (lessonIds.has(l.id) || newLessons.has(l.id)) e(`درس ${l.id}: المعرّف موجود (لا استبدال)`);
    if (typeof l.title !== 'string' || l.title.length < 3) e(`درس ${l.id}: عنوان ناقص`);
    if (!Number.isInteger(l.minutes) || l.minutes < 1 || l.minutes > 240) e(`درس ${l.id}: المدة غير صالحة`);
    if (typeof l.summary !== 'string' || l.summary.length < 40) e(`درس ${l.id}: الملخص أقصر من 40 حرفًا`);
    if (/http:\/\//i.test(JSON.stringify(l))) e(`درس ${l.id}: رابط http غير آمن`);
    if (l.reviewStatus !== 'original-intro') e(`درس ${l.id}: الحالة تبقى original-intro (لا تمنح حالة مراجعة دون دليل)`);
    for (const r of l.refs || []) if (!resIds.has(r)) e(`درس ${l.id}: المرجع ${r} غير موجود`);
    for (const r of l.requires || []) if (!lessonIds.has(r) && !newLessons.has(r) && !(cand.lessons || []).some(x => x.lesson && x.lesson.id === r)) e(`درس ${l.id}: المتطلب ${r} غير موجود`);
    newLessons.add(l.id); ok.lessons++;
  }
  for (const z of cand.quizzes || []) {
    if (quizIds.has(z.id)) e(`اختبار ${z.id}: المعرّف موجود (لا استبدال)`);
    quizIds.add(z.id);
    if (z.lessonId && !lessonIds.has(z.lessonId) && !newLessons.has(z.lessonId)) e(`اختبار ${z.id}: الدرس ${z.lessonId} غير موجود`);
    if (!Array.isArray(z.questions) || !z.questions.length) e(`اختبار ${z.id}: بلا أسئلة`);
    for (const q of z.questions || []) {
      if (qIds.has(q.id)) e(`${z.id}/${q.id}: معرّف السؤال موجود`);
      qIds.add(q.id);
      if (typeof q.explain !== 'string' || q.explain.length < 10) e(`${z.id}/${q.id}: الشرح ناقص`);
      if (![1, 2, 3].includes(q.difficulty)) e(`${z.id}/${q.id}: مستوى الصعوبة`);
      if (q.type === 'mcq') { if (!Array.isArray(q.choices) || q.choices.length < 2 || new Set(q.choices).size !== q.choices.length || !Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.choices.length) e(`${z.id}/${q.id}: الخيارات أو فهرس الإجابة`); }
      else if (q.type === 'tf') { if (typeof q.answer !== 'boolean') e(`${z.id}/${q.id}: إجابة صح وخطأ`); }
      else if (q.type === 'written') { if (typeof q.body !== 'string' || q.body.length < 5 || typeof q.modelAnswer !== 'string' || q.modelAnswer.length < 10) e(`${z.id}/${q.id}: السؤال المقالي ناقص`); }
      else e(`${z.id}/${q.id}: نوع غير معروف`);
      ok.questions++;
    }
    ok.quizzes++;
  }
  return { errs, ok };
}

// دمج إضافي فقط في نسخة جديدة. يرفض إن وُجد أي خطأ، ولا يحذف ولا يستبدل شيئًا.
export function mergeCandidate(cur, quizzes, cand, resources) {
  const v = validateCandidate(cur, quizzes, cand, resources);
  if (v.errs.length) return { errs: v.errs, merged: null, ok: v.ok };
  const c2 = JSON.parse(JSON.stringify(cur)), q2 = JSON.parse(JSON.stringify(quizzes));
  const byTopic = new Map();
  for (const st of c2.stages || []) for (const tr of st.tracks || []) for (const s of tr.subjects || []) {
    s.topics = s.topics || [];
    for (const it of cand.topics || []) if (it.subjectId === s.id) { const t = { ...it.topic, lessons: [] }; s.topics.push(t); }
    for (const t of s.topics) byTopic.set(t.id, t);
  }
  for (const it of cand.lessons || []) { const t = byTopic.get(it.topicId); t.lessons = t.lessons || []; t.lessons.push(it.lesson); }
  q2.quizzes.push(...(cand.quizzes || []));
  const merged = { curriculum: c2, quizzes: q2 };
  if (resources) { const r2 = JSON.parse(JSON.stringify(resources)); r2.resources.push(...(cand.resources || [])); merged.resources = r2; }
  return { errs: [], merged, ok: v.ok };
}


// ---------- رزمة تعديلات على دروس موجودة (غير منشورة) ----------
// تعديل حقول محددة فقط وترتيب دروس الوحدة. لا تغيير للمعرّفات ولا حذف ولا إضافة ولا تغيير للحالة أو الخطة.
const PATCH_KEYS = ['format', 'version', 'published', 'note', 'edits', 'order'];
const SET_KEYS = ['title', 'minutes', 'summary'];

export function patchTemplate() {
  return { format: 'distinct-content-patch', version: 1, published: false, note: 'رزمة غير منشورة. اكتب سبب التعديل هنا.', edits: [], order: [] };
}

export function validatePatch(cur, patch) {
  const errs = [], e = m => errs.push(m);
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return ['الملف ليس رزمة تعديلات بالصيغة المطلوبة'];
  if (patch.format !== 'distinct-content-patch') e('ليست رزمة تعديلات من Distinct');
  if (patch.version !== 1) e('إصدار الرزمة غير معروف');
  if (patch.published !== false) e('الحقل published يجب أن يكون false: هذه الرزمة لا تنشر نفسها');
  for (const k of Object.keys(patch)) if (!PATCH_KEYS.includes(k)) e(`حقل غير مسموح في الرزمة: ${k}`);
  if (patch.note != null && (typeof patch.note !== 'string' || patch.note.length > 500)) e('الملاحظة يجب أن تكون نصًا حتى 500 حرف');
  const edits = patch.edits ?? [], order = patch.order ?? [];
  if (!Array.isArray(edits) || !Array.isArray(order)) { e('edits وorder يجب أن تكون قوائم'); return errs; }
  if (!edits.length && !order.length) e('لا تعديلات في الرزمة');
  const lessons = new Map(), topics = new Map();
  for (const s of flatten(cur)) for (const t of s.topics) { topics.set(t.id, t); for (const l of t.lessons || []) lessons.set(l.id, { l, topic: t.id }); }
  const seen = new Set();
  for (const it of edits) {
    if (!it || typeof it !== 'object') { e('عنصر تعديل غير صالح'); continue; }
    for (const k of Object.keys(it)) if (!['lessonId', 'set'].includes(k)) e(`تعديل ${it.lessonId}: حقل غير مسموح ${k}`);
    if (!lessons.has(it.lessonId)) { e(`تعديل: الدرس ${it.lessonId} غير موجود`); continue; }
    if (seen.has(it.lessonId)) e(`تعديل ${it.lessonId}: مكرر`);
    seen.add(it.lessonId);
    const set = it.set;
    if (!set || typeof set !== 'object' || Array.isArray(set) || !Object.keys(set).length) { e(`تعديل ${it.lessonId}: لا حقول`); continue; }
    for (const [k, v] of Object.entries(set)) {
      if (!SET_KEYS.includes(k)) e(`تعديل ${it.lessonId}: الحقل ${k} غير مسموح (المسموح: ${SET_KEYS.join('، ')})`);
      else if (k === 'title' && (typeof v !== 'string' || v.trim().length < 3 || v.length > 120)) e(`تعديل ${it.lessonId}: العنوان من 3 إلى 120 حرفًا`);
      else if (k === 'minutes' && (!Number.isInteger(v) || v < 1 || v > 240)) e(`تعديل ${it.lessonId}: المدة عدد صحيح من 1 إلى 240`);
      else if (k === 'summary' && (typeof v !== 'string' || v.length < 40 || /http:\/\//i.test(v))) e(`تعديل ${it.lessonId}: الملخص 40 حرفًا على الأقل ودون رابط http`);
    }
  }
  const seenT = new Set();
  for (const it of order) {
    if (!it || typeof it !== 'object') { e('عنصر ترتيب غير صالح'); continue; }
    for (const k of Object.keys(it)) if (!['topicId', 'lessonIds'].includes(k)) e(`ترتيب ${it.topicId}: حقل غير مسموح ${k}`);
    const t = topics.get(it.topicId);
    if (!t) { e(`ترتيب: الوحدة ${it.topicId} غير موجودة`); continue; }
    if (seenT.has(it.topicId)) e(`ترتيب ${it.topicId}: مكرر`);
    seenT.add(it.topicId);
    const cur_ids = (t.lessons || []).map(l => l.id), ids = it.lessonIds;
    if (!Array.isArray(ids) || ids.length !== cur_ids.length || new Set(ids).size !== ids.length || !ids.every(i => cur_ids.includes(i))) {
      e(`ترتيب ${it.topicId}: يجب أن تكون القائمة إعادة ترتيب للدروس الحالية نفسها دون إضافة أو حذف`); continue;
    }
    const pos = new Map(ids.map((i, n) => [i, n]));
    for (const l of t.lessons) for (const r of l.requires || []) if (pos.has(r) && pos.get(r) > pos.get(l.id)) e(`ترتيب ${it.topicId}: ${l.id} قبل متطلبه ${r}`);
  }
  return errs;
}

// يرجع نسخة جديدة ولا يغيّر المدخل. يتحقق بعد التطبيق من ثبات المعرّفات وعدد الدروس.
export function applyPatch(cur, patch) {
  const errs = validatePatch(cur, patch);
  if (errs.length) return { errs, result: null };
  const c2 = JSON.parse(JSON.stringify(cur));
  const L = new Map(), T = new Map();
  for (const s of flatten(c2)) for (const t of s.topics) { T.set(t.id, t); for (const l of t.lessons || []) L.set(l.id, l); }
  for (const it of patch.edits || []) Object.assign(L.get(it.lessonId), it.set);
  for (const it of patch.order || []) { const t = T.get(it.topicId); const m = new Map(t.lessons.map(l => [l.id, l])); t.lessons = it.lessonIds.map(i => m.get(i)); }
  const allIds = c => flatten(c).flatMap(s => s.lessons.map(l => l.id)).sort().join(',');
  if (allIds(cur) !== allIds(c2)) return { errs: ['فشل فحص ثبات المعرّفات بعد التطبيق'], result: null };
  return { errs: [], result: c2 };
}

// ---------- الواجهة ----------
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function download(name, obj) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}


// ---------- نموذج محتوى جديد (غير منشور) ----------
// يبني ملف مرشح بالصيغة نفسها ويفحصه بالقواعد نفسها. لا يكتب على الموقع، والناتج ملف للتنزيل فقط.
const lines = t => String(t || '').split('\n').map(x => x.trim()).filter(Boolean);

export function buildCandidateFromForm(f) {
  const cand = { format: 'distinct-content-candidate', published: false, note: 'ملف غير منشور أنشأه نموذج المحتوى. لا يغيّر الموقع قبل نشر الملفات يدويًا بعد المراجعة.', topics: [], lessons: [], quizzes: [], resources: [] };
  if (f.newTopic && f.newTopic.id) cand.topics.push({ subjectId: f.subjectId, topic: { id: f.newTopic.id.trim(), name: (f.newTopic.name || '').trim() } });
  const topicId = f.newTopic && f.newTopic.id ? f.newTopic.id.trim() : f.topicId;
  const L = f.lesson || {};
  if (L.id) {
    const lesson = { id: L.id.trim(), title: (L.title || '').trim(), minutes: parseInt(L.minutes, 10), requires: lines(L.requires), summary: (L.summary || '').trim(),
      points: lines(L.points), terms: lines(L.terms).map(x => { const [t, ...d] = x.split('|'); return { t: t.trim(), d: d.join('|').trim() }; }),
      examples: lines(L.examples), reviewStatus: 'original-intro', refs: lines(L.refs) };
    cand.lessons.push({ topicId, lesson });
  }
  const Z = f.quiz || {};
  if (Z.id) cand.quizzes.push({ id: Z.id.trim(), lessonId: L.id ? L.id.trim() : (Z.lessonId || null), topicId, subjectId: f.subjectId, title: (Z.title || '').trim(), questions: (Z.questions || []).map(q => {
    const o = { id: (q.id || '').trim(), type: q.type, body: (q.body || '').trim(), explain: (q.explain || '').trim(), difficulty: parseInt(q.difficulty, 10) };
    if (q.type === 'mcq') { o.choices = lines(q.choices); o.answer = parseInt(q.answer, 10) - 1; }
    else if (q.type === 'tf') o.answer = q.answer === 'true';
    else if (q.type === 'written') o.modelAnswer = (q.modelAnswer || '').trim();
    return o;
  }) });
  if (f.resource && f.resource.id) cand.resources.push({ id: f.resource.id.trim(), title: f.resource.title, org: f.resource.org, type: f.resource.type, language: f.resource.language, url: (f.resource.url || '').trim(), description: f.resource.description, subjects: [f.subjectId], license: f.resource.license, verified: f.resource.verified, verified_at: f.resource.verified_at });
  return cand;
}

// طابور الإضافة: يجمع عناصر صالحة في ملف مرشح واحد. الفحص يشمل ما سبق، ورفض عنصر لا يمس ما أُضيف قبله.
export function createCandidateQueue(cur, qz, res) {
  let acc = null, pending = null;
  const empty = c => !c.topics.length && !c.lessons.length && !c.quizzes.length && !c.resources.length;
  const join = (a, b) => ({ ...b, topics: [...(a ? a.topics : []), ...b.topics], lessons: [...(a ? a.lessons : []), ...b.lessons], quizzes: [...(a ? a.quizzes : []), ...b.quizzes], resources: [...(a ? a.resources : []), ...b.resources] });
  return {
    check(part) {
      pending = null;
      if (empty(part)) return { errs: ['النموذج فارغ'], ok: null };
      const cand = join(acc, part);
      const m = mergeCandidate(cur, qz, cand, res);
      if (m.errs.length) return { errs: m.errs, ok: null };
      pending = cand; return { errs: [], ok: m.ok };
    },
    add() { if (!pending) return false; acc = pending; pending = null; return true; },
    get file() { return acc; },
    get canAdd() { return !!pending; },
    get topics() { return acc ? acc.topics : []; },
  };
}

function candidateFormHtml(cur) {
  const subs = flatten(cur);
  const opt = (v, t) => `<option value="${esc(v)}">${esc(t)}</option>`;
  const tr = subs.map(s => `<optgroup label="${esc(s.name)}">${s.topics.map(t => opt(s.id + '|' + t.id, t.name)).join('')}</optgroup>`).join('');
  const fld = (id, label, extra = '', tag = 'input') => `<label class="small" style="display:block;margin-top:8px">${label}${tag === 'textarea' ? `<textarea id="${id}" class="input" rows="3" style="width:100%" ${extra}></textarea>` : `<input id="${id}" class="input" style="width:100%" ${extra}>`}</label>`;
  return `<div class="card" style="margin-top:14px" id="cms-form-card">
    <h3 style="margin-bottom:8px">نموذج محتوى جديد (غير منشور)</h3>
    <p class="muted small">يبني ملفًا للتنزيل فقط ويفحصه بقواعد الاستيراد نفسها. لا يكتب على الموقع. الدرس الجديد يحمل دائمًا الحالة «تمهيدي أصلي بلا مراجعة معلم». لا تضف مرجعًا إلا بعد فتح الرابط فعلًا، واكتب بصياغتك الخاصة.</p>
    <label class="small" style="display:block">الوحدة${''}<select id="cf-topic" class="input" style="width:100%"><option value="">وحدة جديدة (املأ الحقلين التاليين)</option>${tr}</select></label>
    <div id="cf-newtopic">${fld('cf-ntid', 'معرّف الوحدة الجديدة (أحرف لاتينية صغيرة وأرقام وشرطات)', 'dir="ltr"')}${fld('cf-ntname', 'اسم الوحدة الجديدة')}
      <label class="small" style="display:block;margin-top:8px">مادة الوحدة الجديدة<select id="cf-subj" class="input" style="width:100%">${subs.map(s => opt(s.id, s.name)).join('')}</select></label></div>
    <h4 style="margin:14px 0 0">الدرس</h4>
    ${fld('cf-lid', 'معرّف الدرس', 'dir="ltr"')}${fld('cf-ltitle', 'العنوان')}${fld('cf-lmin', 'المدة التقديرية بالدقائق', 'type="number" min="1" max="240" value="30"')}
    ${fld('cf-lsum', 'الملخص (40 حرفًا على الأقل)', '', 'textarea')}${fld('cf-lpts', 'النقاط (سطر لكل نقطة)', '', 'textarea')}${fld('cf-lterms', 'المصطلحات (سطر لكل مصطلح بصيغة: المصطلح | تعريفه)', '', 'textarea')}
    ${fld('cf-lex', 'أمثلة (سطر لكل مثال، والصيغ بين علامتي اقتباس مائلتين)', '', 'textarea')}${fld('cf-lreq', 'دروس متطلبة (معرّف في كل سطر)', 'dir="ltr"', 'textarea')}${fld('cf-lrefs', 'معرّفات المصادر المرجعية (معرّف في كل سطر)', 'dir="ltr"', 'textarea')}
    <h4 style="margin:14px 0 0">الاختبار</h4>
    ${fld('cf-qid', 'معرّف الاختبار', 'dir="ltr"')}${fld('cf-qtitle', 'عنوان الاختبار')}
    <p class="muted small" style="margin-top:8px">معرّفات الأسئلة الجديدة يجب ألا تتكرر في أي اختبار قائم. وجود تكرار قديم بين اختبارين لا يمنع الاستيراد ولا يُعدَّل.</p>
    <div id="cf-qs"></div><button class="btn sm ghost" type="button" id="cf-addq" style="margin-top:8px">إضافة سؤال</button>
    <h4 style="margin:14px 0 0">مصدر جديد (اختياري)</h4>
    ${fld('cf-rid', 'معرّف المصدر', 'dir="ltr"')}${fld('cf-rtitle', 'العنوان')}${fld('cf-rorg', 'الجهة')}${fld('cf-rtype', 'النوع')}${fld('cf-rlang', 'اللغة')}${fld('cf-rurl', 'الرابط (https فقط)', 'dir="ltr"')}${fld('cf-rdesc', 'الوصف', '', 'textarea')}${fld('cf-rlic', 'الترخيص وشروط الاستخدام كما قرأتها من موقع الجهة', '', 'textarea')}
    <label class="small" style="display:block;margin-top:8px">حالة التحقق<select id="cf-rver" class="input" style="width:100%"><option value="fetched">fetched: فُتح الرابط وطابق العنوان</option><option value="index-confirmed">index-confirmed: أكدته فهارس البحث</option></select></label>${fld('cf-rdate', 'تاريخ التحقق (YYYY-MM-DD)', 'dir="ltr" placeholder="2026-11-30"')}
    <div style="margin-top:14px"><button class="btn sm" type="button" id="cf-check">فحص النموذج</button> <button class="btn sm ghost" type="button" id="cf-add" disabled>أضف إلى الملف</button> <button class="btn sm ghost" type="button" id="cf-dl" disabled>تنزيل الملف (غير منشور)</button></div>
    <p class="muted small" id="cf-acc" style="margin-top:8px">الملف فارغ. بعد فحص صالح اضغط «أضف إلى الملف» لإضافة هذا الدرس واختباره، ثم املأ درسًا آخر. الفحص يشمل ما أُضيف سابقًا.</p>
    <div id="cf-out" style="margin-top:10px" aria-live="polite"></div></div>`;
}

function questionHtml(n) {
  return `<div class="card cf-q" style="margin-top:8px;padding:12px"><strong class="small">سؤال ${n}</strong>
    <label class="small" style="display:block;margin-top:6px">المعرّف<input class="input cf-id" dir="ltr" style="width:100%"></label>
    <label class="small" style="display:block;margin-top:6px">النوع<select class="input cf-type" style="width:100%"><option value="mcq">اختيار من متعدد</option><option value="tf">صح وخطأ</option><option value="written">مقالي</option></select></label>
    <label class="small" style="display:block;margin-top:6px">نص السؤال<textarea class="input cf-body" rows="2" style="width:100%"></textarea></label>
    <div class="cf-mcq"><label class="small" style="display:block;margin-top:6px">الخيارات (سطر لكل خيار)<textarea class="input cf-choices" rows="4" style="width:100%"></textarea></label>
      <label class="small" style="display:block;margin-top:6px">رقم الخيار الصحيح (يبدأ من 1)<input class="input cf-ans" type="number" min="1" style="width:100%"></label></div>
    <div class="cf-tf" hidden><label class="small" style="display:block;margin-top:6px">الإجابة<select class="input cf-tfans" style="width:100%"><option value="true">صح</option><option value="false">خطأ</option></select></label></div>
    <div class="cf-wr" hidden><label class="small" style="display:block;margin-top:6px">الإجابة النموذجية<textarea class="input cf-model" rows="2" style="width:100%"></textarea></label></div>
    <label class="small" style="display:block;margin-top:6px">الشرح<textarea class="input cf-exp" rows="2" style="width:100%"></textarea></label>
    <label class="small" style="display:block;margin-top:6px">الصعوبة<select class="input cf-diff" style="width:100%"><option value="1">سهل</option><option value="2" selected>متوسط</option><option value="3">صعب</option></select></label></div>`;
}

function mountCandidateForm(el, cur, qz, res) {
  const g = id => el.querySelector('#' + id).value;
  const qs = el.querySelector('#cf-qs'); const dl = el.querySelector('#cf-dl'); const out = el.querySelector('#cf-out');
  let last = null;
  const addQ = () => { qs.insertAdjacentHTML('beforeend', questionHtml(qs.children.length + 1)); const c = qs.lastElementChild; c.querySelector('.cf-type').onchange = e => { c.querySelector('.cf-mcq').hidden = e.target.value !== 'mcq'; c.querySelector('.cf-tf').hidden = e.target.value !== 'tf'; c.querySelector('.cf-wr').hidden = e.target.value !== 'written'; }; };
  addQ();
  el.querySelector('#cf-addq').onclick = addQ;
  const topicSel = el.querySelector('#cf-topic');
  topicSel.onchange = () => { el.querySelector('#cf-newtopic').hidden = !!topicSel.value; };
  const collect = () => {
    const [sid, tid] = topicSel.value ? topicSel.value.split('|') : [g('cf-subj'), ''];
    return {
      subjectId: sid, topicId: tid, newTopic: topicSel.value ? null : { id: g('cf-ntid'), name: g('cf-ntname') },
      lesson: { id: g('cf-lid'), title: g('cf-ltitle'), minutes: g('cf-lmin'), summary: g('cf-lsum'), points: g('cf-lpts'), terms: g('cf-lterms'), examples: g('cf-lex'), requires: g('cf-lreq'), refs: g('cf-lrefs') },
      quiz: { id: g('cf-qid'), title: g('cf-qtitle'), questions: [...qs.children].map(c => ({ id: c.querySelector('.cf-id').value, type: c.querySelector('.cf-type').value, body: c.querySelector('.cf-body').value, choices: c.querySelector('.cf-choices').value, answer: c.querySelector('.cf-type').value === 'tf' ? c.querySelector('.cf-tfans').value : c.querySelector('.cf-ans').value, modelAnswer: c.querySelector('.cf-model').value, explain: c.querySelector('.cf-exp').value, difficulty: c.querySelector('.cf-diff').value })) },
      resource: { id: g('cf-rid'), title: g('cf-rtitle'), org: g('cf-rorg'), type: g('cf-rtype'), language: g('cf-rlang'), url: g('cf-rurl'), description: g('cf-rdesc'), license: g('cf-rlic'), verified: g('cf-rver'), verified_at: g('cf-rdate') },
    };
  };
  const add = el.querySelector('#cf-add'), accEl = el.querySelector('#cf-acc');
  const queue = createCandidateQueue(cur, qz, res);
  const counts = c => `${c.topics.length} وحدة · ${c.lessons.length} درسًا · ${c.quizzes.length} اختبارًا · ${c.resources.length} مصدرًا`;
  const refreshAcc = () => { accEl.textContent = queue.file ? `في الملف الآن: ${counts(queue.file)}. غير منشور.` : 'الملف فارغ. بعد فحص صالح اضغط «أضف إلى الملف» لإضافة هذا الدرس واختباره، ثم املأ درسًا آخر. الفحص يشمل ما أُضيف سابقًا.'; dl.disabled = !queue.file; };
  el.querySelector('#cf-check').onclick = () => {
    const part = buildCandidateFromForm(collect());
    add.disabled = true;
    const r = queue.check(part);
    if (r.errs.length) { out.innerHTML = r.errs[0] === 'النموذج فارغ' ? '<p style="color:var(--danger,#e05252)">النموذج فارغ.</p>' : `<p style="color:var(--danger,#e05252)">مرفوض: ${r.errs.length} خطأ. لم يُغيَّر شيء، وما أُضيف سابقًا باقٍ كما هو.</p><ul class="small">${r.errs.slice(0, 30).map(x => `<li>${esc(x)}</li>`).join('')}</ul>`; return; }
    add.disabled = false;
    out.innerHTML = `<p>صالح مع ما أُضيف سابقًا: ${r.ok.topics} وحدة · ${r.ok.lessons} درسًا · ${r.ok.quizzes} اختبارًا · ${r.ok.questions} سؤالًا · ${r.ok.resources} مصدرًا. غير منشور: لم يُكتب شيء على الموقع. اضغط «أضف إلى الملف» لتثبيته في الملف.</p>`;
  };
  const resetFields = () => {
    for (const id of ['cf-ntid', 'cf-ntname', 'cf-lid', 'cf-ltitle', 'cf-lsum', 'cf-lpts', 'cf-lterms', 'cf-lex', 'cf-lreq', 'cf-lrefs', 'cf-qid', 'cf-qtitle', 'cf-rid', 'cf-rtitle', 'cf-rorg', 'cf-rtype', 'cf-rlang', 'cf-rurl', 'cf-rdesc', 'cf-rlic', 'cf-rdate']) el.querySelector('#' + id).value = '';
    qs.innerHTML = ''; addQ();
    // وحدات أُضيفت إلى الملف تظهر خيارًا للدرس التالي
    let og = el.querySelector('#cf-accopts'); if (!og) { og = document.createElement('optgroup'); og.id = 'cf-accopts'; og.label = 'وحدات أُضيفت إلى الملف'; topicSel.appendChild(og); }
    og.innerHTML = queue.topics.map(t => `<option value="${esc(t.subjectId + '|' + t.topic.id)}">${esc(t.topic.name)}</option>`).join('');
  };
  add.onclick = () => { if (!queue.add()) return; add.disabled = true; refreshAcc(); resetFields(); out.innerHTML = '<p>أُضيف إلى الملف. يمكنك ملء درس آخر أو تنزيل الملف.</p>'; };
  dl.onclick = () => { if (queue.file) download('distinct-new-content-NOT-PUBLISHED.json', queue.file); };
}

export async function renderContentTab(el, { toast = () => {}, fetchJson } = {}) {
  const get = fetchJson || (async n => (await fetch(`data/${n}.json`, { cache: 'no-store' })).json());
  el.innerHTML = '<div class="card"><p class="muted">يُحمَّل…</p></div>';
  let cur, qz, res;
  try { [cur, qz, res] = await Promise.all([get('curriculum'), get('quizzes'), get('resources')]); }
  catch { el.innerHTML = '<div class="card"><p>تعذر تحميل ملفات المحتوى.</p></div>'; return; }
  const st = contentStats(cur, qz, res);
  el.innerHTML = `
    <div class="card">
      <h3 style="margin-bottom:8px">إحصاءات المحتوى الفعلي</h3>
      <p class="muted small" id="cms-counts">${st.subjects} مادة (${st.populated} فيها دروس و${st.empty} فارغة) · ${st.topics} وحدة · ${st.lessons} درسًا · ${st.quizzes} اختبارًا · ${st.questions} سؤالًا · ${st.resources} مصدرًا</p>
      <p class="muted small">${st.unreviewedLessons} درسًا تمهيديًا أصليًا لم يراجعه معلم بعد. تُحسب الأرقام من الملفات الحالية لا من أسماء المواد، والحالة هنا لا تعني اكتمال المنهاج.</p>
      <div style="overflow-x:auto"><table class="table" style="width:100%;font-size:.9rem" id="cms-table">
        <thead><tr><th>المرحلة والمسار</th><th>المادة</th><th>وحدات</th><th>دروس</th><th>اختبارات</th><th>الحالة</th></tr></thead>
        <tbody>${st.per.map(p => `<tr><td class="muted small">${esc([p.stage, p.track].filter(Boolean).join(' · '))}</td><td>${esc(p.name)}</td><td>${p.topics}</td><td>${p.lessons}</td><td>${p.quizzes}</td><td>${p.status}</td></tr>`).join('')}</tbody></table></div>
    </div>
    <div class="card" style="margin-top:14px">
      <h3 style="margin-bottom:8px">بحث في المواد والوحدات والدروس</h3>
      <input id="cms-q" class="input" placeholder="اكتب حرفين على الأقل" style="width:100%">
      <div id="cms-res" class="muted small" style="margin-top:8px"></div>
    </div>
    <div class="card" style="margin-top:14px">
      <h3 style="margin-bottom:8px">نسخة احتياطية</h3>
      <p class="muted small">تنزل ملفًا يحوي المنهاج والاختبارات والمصادر الحالية. لا يشمل بيانات الطلاب، ولا يغيّر شيئًا على الموقع.</p>
      <button class="btn sm" id="cms-export">تنزيل نسخة احتياطية</button>
    </div>
    ${candidateFormHtml(cur)}
    <div class="card" style="margin-top:14px">
      <h3 style="margin-bottom:8px">فحص محتوى جديد قبل نشره</h3>
      <p class="muted small">اختر ملف JSON بصيغة المحتوى الجديد (وحدات ودروس واختبارات). يُفحص الملف فقط: لا يُستبدل معرّف موجود، ولا يُحذف شيء، ولا يُكتب شيء على الموقع. إن كان الملف صالحًا يمكنك تنزيل النسخة المدمجة لنشرها بتحديث ملفات المستودع.</p>
      <input type="file" id="cms-file" accept="application/json,.json">
      <div id="cms-import" style="margin-top:10px"></div>
    </div>
    <div class="card" style="margin-top:14px">
      <h3 style="margin-bottom:8px">رزمة تعديلات على دروس موجودة (غير منشورة)</h3>
      <p class="muted small">للتحضير خارج الموقع فقط. تعدّل عنوان الدرس أو مدته التقديرية أو ملخصه، أو ترتّب دروس الوحدة نفسها. لا تغيّر المعرّفات ولا الحالة ولا الخطة، ولا تحذف ولا تضيف. الناتج ملف للتنزيل فقط وعليه علامة «غير منشور». لا يتغير الموقع إلا بنشر الملفات يدويًا بعد المراجعة.</p>
      <button class="btn sm ghost" id="cms-ptpl">تنزيل قالب رزمة فارغ</button>
      <div style="margin-top:10px"><input type="file" id="cms-pfile" accept="application/json,.json"></div>
      <div id="cms-pout" style="margin-top:10px"></div>
    </div>`;
  mountCandidateForm(el, cur, qz, res);
  const q = el.querySelector('#cms-q'), out = el.querySelector('#cms-res');
  q.oninput = () => {
    const r = search(cur, q.value);
    out.innerHTML = q.value.trim().length < 2 ? '' : r.length ? r.map(x => `<div>${x.kind}: <strong>${esc(x.title)}</strong> <span dir="ltr">${esc(x.id)}</span>${x.subject ? ' · ' + esc(x.subject) : ''}</div>`).join('') : 'لا نتائج.';
  };
  el.querySelector('#cms-export').onclick = () => {
    const b = buildBackup(cur, qz, res);
    download(`distinct-backup-${b.exportedAt.slice(0, 10)}.json`, b);
    toast('نُزّلت النسخة الاحتياطية');
  };
  el.querySelector('#cms-file').onchange = async e => {
    const box = el.querySelector('#cms-import'); const f = e.target.files[0]; if (!f) return;
    let cand;
    try { cand = JSON.parse(await f.text()); } catch { box.innerHTML = '<p style="color:var(--danger,#e05252)">الملف ليس JSON صالحًا. لم يُغيَّر شيء.</p>'; return; }
    const m = mergeCandidate(cur, qz, cand, res);
    if (m.errs.length) { box.innerHTML = `<p style="color:var(--danger,#e05252)">مرفوض: ${m.errs.length} خطأ. لم يُغيَّر شيء.</p><ul class="small">${m.errs.slice(0, 20).map(x => `<li>${esc(x)}</li>`).join('')}</ul>`; return; }
    box.innerHTML = `<p>صالح: ${m.ok.topics} وحدة · ${m.ok.lessons} درسًا · ${m.ok.quizzes} اختبارًا · ${m.ok.questions} سؤالًا · ${m.ok.resources || 0} مصدرًا. لم يُكتب شيء على الموقع.</p><button class="btn sm" id="cms-dl">تنزيل النسخة المدمجة</button>`;
    box.querySelector('#cms-dl').onclick = () => download('distinct-merged-content.json', m.merged);
  };
  el.querySelector('#cms-ptpl').onclick = () => download('distinct-patch-template-NOT-PUBLISHED.json', patchTemplate());
  el.querySelector('#cms-pfile').onchange = async e => {
    const box = el.querySelector('#cms-pout'); const f = e.target.files[0]; if (!f) return;
    let patch;
    try { patch = JSON.parse(await f.text()); } catch { box.innerHTML = '<p style="color:var(--danger,#e05252)">الملف ليس JSON صالحًا. لم يُغيَّر شيء.</p>'; return; }
    const r = applyPatch(cur, patch);
    if (r.errs.length) { box.innerHTML = `<p style="color:var(--danger,#e05252)">مرفوضة: ${r.errs.length} خطأ. لم يُغيَّر شيء.</p><ul class="small">${r.errs.slice(0, 20).map(x => `<li>${esc(x)}</li>`).join('')}</ul>`; return; }
    box.innerHTML = `<p>صالحة: ${(patch.edits || []).length} تعديل حقول · ${(patch.order || []).length} ترتيب وحدة. <strong>غير منشورة:</strong> لم يُكتب شيء على الموقع، وعدد الدروس والمعرّفات كما هي.</p><button class="btn sm" id="cms-pdl">تنزيل المنهاج المعدّل (غير منشور)</button>`;
    box.querySelector('#cms-pdl').onclick = () => download('distinct-curriculum-PATCHED-NOT-PUBLISHED.json', { published: false, notice: 'نسخة غير منشورة للمراجعة فقط. لا تغيّر الموقع.', curriculum: r.result });
  };
}
