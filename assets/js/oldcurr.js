// وسم «منهج قديم»: دروس بقيت منشورة لكنها من منهج سابق (قبل إصلاح 2026/27). قائمة قواعد على معرّف الموضوع، لا تعديل في بيانات المحتوى.
// لإضافة موضوع أو إزالته عدّل القواعد أدناه فقط.
const RULES = [
  /^eg-top-g10-(phys|chem|bio)-/,          // مصر: فيزياء وكيمياء وأحياء الصف الأول الثانوي
  /^eg-top-pri[456]-(?!sci3)/,             // مصر: الصفوف 4 إلى 6 الابتدائي (عدا سلسلة sci3 الأحدث)
];
export const OLD_LABEL = 'منهج قديم';
export const OLD_HINT = 'هذا الدرس من المنهج السابق (قبل إصلاح 2026/27) وما زال متاحًا للمراجعة.';
export const isOldTopic = t => !!t && RULES.some(r => r.test(String(t.id || t)));
export const oldChip = t => isOldTopic(t) ? `<span class="chip warn" title="${OLD_HINT}" style="font-size:12px">${OLD_LABEL}</span>` : '';
