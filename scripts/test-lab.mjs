// يختبر منطق المختبر ويتحقق أن حل كل تمرين يجتاز اختباراته فعلًا (بتشغيل python3 محليًا) — node scripts/test-lab.mjs
import fs from 'node:fs'; import { spawnSync } from 'node:child_process';
const mem = new Map(); globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
const L = await import('../assets/js/lab.js');
let pass = 0, fail = 0; const t = (n, c) => { c ? pass++ : (fail++, console.log('FAIL ' + n)); };
const data = JSON.parse(fs.readFileSync('data/lab/exercises.json', 'utf8')).exercises;
const ids = new Set(data.map(e => e.id)); t('unique ids', ids.size === data.length);
for (const e of data) {
  t(e.id + ' fields', e.title && e.task && e.starter != null && e.solution && e.tests?.length);
  const results = e.tests.map(tc => {
    const code = e.solution + '\n' + (tc.append || '');
    const pre = tc.stdin ? `import sys,io\nsys.stdin=io.StringIO(${JSON.stringify(tc.stdin.join('\n') + '\n')})\n` : '';
    const r = spawnSync('python3', ['-c', pre + code], { encoding: 'utf8', timeout: 8000 });
    return { ok: r.status === 0, stdout: r.stdout, error: r.stderr };
  });
  const j = L.judge(e.tests, results); t(e.id + ' solution passes', j.ok);
  // الشيفرة المبدئية لا تجتاز الاختبارات (لا تمرين محلول مسبقًا)
  const r0 = e.tests.map(tc => { const r = spawnSync('python3', ['-c', e.starter + '\n' + (tc.append || '')], { encoding: 'utf8', input: (tc.stdin || []).join('\n') + '\n', timeout: 8000 }); return { ok: r.status === 0, stdout: r.stdout, error: r.stderr }; });
  t(e.id + ' starter does not pass', !L.judge(e.tests, r0).ok);
}
const tb = "Traceback (most recent call last):\n  File \"<exec>\", line 3, in <module>\nNameError: name 'x' is not defined";
const x = L.explainError(tb); t('NameError type', x.type === 'NameError' && x.line === 3 && x.message.includes("'x'"));
t('SyntaxError', L.explainError('  File "<exec>", line 2\n    print(1\n         ^\nSyntaxError: \'(\' was never closed').type === 'SyntaxError');
t('ZeroDivision', L.explainError('Traceback...\n  File "<exec>", line 1, in <module>\nZeroDivisionError: division by zero').type === 'ZeroDivisionError');
t('empty', L.explainError('') === null);
t('norm', L.norm('a  \r\nb \n') === 'a\nb');
t('judge mismatch', !L.judge([{ expect: '1' }], [{ ok: true, stdout: '2' }]).ok);
t('judge error fails', !L.judge([{ expect: '' }], [{ ok: false, stdout: '', error: 'x' }]).ok);
const r1 = L.recordLab('a', false), r2 = L.recordLab('a', false), r3 = L.recordLab('a', false);
t('solution after 3 fails', !L.canShowSolution(r2) && L.canShowSolution(r3));
t('solved sticks', L.recordLab('a', true).solved && L.recordLab('a', false).solved);
console.log(`lab tests: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
