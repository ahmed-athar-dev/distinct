// أزواج الدروس المكررة في مادة اللغة الإنجليزية كلغة ثانية للصف الثالث الثانوي المصري.
// المعرّفات القديمة (a1/a2/b1/b2/e1/e2) مخفية من القوائم؛ القياسية (s7a..s11b) هي الظاهرة.
// لا حذف ولا إعادة مفاتحة: الروابط القديمة والتقدم يبقيان كما هما.
const PAIRS = {
  'eg-les-g12-en2-a1': 'eg-les-g12-en2-s7a',
  'eg-les-g12-en2-a2': 'eg-les-g12-en2-s7b',
  'eg-les-g12-en2-b1': 'eg-les-g12-en2-s8a',
  'eg-les-g12-en2-b2': 'eg-les-g12-en2-s8b',
  'eg-les-g12-en2-e1': 'eg-les-g12-en2-s11a',
  'eg-les-g12-en2-e2': 'eg-les-g12-en2-s11b',
};
const CANONICAL = Object.fromEntries(Object.entries(PAIRS).map(([oldId, canon]) => [canon, oldId]));
export const isEgLegacyLesson = id => id in PAIRS;
export const isEgLegacyPairCanonical = id => id in CANONICAL;
export const egCanonicalOf = id => PAIRS[id] || null;
export const isEgLegacyQuiz = q => !!q && isEgLegacyLesson(q.lessonId);
export const egRelatedLessonIds = id => isEgLegacyLesson(id) ? [id, PAIRS[id]] : isEgLegacyPairCanonical(id) ? [id, CANONICAL[id]] : [id];
export const egLegacyLabel = 'نسخة سابقة';
export const egSupplementalLabel = 'مادة إثرائية';
export const egSupplementalHint = 'مطابقة هذا المحتوى لكتاب الفصل الثاني لم تُتحقق بعد من مصدر رسمي.';
export const egSupplementalChip = id => isEgLegacyPairCanonical(id) ? `<span class="chip info" data-eg-supplemental style="font-size:12px">مادة إثرائية · الفصل الثاني غير مؤكد</span>` : '';
const canonQuizOf = qid => qid && qid.startsWith('eg-q-g12-en2-') ? 'eg-q-g12-en2-' + (({ a1: 's7a', a2: 's7b', b1: 's8a', b2: 's8b', e1: 's11a', e2: 's11b' })[qid.slice('eg-q-g12-en2-'.length)] || '') : '';
export const egLegacyLessonNotice = id => {
  const canon = egCanonicalOf(id);
  if (!canon) return '';
  return `<div class="notice" data-eg-legacy style="margin-bottom:16px"><i data-lucide="info"></i><div><strong>${egLegacyLabel} من هذا الدرس</strong><p>هذا رابط قديم، والقائمة الرئيسية للمادة فيها المحتوى نفسه. يبقى تقدمك هنا محفوظًا.</p><a href="lesson.html?lesson=${canon}">افتح النسخة الظاهرة في قائمة المادة</a></div></div>`;
};
export const egLegacyQuizNotice = (qid, lessonId) => {
  const canon = canonQuizOf(qid);
  if (!canon || !isEgLegacyLesson(lessonId)) return '';
  return `<div class="notice" data-eg-legacy style="margin-bottom:16px"><i data-lucide="info"></i><div><strong>${egLegacyLabel} من هذا الاختبار</strong><p>هذا رابط قديم لاختبار بنفس أسئلة النسخة الظاهرة في قائمة المادة. محاولتك وتقدمك محفوظان هنا.</p><a href="quiz.html?quiz=${canon}">افتح اختبار القائمة الرئيسية</a></div></div>`;
};
