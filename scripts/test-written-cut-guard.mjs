import assert from 'node:assert/strict';
import { cutFields, findWrittenCuts, newWrittenCuts } from './written-cut-guard.mjs';
const Q = (modelAnswer, explain='') => ({id:'item', type:'written', modelAnswer, explain});
const label = 'الإجابة النموذجية: ';
const checks = [
  ['PS independent 400-unit answer', Q('أ'.repeat(399)+'؟'), 'شرح مستقل للنص', []],
  ['PS exact cap with lost letters', Q('أ'.repeat(400)), 'أ'.repeat(400)+'نص', ['modelAnswer']],
  ['JO exact model and preview caps', Q('ب'.repeat(400),label+'ب'.repeat(200)), 'ب'.repeat(401), ['modelAnswer','explain']],
  ['JO terminal-period-only at 400', Q('ب'.repeat(400)), 'ب'.repeat(400)+'.', []],
  ['JO terminal period not at a cap', Q('الإجابة كاملة'), 'الإجابة كاملة.', []],
  ['JO 200-unit preview ends at word boundary', Q('جواب مستقل',label+'ب'.repeat(200)), 'ب'.repeat(200)+' كلمة تالية', []],
  ['JO 200-unit preview omitted only whitespace', Q('جواب مستقل',label+'ب'.repeat(200)), 'ب'.repeat(200)+' ', []],
  ['JO short explicitly labelled authored preview', Q('جواب مستقل',label+'تمهيد الدرس'), 'تمهيد الدرس وفيه تفاصيل', []],
  ['JO label inside prose is not generator prefix', Q('جواب مستقل','تمهيد '+label+'ب'.repeat(200)), 'ب'.repeat(201), []],
  ['JO combining mark at a cut', Q('جواب مستقل',label+'ب'.repeat(199)+'ش'), 'ب'.repeat(199)+'شّرح', ['explain']],
  ['EG short complete authored answer', Q('عيد الفطر وعيد الأضحى.'), 'عيد الفطر وعيد الأضحى يومان يفرح فيهما المسلمون.', []],
  ['EG omitted digit after an exact cap', Q('أ'.repeat(400)), 'أ'.repeat(400)+'9', ['modelAnswer']],
  ['EG real UTF-16 cap with a supplementary character', Q('أ'.repeat(398)+'🌿'), 'أ'.repeat(398)+'🌿يتبع', ['modelAnswer']],
  ['non-written records excluded', {...Q('ب'.repeat(400)),type:'mcq'}, 'ب'.repeat(401), []],
];
for (const [name,q,summary,expected] of checks) assert.deepEqual(cutFields(q,summary),expected,name);
const long='ب'.repeat(401), lessons=new Map([['L',{summary:long}]]), quiz=(id,q,lessonId='L')=>({id,lessonId,questions:[q]});
const bad=Q(long.slice(0,400));
for (const e of ['ps','jo','eg']) {
  const {hits,covered,unbound}=findWrittenCuts(e,[quiz('z',bad),quiz('no-link',bad,null)],lessons);
  const key=`${e}/z/item/modelAnswer`;
  assert.equal(covered,1); assert.equal(unbound,1);
  assert.deepEqual([...hits.keys()],[key]);
  assert.deepEqual(newWrittenCuts(hits,Object.fromEntries(hits)),[]);
  const swap=findWrittenCuts(e,[quiz('z',Q(long)),quiz('new',bad)],lessons).hits;
  assert.equal(swap.size,hits.size);
  assert.deepEqual(newWrittenCuts(swap,Object.fromEntries(hits)),[`${e}/new/item/modelAnswer`]);
  assert.deepEqual(newWrittenCuts(hits,{[key]:'different'}),[key]);
  const differentField=findWrittenCuts(e,[quiz('z',Q(long,label+long.slice(0,200)))],lessons).hits;
  assert.deepEqual(newWrittenCuts(differentField,Object.fromEntries(hits)),[`${e}/z/item/explain`]);
  assert.throws(()=>findWrittenCuts(e,[quiz('z',bad,'absent')],lessons),/No canonical summary/);
}
console.log('Written cut guard PASS: 14 boundary fixtures, edition-specific IDs, same-count swaps, changed text, separate fields, unbound and broken joins.');
