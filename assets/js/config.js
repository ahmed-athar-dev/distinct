// Distinct — إعدادات عامة
export const APP = {
  name: 'Distinct',
  nameEn: 'AI',
  slogan: 'افهم أكثر، تعلم أذكى، واصنع مستقبلك.',
  version: '1.0.0',
  owner: 'بش مهندس أحمد وليد ماضي',
};
export const LS = {
  profile: 'nabiq.profile',
  results: 'nabiq.results',     // [{attempt}]
  planner: 'nabiq.planner',     // {sessions:[], exams:[], goals:[]}
  reports: 'nabiq.reports',     // بلاغات الروابط
  theme:   'nabiq.theme',
  apiBase: 'https://distinct-api.amadi18.workers.dev',                // رابط خادم API — يُضبط عند النشر (فارغ = وضع محلي كامل)
  moderatorWhatsApp: '972567640452', // واتساب المشرف — قرار المستخدم المثبَّت في سجل محادثة واتساب 2026-11-28 (المرجع هناك، ليس هذا الملف)؛ فارغ = إخفاء الزر
  favs:    'nabiq.favs',
  activity:'nabiq.activity',  // سجل التعلم: [{kind,id,title,subject,at}] — مفتاح مستقل جديد
  quizProgress: 'nabiq.quizprog.',  // بادئة: + quizId لكل اختبار
};
