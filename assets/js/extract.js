// استخراج نص محلي من ملف مختار (TXT وCSV وDOCX) دون رفع الملف.
// لا مكتبات خارجية: يستخدم DecompressionStream وDOMParser المدمجين في المتصفح.
// الملف الأصلي يبقى على الجهاز؛ النص المختار فقط يُرسل لاحقًا إلى المدرس.
const Extract = (() => {
  const MAX_FILE = 3 * 1024 * 1024;          // حجم الملف المضغوط
  const MAX_XML = 6 * 1024 * 1024;           // أقصى حجم لـ document.xml بعد فك الضغط (يُفرض أثناء القراءة)
  const MAX_TEXT = 200000;                    // أقصى نص مستخرج محفوظ في الذاكرة
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

  class ExtractError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
  const fail = (code, msg) => { throw new ExtractError(code, msg); };

  const u16 = (v, o) => v.getUint16(o, true);
  const u32 = (v, o) => v.getUint32(o, true);

  async function inflateRaw(bytes, limit) {
    if (typeof DecompressionStream === 'undefined') fail('unsupported', 'المتصفح لا يدعم فك الضغط');
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    // الكتابة لا تُنتظر قبل القراءة لتجنب التعليق مع الضغط العالي
    const writing = writer.write(bytes).then(() => writer.close()).catch(() => {});
    const reader = ds.readable.getReader();
    const chunks = []; let total = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > limit) { await reader.cancel().catch(() => {}); fail('too_big', 'محتوى الملف بعد فك الضغط كبير جدًا'); }
        chunks.push(value);
      }
    } catch (e) {
      if (e instanceof ExtractError) throw e;
      fail('corrupt', 'تعذر فك ضغط الملف');
    }
    await writing;
    const out = new Uint8Array(total); let p = 0;
    for (const c of chunks) { out.set(c, p); p += c.length; }
    return out;
  }

  // يقرأ الدليل المركزي لملف ZIP ويعيد بيانات العضو المطلوب
  async function zipMember(buf, wanted) {
    const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    let eocd = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
      if (u32(v, i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) fail('corrupt', 'الملف ليس DOCX صالحًا');
    const count = u16(v, eocd + 10), cdSize = u32(v, eocd + 12), cdOff = u32(v, eocd + 16);
    if (count === 0xFFFF || cdSize === 0xFFFFFFFF || cdOff === 0xFFFFFFFF) fail('unsupported', 'صيغة ZIP64 غير مدعومة');
    if (count > 5000) fail('corrupt', 'عدد الأعضاء في الملف غير معقول');
    let p = cdOff;
    for (let n = 0; n < count; n++) {
      if (p + 46 > buf.length || u32(v, p) !== 0x02014b50) fail('corrupt', 'الدليل المركزي تالف');
      const flags = u16(v, p + 8), method = u16(v, p + 10);
      const csize = u32(v, p + 20), usize = u32(v, p + 24);
      const nlen = u16(v, p + 28), elen = u16(v, p + 30), clen = u16(v, p + 32), lho = u32(v, p + 42);
      const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nlen));
      if (name === wanted) {
        if (flags & 1) fail('encrypted', 'الملف محمي بكلمة سر');
        if (csize === 0xFFFFFFFF || usize === 0xFFFFFFFF) fail('unsupported', 'صيغة ZIP64 غير مدعومة');
        if (usize > MAX_XML) fail('too_big', 'محتوى الملف بعد فك الضغط كبير جدًا');
        if (lho + 30 > buf.length || u32(v, lho) !== 0x04034b50) fail('corrupt', 'رأس العضو تالف');
        const start = lho + 30 + u16(v, lho + 26) + u16(v, lho + 28);
        if (start + csize > buf.length) fail('corrupt', 'بيانات العضو خارج الملف');
        const data = buf.subarray(start, start + csize);
        if (method === 0) {
          if (data.length > MAX_XML) fail('too_big', 'محتوى الملف بعد فك الضغط كبير جدًا');
          return data;
        }
        if (method !== 8) fail('unsupported', 'طريقة ضغط غير مدعومة');
        return inflateRaw(data, MAX_XML);
      }
      p += 46 + nlen + elen + clen;
    }
    return null;
  }

  function paraText(p) {
    let s = '';
    const walk = n => {
      for (const c of n.childNodes) {
        if (c.nodeType !== 1 || c.namespaceURI !== W) continue;
        const t = c.localName;
        if (t === 't') s += c.textContent;
        else if (t === 'tab') s += '\t';
        else if (t === 'br' || t === 'cr') s += '\n';
        else if (t === 'noBreakHyphen') s += '-';
        else if (t === 'pPr' || t === 'rPr' || t === 'instrText' || t === 'delText' || t === 'del') continue;
        else walk(c);
      }
    };
    walk(p);
    return s;
  }

  // يمشي على الجسم بترتيب المستند: فقرات وجداول (صف = خلايا مفصولة بـ « | »)
  function blocks(parent, out, depth) {
    if (depth > 8) return;
    for (const c of parent.childNodes) {
      if (c.nodeType !== 1 || c.namespaceURI !== W) continue;
      const t = c.localName;
      if (t === 'p') { const s = paraText(c).trim(); if (s) out.push(s); }
      else if (t === 'tbl') {
        for (const tr of c.childNodes) {
          if (tr.nodeType !== 1 || tr.namespaceURI !== W || tr.localName !== 'tr') continue;
          const cells = [];
          for (const tc of tr.childNodes) {
            if (tc.nodeType !== 1 || tc.namespaceURI !== W || tc.localName !== 'tc') continue;
            const inner = []; blocks(tc, inner, depth + 1);
            cells.push(inner.join(' ').trim());
          }
          const row = cells.join(' | ').trim();
          if (row.replace(/[|\s]/g, '')) out.push(row);
        }
      } else if (t === 'sdt' || t === 'sdtContent' || t === 'body' || t === 'smartTag') blocks(c, out, depth + 1);
    }
  }

  async function docx(file) {
    const buf = new Uint8Array(await file.arrayBuffer());
    const xmlBytes = await zipMember(buf, 'word/document.xml');
    if (!xmlBytes) fail('corrupt', 'الملف ليس DOCX صالحًا');
    const xml = new TextDecoder('utf-8', { fatal: false }).decode(xmlBytes);
    // لا نقبل تعريفات DOCTYPE/ENTITY إطلاقًا
    if (/<!DOCTYPE|<!ENTITY/i.test(xml.slice(0, 4096)) || /<!ENTITY/i.test(xml)) fail('unsafe', 'ملف غير آمن');
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) fail('corrupt', 'تعذر قراءة محتوى الملف');
    const body = doc.getElementsByTagNameNS(W, 'body')[0];
    if (!body) fail('corrupt', 'لا يوجد نص في الملف');
    const out = []; blocks(body, out, 0);
    return out.join('\n');
  }

  // PDF: pdf.js (Apache-2.0) محلي على الموقع نفسه، يُحمَّل عند اختيار PDF فقط، ويعمل على جهازك بلا رفع. نصوص فقط (لا OCR للصور الممسوحة).
  async function pdf(file) {
    let lib;
    try { lib = await import('../vendor/pdfjs/pdf.min.mjs'); } catch (e) { fail('pdf', 'تعذر تحميل قارئ PDF. تحقق من الاتصال وأعد المحاولة'); }
    lib.GlobalWorkerOptions.workerSrc = new URL('assets/vendor/pdfjs/pdf.worker.min.mjs', document.baseURI).href;
    let doc;
    try { doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, enableXfa: false, disableFontFace: true }).promise; }
    catch (e) { fail('corrupt', /password/i.test(String(e && e.name || e && e.message)) ? 'ملف PDF محمي بكلمة سر' : 'ملف PDF غير صالح'); }
    const out = [], pages = Math.min(doc.numPages, 80);
    for (let i = 1; i <= pages; i++) {
      const c = await (await doc.getPage(i)).getTextContent();
      out.push(c.items.map(x => x.str).join(' '));
      if (out.join('\n').length > MAX_TEXT * 2) break;
    }
    const t = out.join('\n').trim();
    if (!t) fail('empty', 'لا نص في هذا PDF (قد يكون صفحات ممسوحة كصور)');
    return t;
  }

  async function plain(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    // UTF-16 مع BOM
    if (bytes[0] === 0xFF && bytes[1] === 0xFE) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
    if (bytes[0] === 0xFE && bytes[1] === 0xFF) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    const s = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    // علامة الاستبدال بكثرة تعني ترميزًا غير UTF-8
    const bad = (s.match(/\uFFFD/g) || []).length;
    if (bad > 3 && bad / Math.max(1, s.length) > 0.01) fail('encoding', 'ترميز الملف غير UTF-8');
    return s.replace(/^\uFEFF/, '');
  }

  async function run(file) {
    if (!file) fail('none', 'لا يوجد ملف');
    if (file.size > MAX_FILE) fail('too_big', 'الملف أكبر من 3 ميغابايت');
    if (file.size === 0) fail('empty', 'الملف فارغ');
    const name = (file.name || '').toLowerCase();
    let text;
    if (name.endsWith('.docx')) text = await docx(file);
    else if (name.endsWith('.txt') || name.endsWith('.csv')) text = await plain(file);
    else if (name.endsWith('.pdf')) text = await pdf(file);
    else fail('type', 'نوع الملف غير مدعوم');
    text = text.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
    if (!text) fail('empty', 'لم أجد نصًا في الملف');
    const total = text.length;
    if (total > MAX_TEXT) text = text.slice(0, MAX_TEXT);
    return { text, total_chars: total, kept_chars: text.length };
  }

  // اختيار مقطع ≤ limit حرفًا الأقرب لكلمات السؤال (تطابق كلمات حرفي، لا فهم دلالي).
  const norm = s => s.replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase();
  const STOP = new Set(['ما', 'ماذا', 'من', 'في', 'على', 'عن', 'الى', 'هل', 'كم', 'هو', 'هي', 'هذا', 'هذه', 'متى', 'اين', 'كيف', 'لماذا', 'الذي', 'التي', 'و', 'او']);
  function pickExcerpt(text, question, limit) {
    if (text.length <= limit) return { excerpt: text, whole: true, matched: null };
    const words = [...new Set(norm(question).split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1 && !STOP.has(w)))];
    // وحدات: أسطر، وتُقطع الطويلة
    const units = [];
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      for (let i = 0; i < line.length; i += limit) units.push(line.slice(i, i + limit));
    }
    const score = u => { const n = norm(u); let s = 0; for (const w of words) if (n.includes(w)) s++; return s; };
    let best = { s: -1, i: 0 };
    for (let i = 0; i < units.length; i++) { const s = score(units[i]); if (s > best.s) best = { s, i }; }
    // نوسّع المقطع بالأسطر المجاورة ضمن الحد
    let a = best.i, b = best.i, len = units[best.i].length;
    for (;;) {
      let grew = false;
      if (b + 1 < units.length && len + 1 + units[b + 1].length <= limit) { b++; len += 1 + units[b].length; grew = true; }
      if (a - 1 >= 0 && len + 1 + units[a - 1].length <= limit) { a--; len += 1 + units[a].length; grew = true; }
      if (!grew) break;
    }
    return { excerpt: units.slice(a, b + 1).join('\n'), whole: false, matched: best.s };
  }

  return { run, pickExcerpt, ExtractError, MAX_FILE, MAX_XML };
})();
if (typeof window !== 'undefined') window.Extract = Extract;
