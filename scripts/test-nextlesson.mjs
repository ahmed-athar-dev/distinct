const { lessonNeighbors: n } = await import('../assets/js/nextlesson.js');
let p = 0, f = 0; const t = (m, c) => c ? p++ : (f++, console.log('FAIL ' + m));
const cur = { stages: [{ tracks: [{ subjects: [
  { id: 's', topics: [{ id: 't1', lessons: [{ id: 'a' }, { id: 'h', hidden: true }, { id: 'b' }] }, { id: 't0', lessons: [] }, { id: 't2', lessons: [{ id: 'c' }] }] },
  { id: 'alias', sharedAlias: true, topics: [{ id: 't1', lessons: [{ id: 'a' }] }] }] }] }] };
t('first', n(cur, 'a').next.lesson.id === 'b' && n(cur, 'a').prev === null && n(cur, 'a').position === 1);
t('hidden skipped', n(cur, 'a').total === 3);
t('cross topic', n(cur, 'b').next.lesson.id === 'c' && n(cur, 'b').nextTopicChanged === true);
t('same topic flag', n(cur, 'a').nextTopicChanged === false);
t('last', n(cur, 'c').next === null && n(cur, 'c').prev.lesson.id === 'b');
t('alias ignored', n(cur, 'a').subject.id === 's');
t('missing', n(cur, 'zz') === null);
console.log(`nextlesson tests: ${p} passed, ${f} failed`); process.exit(f ? 1 : 0);
