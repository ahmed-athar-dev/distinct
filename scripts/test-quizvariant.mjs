const { variantOf, rng, isPositional, newSeed } = await import('../assets/js/quizvariant.js');
let p = 0, f = 0; const t = (m, c) => c ? p++ : (f++, console.log('FAIL ' + m));
const mk = (n, extra = {}) => Array.from({ length: n }, (_, i) => ({ id: 'q' + i, type: 'mcq', difficulty: i < 2 ? 1 : i < 4 ? 2 : 3, choices: ['a' + i, 'b' + i, 'c' + i, 'd' + i], answer: i % 4, topicId: 't', ...extra }));
const quiz = { id: 'z', questions: [...mk(6), { id: 'tf1', type: 'tf', answer: true }, { id: 'w1', type: 'written', modelAnswer: 'x' }] };
t('seed 0 identity', variantOf(quiz, 0) === quiz);
const v1 = variantOf(quiz, 12345), v2 = variantOf(quiz, 12345), v3 = variantOf(quiz, 999);
t('deterministic', JSON.stringify(v1) === JSON.stringify(v2));
t('different seeds differ', JSON.stringify(v1) !== JSON.stringify(v3));
t('same ids', v1.questions.map(q => q.id).sort().join() === quiz.questions.map(q => q.id).sort().join());
// الإجابة الصحيحة تتبع النص نفسه بعد الخلط
let ok = true;
for (let s = 1; s < 300; s++) for (const q of variantOf({ questions: mk(8) }, s).questions) { const o = mk(8).find(x => x.id === q.id); if (q.choices[q.answer] !== o.choices[o.answer]) ok = false; if ([...q.choices].sort().join() !== [...o.choices].sort().join()) ok = false; }
t('correct choice follows text (300 seeds)', ok);
// الأسئلة المجموعة حسب الصعوبة تبقى بالترتيب easy ثم medium ثم hard
const lv = { 1: 0, 2: 1, 3: 2 }; let mono = true;
for (let s = 1; s < 100; s++) { const d = variantOf({ questions: mk(6) }, s).questions.map(q => lv[q.difficulty]); for (let i = 1; i < d.length; i++) if (d[i] < d[i - 1]) mono = false; }
t('difficulty ramp kept', mono);
t('tf and written untouched', v1.questions.find(q => q.id === 'tf1').answer === true && !('choices' in v1.questions.find(q => q.id === 'w1')));
t('positional choices not shuffled', (() => { const q = { id: 'p', type: 'mcq', choices: ['x', 'y', 'كل ما سبق'], answer: 2 }; return variantOf({ questions: [q] }, 77).questions[0].choices.join() === 'x,y,كل ما سبق'; })());
t('positional detect', isPositional(['كلاهما']) && isPositional(['أ و ب']) && !isPositional(['كلام', 'كلمها', 'كلاسيكية']));
t('placement keeps question order', variantOf({ placement: true, questions: mk(6) }, 5).questions.map(q => q.id).join() === mk(6).map(q => q.id).join());
t('does not mutate input', JSON.stringify(quiz.questions[0].choices) === JSON.stringify(['a0', 'b0', 'c0', 'd0']));
t('actually shuffles choices over seeds', new Set(Array.from({ length: 50 }, (_, s) => variantOf({ questions: mk(1) }, s + 1).questions[0].choices.join())).size > 10);
t('newSeed nonzero', newSeed() > 0);
console.log(`quizvariant tests: ${p} passed, ${f} failed`); process.exit(f ? 1 : 0);
