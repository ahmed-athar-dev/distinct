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
  progress: 'nabiq.progress',   // {lessons:{id:{status,completedAt}}, attempts:[], review:{}, goals:[]}
  results: 'nabiq.results',     // [{attempt}]
  planner: 'nabiq.planner',     // {sessions:[], exams:[], goals:[]}
  reports: 'nabiq.reports',     // بلاغات الروابط
  theme:   'nabiq.theme',
  apiBase: 'https://distinct-api.amadi18.workers.dev',                // رابط خادم API — يُضبط عند النشر (فارغ = وضع محلي كامل)
  googleClientId: '108799776756-8t2crs06j0g9qo52a6cmki66dq37b3be.apps.googleusercontent.com', // معرف عميل غوغل العلني للدخول بحساب غوغل (ليس سرًا)
  moderatorWhatsApp: '', // أُزيل رقم واتساب المشرف في 2026-12-03 بقرار المالك: استُبدل بصندوق «أبلغ عن خطأ» داخل المنصة (feedback.js)
  favs:    'nabiq.favs',
  lab:     'nabiq.lab',      // تقدم تمارين المختبر (المرحلة G): {id:{solved,attempts,failed}}
  activity:'nabiq.activity',  // سجل التعلم: [{kind,id,title,subject,at}] — مفتاح مستقل جديد
  quizProgress: 'nabiq.quizprog.',  // بادئة: + quizId لكل اختبار
};
