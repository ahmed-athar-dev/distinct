// يولّد data/terms.json: الفصل الدراسي لكل درس (1 أو 2 أو 0 = السنة كاملة). فلسطين فقط.
// المصادر بالترتيب (الأقوى أولًا): 1) data/terms.overrides.json (خريطة الكتب الرسمية: معرّف درس أو وحدة -> 1|2|0)
// 2) سطر «المصدر: كتاب ...، الجزء الأول/الثاني» داخل نقاط الدرس 3) لاحقة معرّف الوحدة -p1/-p2 4) المرحلة الجامعية = 0.
// أي درس لا يملك مصدرًا يبقى بلا وسم (غير مُصنَّف) ويظهر في تقرير الفجوات؛ لا نخمّن.
import fs from 'node:fs';
const D = process.env.DATA_DIR || 'data';
const cur = JSON.parse(fs.readFileSync(D + '/curriculum.json', 'utf8'));
const ovPath = D + '/terms.overrides.json';
const ov = fs.existsSync(ovPath) ? JSON.parse(fs.readFileSync(ovPath, 'utf8')) : {};
const map = {}, why = { override: 0, citation: 0, topicId: 0, topicName: 0, university: 0 }, miss = {};
for (const st of cur.stages) for (const tr of st.tracks) for (const s of tr.subjects) {
  if (s.reuseTopicsOf) continue;
  for (const t of s.topics || []) for (const l of t.lessons || []) {
    let v, w;
    if (l.id in ov) [v, w] = [ov[l.id], 'override'];
    else if (t.id in ov) [v, w] = [ov[t.id], 'override'];
    else {
      const tn = /(الفصل( الدراسي)?|الجزء|الترم) (الأول|الثاني)/.exec(t.name || '');
      const src = (l.points || []).find(p => /^المصدر:.*كتاب/.test(p) && /الجزء (الأول|الثاني)/.test(p));
      const m = src && src.match(/الجزء (الأول|الثاني)/);
      if (tn) [v, w] = [tn[3] === 'الأول' ? 1 : 2, 'topicName'];
      else if (/-p1b?$/.test(t.id)) [v, w] = [1, 'topicId'];
      else if (/-p2b?$/.test(t.id)) [v, w] = [2, 'topicId'];
      else if (m) [v, w] = [m[1] === 'الأول' ? 1 : 2, 'citation'];
      else if (st.id === 'stage-university') [v, w] = [0, 'university'];
    }
    if (v === undefined) { (miss[st.id + '/' + s.id] ||= []).push(l.id); continue; }
    map[l.id] = v; why[w]++;
  }
}
fs.writeFileSync(D + '/terms.json', JSON.stringify(map));
fs.writeFileSync('/tmp/terms-missing.json', JSON.stringify(miss, null, 1));
const n = Object.keys(map).length, m = Object.values(miss).reduce((a, b) => a + b.length, 0);
console.log('terms tagged', n, why, 'unmapped', m);
