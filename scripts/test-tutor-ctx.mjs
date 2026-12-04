// node scripts/test-tutor-ctx.mjs
const T = await import('../assets/js/tutor-ctx.js');
let pass = 0, fail = 0; const t = (n, c) => { c ? pass++ : (fail++, console.log('FAIL ' + n)); };
t('no results', T.levelHint([], 'l').includes('لا توجد نتائج'));
t('weak', T.levelHint([{ lessonId: 'l', score: 1, total: 5, at: '1' }], 'l').includes('20%') && T.levelHint([{ lessonId: 'l', score: 1, total: 5, at: '1' }], 'l').includes('ضعيف'));
t('good', T.levelHint([{ lessonId: 'l', score: 5, total: 5, at: '1' }], 'l').includes('جيد'));
t('uses latest', T.levelHint([{ lessonId: 'l', score: 5, total: 5, at: '2' }, { lessonId: 'l', score: 0, total: 5, at: '1' }], 'l').includes('100%'));
t('other lessons ignored', T.levelHint([{ lessonId: 'x', score: 5, total: 5, at: '1' }], 'l').includes('لا توجد'));
const c = T.buildContext({ instruction: 'اشرح', lessonTitle: 'الدوال', subjectName: 'رياضيات', stageName: 'التوجيهي', results: [], lessonId: 'l' });
t('ctx parts', c.includes('الدوال') && c.includes('رياضيات') && c.includes('التوجيهي') && c.startsWith('اشرح'));
t('ctx cap', T.buildContext({ instruction: 'x'.repeat(2000) }).length === 1000);
t('no pii field', !/name|اسمي/.test(c));
t('no lesson no hint', !T.buildContext({ instruction: 'a' }).includes('نتيجة'));
console.log(`tutor-ctx tests: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
