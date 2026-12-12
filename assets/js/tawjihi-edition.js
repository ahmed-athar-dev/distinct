const topics = ['jihad', 'sects', 'woman', 'globalization', 'values'];
const olderLessons = new Set(['g12it', 'g12il'].flatMap(track => topics.map(topic => `les-${track}-${topic}`)));
export const isPreviousTawjihiLesson = id => olderLessons.has(id);
const olderQuizzes = new Set(['g12it', 'g12il'].flatMap(track => topics.map(topic => `q-${track}-${topic}`)));
export const isPreviousTawjihiQuiz = id => olderQuizzes.has(id);
export const isCurrentEditionQuiz = q => !isPreviousTawjihiLesson(q?.lessonId);
export const previousTawjihiLabel = 'مادة إثرائية من طبعة سابقة';
export const previousTawjihiNotice = id => isPreviousTawjihiLesson(id) ? `<div class="notice" data-previous-tawjihi style="margin-bottom:16px"><i data-lucide="info"></i><div><strong>${previousTawjihiLabel}</strong><p>هذا المحتوى غير مدرج في الكتاب المرتبط حاليًا بصفحة كتب الصف الثاني عشر لدى الوزارة. يبقى متاحًا للمراجعة.</p><a href="https://moe.edu.ps/class12/books">كتب الصف الثاني عشر لدى الوزارة</a></div></div>` : '';
