/* عيادة الأنظمة 48 ساعة — قالب اشتراكات وتجديد: محرك منطقي صرف قابل للاختبار.
   يعمل في المتصفح وNode. لا شبكة، لا إرسال تلقائي، لا قيم وهمية. */
(function (root) {
  'use strict';

  function normalizeDigits(s) {
    return String(s == null ? '' : s)
      .replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); })
      .replace(/[۰-۹]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); });
  }
  function cleanText(v) { return normalizeDigits(v).trim().replace(/\s+/g, ' '); }

  function normalizePhone(v) {
    var d = normalizeDigits(v).replace(/[^\d+]/g, '');
    if (!d) return '';
    if (d.indexOf('+966') === 0) d = '0' + d.slice(4);
    else if (d.indexOf('966') === 0 && d.length === 12) d = '0' + d.slice(3);
    else if (d.length === 9 && d[0] === '5') d = '0' + d;
    return d;
  }
  function validPhone(p) { return /^05\d{8}$/.test(p); }

  function parseAmount(v) {
    if (v == null || v === '') return { ok: false, reason: 'المبلغ ناقص' };
    if (typeof v === 'number') return isFinite(v) ? { ok: true, value: v } : { ok: false, reason: 'المبلغ غير صحيح' };
    var s = normalizeDigits(v).replace(/[,٬\s]/g, '').replace(/ر\.?س|ريال/g, '');
    if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return { ok: false, reason: 'المبلغ مكتوب كنص لا رقم: «' + cleanText(v) + '»' };
    return { ok: true, value: parseFloat(s) };
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function toISODate(y, m, d) {
    var dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
    return y + '-' + pad(m) + '-' + pad(d);
  }
  function parseDateValue(v) {
    if (v == null || v === '') return { ok: false, reason: 'التاريخ ناقص' };
    if (v instanceof Date && !isNaN(v)) return { ok: true, value: toISODate(v.getFullYear(), v.getMonth() + 1, v.getDate()) };
    if (typeof v === 'number' && v > 20000 && v < 80000) { // Excel serial
      var base = Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000;
      var d = new Date(base);
      return { ok: true, value: toISODate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()) };
    }
    var s = normalizeDigits(v).trim();
    var m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (m) { var iso = toISODate(+m[1], +m[2], +m[3]); return iso ? { ok: true, value: iso } : { ok: false, reason: 'تاريخ غير موجود: «' + s + '»' }; }
    m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/); // DD/MM/YYYY
    if (m) { var iso2 = toISODate(+m[3], +m[2], +m[1]); return iso2 ? { ok: true, value: iso2 } : { ok: false, reason: 'تاريخ غير موجود: «' + s + '»' }; }
    return { ok: false, reason: 'التاريخ غير مفهوم: «' + s + '» اكتبه مثل 2026-12-31' };
  }
  function addMonths(iso, months) {
    var p = iso.split('-').map(Number);
    var dt = new Date(Date.UTC(p[0], p[1] - 1 + months, 1));
    var last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
    return toISODate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, Math.min(p[2], last));
  }
  function addDays(iso, days) {
    var p = iso.split('-').map(Number);
    var dt = new Date(Date.UTC(p[0], p[1] - 1, p[2] + days));
    return toISODate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }
  function daysBetween(a, b) { // b - a
    return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
  }
  function todayISO(now) {
    var d = now || new Date();
    return toISODate(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }

  var HEADER_ALIASES = {
    name: ['اسم الطالب', 'الاسم', 'اسم المشترك', 'المشترك', 'الطالب', 'name'],
    phone: ['جوال ولي الأمر', 'الجوال', 'رقم الجوال', 'جوال', 'phone', 'mobile'],
    plan: ['الباقة', 'نوع الاشتراك', 'الاشتراك', 'plan'],
    start: ['تاريخ البدء', 'تاريخ البداية', 'البدء', 'start'],
    end: ['تاريخ الانتهاء', 'الانتهاء', 'تاريخ النهاية', 'end'],
    amount: ['المبلغ', 'قيمة الاشتراك', 'الإجمالي', 'amount'],
    paid: ['المدفوع', 'المسدد', 'paid'],
    status: ['الحالة', 'status'],
    notes: ['ملاحظات', 'ملاحظة', 'notes']
  };
  function mapHeaders(row) {
    var map = {};
    (row || []).forEach(function (cell, i) {
      var h = cleanText(cell);
      Object.keys(HEADER_ALIASES).forEach(function (k) {
        if (map[k] == null && HEADER_ALIASES[k].indexOf(h) >= 0) map[k] = i;
      });
    });
    return map;
  }
  function findHeaderRow(rows) {
    for (var i = 0; i < Math.min(rows.length, 6); i++) {
      var map = mapHeaders(rows[i]);
      if (map.name != null && map.end != null) return { index: i, map: map };
    }
    return null;
  }

  var STATUS_MAP = { 'نشط': 'نشط', 'فعال': 'نشط', 'مجمّد': 'مجمّد', 'مجمد': 'مجمّد', 'موقوف مؤقتًا': 'مجمّد', 'منتهي': 'منتهي', 'منتهٍ': 'منتهي', 'موقوف': 'موقوف', 'ملغي': 'موقوف' };

  function memberKey(m) { return [m.name, m.phone, m.plan, m.end].join('|'); }

  /* التحقق من صفوف خام (مصفوفات) -> مقبول / محجوز بأخطاء. لا يحفظ شيئًا. */
  function validateRows(rows, existing) {
    var found = findHeaderRow(rows);
    if (!found) return { ok: false, error: 'لم نجد صف العناوين. تأكد أن الملف فيه أعمدة: الاسم، الجوال، الباقة، تاريخ البدء، تاريخ الانتهاء، المبلغ، المدفوع، الحالة.' };
    var map = found.map;
    var seen = {};
    (existing || []).forEach(function (m) { if (!m.archived) seen[memberKey(m)] = 'موجود في النظام'; });
    var accepted = [], quarantined = [], empty = 0;
    for (var r = found.index + 1; r < rows.length; r++) {
      var row = rows[r] || [];
      var rowNo = r + 1;
      if (row.every(function (c) { return c == null || cleanText(c) === ''; })) { empty++; continue; }
      function get(k) { return map[k] == null ? null : row[map[k]]; }
      var errors = [];
      var name = cleanText(get('name'));
      if (!name) errors.push('الاسم ناقص');
      var phoneRaw = get('phone');
      var phone = normalizePhone(phoneRaw);
      if (!phone) errors.push('رقم الجوال ناقص، اكتبه كاملًا مثل 05xxxxxxxx');
      else if (!validPhone(phone)) errors.push('رقم الجوال غير صحيح: «' + cleanText(phoneRaw) + '»');
      var plan = cleanText(get('plan')) || '--';
      var start = parseDateValue(get('start'));
      if (!start.ok) errors.push('تاريخ البدء: ' + start.reason);
      var end = parseDateValue(get('end'));
      if (!end.ok) errors.push('تاريخ الانتهاء: ' + end.reason);
      if (start.ok && end.ok && end.value < start.value) errors.push('تاريخ الانتهاء قبل تاريخ البدء');
      var amount = parseAmount(get('amount'));
      if (!amount.ok) errors.push(amount.reason);
      else if (amount.value < 0) errors.push('المبلغ سالب: ' + amount.value);
      var paidRaw = get('paid');
      var paid = (paidRaw == null || paidRaw === '') ? { ok: true, value: 0 } : parseAmount(paidRaw);
      if (!paid.ok) errors.push('المدفوع: ' + paid.reason);
      else if (paid.value < 0) errors.push('المدفوع سالب: ' + paid.value);
      if (amount.ok && paid.ok && paid.value > amount.value) errors.push('المدفوع أكبر من المبلغ');
      var status = STATUS_MAP[cleanText(get('status'))] || 'نشط';
      var member = {
        id: null, name: name, phone: phone, plan: plan,
        start: start.ok ? start.value : null, end: end.ok ? end.value : null,
        amount: amount.ok ? amount.value : null, paid: paid.ok ? paid.value : null,
        status: status, notes: cleanText(get('notes')), payments: [],
        archived: false, frozenAt: null, sourceRow: rowNo
      };
      if (!errors.length) {
        var key = memberKey(member);
        if (seen[key]) errors.push('صف مكرر (' + seen[key] + ')، لن يُضاف مرة ثانية');
        else seen[key] = 'الصف ' + rowNo;
      }
      if (errors.length) quarantined.push({ row: rowNo, name: name || '--', errors: errors, raw: row.map(function (c) { return c == null ? '' : String(c); }) });
      else accepted.push(member);
    }
    return {
      ok: true, headerRow: found.index + 1, total: accepted.length + quarantined.length + empty,
      accepted: accepted, quarantined: quarantined, empty: empty
    };
  }

  /* استيراد على دفعات مع تقدم، دون تجميد الواجهة */
  function importInBatches(rows, existing, batchSize, onProgress) {
    batchSize = batchSize || 200;
    var found = findHeaderRow(rows);
    if (!found) return Promise.resolve(validateRows(rows, existing));
    var head = rows.slice(0, found.index + 1);
    var body = rows.slice(found.index + 1);
    var allAccepted = [], allQuarantined = [], empty = 0, seenExisting = (existing || []).slice();
    var i = 0;
    function step() {
      var slice = body.slice(i, i + batchSize);
      // إعادة ترقيم الصفوف: نمرر العنوان + شريحة مع إزاحة عبر صفوف فارغة وهمية للحفاظ على رقم الصف الأصلي
      var padded = head.concat(new Array(i).fill([]), slice);
      var res = validateRows(padded, seenExisting.concat(allAccepted));
      allAccepted = allAccepted.concat(res.accepted);
      allQuarantined = allQuarantined.concat(res.quarantined);
      empty += res.empty - i; // الصفوف الوهمية لا تُحسب فارغة حقيقية
      i += batchSize;
      if (onProgress) onProgress(Math.min(i, body.length), body.length);
      if (i < body.length) return new Promise(function (res2) { setTimeout(res2, 0); }).then(step);
      return { ok: true, headerRow: found.index + 1, total: allAccepted.length + allQuarantined.length + empty, accepted: allAccepted, quarantined: allQuarantined, empty: empty };
    }
    return Promise.resolve().then(step);
  }

  function dashboard(members, today) {
    var active = members.filter(function (m) { return !m.archived; });
    function isSoon(m) { var d = daysBetween(today, m.end); return m.status !== 'موقوف' && d >= 0 && d <= 7; }
    function isExpired(m) { return m.status !== 'موقوف' && daysBetween(today, m.end) < 0; }
    function isLate(m) { return m.status !== 'موقوف' && m.paid < m.amount; }
    return {
      total: active.length,
      soon: active.filter(isSoon).length,
      expired: active.filter(isExpired).length,
      latePayment: active.filter(isLate).length,
      frozen: active.filter(function (m) { return m.status === 'مجمّد'; }).length,
      archived: members.length - active.length,
      expected: active.reduce(function (s, m) { return s + (m.amount - m.paid); }, 0),
      collected: active.reduce(function (s, m) { return s + m.paid; }, 0)
    };
  }
  function filterMembers(members, opts) {
    opts = opts || {};
    var q = cleanText(opts.query || '');
    return members.filter(function (m) {
      if (!opts.showArchived && m.archived) return false;
      if (opts.bucket === 'soon') { var d = daysBetween(opts.today, m.end); if (!(m.status !== 'موقوف' && d >= 0 && d <= 7)) return false; }
      if (opts.bucket === 'expired' && !(m.status !== 'موقوف' && daysBetween(opts.today, m.end) < 0)) return false;
      if (opts.bucket === 'late' && !(m.status !== 'موقوف' && m.paid < m.amount)) return false;
      if (opts.status && m.status !== opts.status) return false;
      if (opts.plan && m.plan !== opts.plan) return false;
      if (q && (m.name.indexOf(q) < 0 && m.phone.indexOf(normalizeDigits(q).replace(/\D/g, '')) < 0)) return false;
      return true;
    }).sort(function (a, b) { return a.end < b.end ? -1 : a.end > b.end ? 1 : 0; });
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* إجراءات ترجع نسخة جديدة + سجل تدقيق، ولا تعدّل الأصل */
  function renew(member, months, paidNow, today, actor) {
    if (!(months > 0)) return { ok: false, error: 'اختر مدة التجديد' };
    if (paidNow < 0) return { ok: false, error: 'المبلغ المدفوع لا يكون سالبًا' };
    var m = clone(member);
    var from = m.end >= today ? m.end : today; // لا تضيع الأيام المتبقية، ولا تواريخ سالبة
    var newEnd = addMonths(from, months);
    if (m.lastRenewal && m.lastRenewal.to === newEnd && m.lastRenewal.at === today) {
      return { ok: false, error: 'هذا التجديد مسجل من قبل، لن نكرره' };
    }
    m.start = from; m.end = newEnd; m.status = 'نشط'; m.frozenAt = null;
    if (paidNow > 0) { m.paid += paidNow; m.payments.push({ date: today, amount: paidNow, kind: 'تجديد' }); }
    m.lastRenewal = { at: today, to: newEnd, months: months };
    return { ok: true, member: m, audit: { at: today, actor: actor || '--', action: 'تجديد', member: m.name, detail: 'حتى ' + newEnd + (paidNow ? '، دفعة ' + paidNow : '') } };
  }
  function addPayment(member, amount, today, actor) {
    if (!(amount > 0)) return { ok: false, error: 'اكتب مبلغًا أكبر من صفر' };
    var m = clone(member);
    m.paid += amount;
    m.payments.push({ date: today, amount: amount, kind: 'دفعة' });
    return { ok: true, member: m, audit: { at: today, actor: actor || '--', action: 'تسجيل دفعة', member: m.name, detail: String(amount) } };
  }
  function freeze(member, today, actor) {
    if (member.status === 'مجمّد') return { ok: false, error: 'الاشتراك موقوف مؤقتًا من قبل' };
    var m = clone(member);
    m.status = 'مجمّد'; m.frozenAt = today;
    return { ok: true, member: m, audit: { at: today, actor: actor || '--', action: 'إيقاف مؤقت (تجميد)', member: m.name, detail: 'تبقّى ' + Math.max(0, daysBetween(today, m.end)) + ' يومًا محفوظة' } };
  }
  function unfreeze(member, today, actor) {
    if (member.status !== 'مجمّد') return { ok: false, error: 'الاشتراك ليس موقوفًا مؤقتًا' };
    var m = clone(member);
    var frozenDays = m.frozenAt ? Math.max(0, daysBetween(m.frozenAt, today)) : 0;
    m.end = addDays(m.end, frozenDays); // أيام التجميد لا تُستهلك
    m.status = 'نشط'; m.frozenAt = null;
    return { ok: true, member: m, audit: { at: today, actor: actor || '--', action: 'إعادة تشغيل بعد تجميد', member: m.name, detail: 'أُضيف ' + frozenDays + ' يوم تجميد، الانتهاء ' + m.end } };
  }
  function stop(member, today, actor) {
    var m = clone(member); m.status = 'موقوف';
    return { ok: true, member: m, audit: { at: today, actor: actor || '--', action: 'إيقاف', member: m.name, detail: '' } };
  }
  function setArchived(member, archived, today, actor) {
    var m = clone(member); m.archived = !!archived;
    return { ok: true, member: m, audit: { at: today, actor: actor || '--', action: archived ? 'أرشفة' : 'إعادة من الأرشيف', member: m.name, detail: '' } };
  }

  function whatsappDraft(member) {
    var due = member.amount - member.paid;
    var text = 'السلام عليكم، نذكّركم بأن اشتراك ' + member.name + ' (' + member.plan + ') ينتهي بتاريخ ' + member.end + '.';
    if (due > 0) text += ' والمتبقي من المبلغ ' + due + ' ريال.';
    text += ' يسعدنا خدمتكم، ويمكنكم التواصل معنا لتجديد الاشتراك. شكرًا لكم.';
    return text;
  }
  function whatsappLink(member) {
    if (!validPhone(member.phone)) return null;
    return 'https://wa.me/966' + member.phone.slice(1) + '?text=' + encodeURIComponent(whatsappDraft(member));
  }

  /* ---- CSV ---- */
  function parseCsv(text) {
    var rows = [], row = [], cur = '', inQ = false;
    text = String(text).replace(/^\uFEFF/, '');
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (inQ) {
        if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
        else if (c === '"') inQ = false;
        else cur += c;
      } else if (c === '"') inQ = true;
      else if (c === ',' || c === ';' || c === '\t') { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cur); cur = ''; rows.push(row); row = [];
      } else cur += c;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows;
  }

  /* ---- XLSX قراءة وكتابة دون مكتبات ---- */
  function crc32(bytes) {
    var table = crc32._t;
    if (!table) {
      table = crc32._t = [];
      for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; }
    }
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) crc = table[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function zipStored(files) { // files: [{name, data:Uint8Array}]
    var enc = new TextEncoder();
    var chunks = [], central = [], offset = 0;
    files.forEach(function (f) {
      var name = enc.encode(f.name), crc = crc32(f.data), size = f.data.length;
      var local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true);
      local.setUint16(6, 0x0800, true); // UTF-8
      local.setUint32(14, crc, true); local.setUint32(18, size, true); local.setUint32(22, size, true);
      local.setUint16(26, name.length, true);
      chunks.push(new Uint8Array(local.buffer), name, f.data);
      var cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true);
      cen.setUint16(8, 0x0800, true);
      cen.setUint32(16, crc, true); cen.setUint32(20, size, true); cen.setUint32(24, size, true);
      cen.setUint16(28, name.length, true); cen.setUint32(42, offset, true);
      central.push(new Uint8Array(cen.buffer), name);
      offset += 30 + name.length + size;
    });
    var centralSize = central.reduce(function (s, c) { return s + c.length; }, 0);
    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, centralSize, true); end.setUint32(16, offset, true);
    var all = chunks.concat(central, [new Uint8Array(end.buffer)]);
    var total = all.reduce(function (s, c) { return s + c.length; }, 0);
    var out = new Uint8Array(total), pos = 0;
    all.forEach(function (c) { out.set(c, pos); pos += c.length; });
    return out;
  }
  function xmlEscape(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function colName(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }

  function buildXlsx(rows, sheetName) {
    var enc = new TextEncoder();
    var sheetRows = rows.map(function (row, r) {
      var cells = row.map(function (v, c) {
        var ref = colName(c) + (r + 1);
        if (v == null || v === '') return '';
        if (typeof v === 'number' && isFinite(v)) return '<c r="' + ref + '"><v>' + v + '</v></c>';
        return '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + xmlEscape(v) + '</t></is></c>';
      }).join('');
      return '<row r="' + (r + 1) + '">' + cells + '</row>';
    }).join('');
    var sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0" rightToLeft="1"/></sheetViews><sheetData>' + sheetRows + '</sheetData></worksheet>';
    var workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="' + xmlEscape(sheetName || 'المشتركون') + '" sheetId="1" r:id="rId1"/></sheets></workbook>';
    var contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>';
    var rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
    var wbRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>';
    return zipStored([
      { name: '[Content_Types].xml', data: enc.encode(contentTypes) },
      { name: '_rels/.rels', data: enc.encode(rels) },
      { name: 'xl/workbook.xml', data: enc.encode(workbook) },
      { name: 'xl/_rels/workbook.xml.rels', data: enc.encode(wbRels) },
      { name: 'xl/worksheets/sheet1.xml', data: enc.encode(sheet) }
    ]);
  }

  function unzipEntries(buffer) {
    var bytes = new Uint8Array(buffer);
    var view = new DataView(buffer);
    var eocd = -1;
    for (var i = bytes.length - 22; i >= 0 && i > bytes.length - 66000; i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('الملف ليس Excel صحيحًا (.xlsx)');
    var count = view.getUint16(eocd + 10, true);
    var pos = view.getUint32(eocd + 16, true);
    var dec = new TextDecoder();
    var entries = {};
    for (var n = 0; n < count; n++) {
      if (view.getUint32(pos, true) !== 0x02014b50) break;
      var method = view.getUint16(pos + 10, true);
      var compSize = view.getUint32(pos + 20, true);
      var nameLen = view.getUint16(pos + 28, true);
      var extraLen = view.getUint16(pos + 30, true);
      var commentLen = view.getUint16(pos + 32, true);
      var localOffset = view.getUint32(pos + 42, true);
      var name = dec.decode(bytes.slice(pos + 46, pos + 46 + nameLen));
      var lNameLen = view.getUint16(localOffset + 26, true);
      var lExtraLen = view.getUint16(localOffset + 28, true);
      var dataStart = localOffset + 30 + lNameLen + lExtraLen;
      entries[name] = { method: method, data: bytes.slice(dataStart, dataStart + compSize) };
      pos += 46 + nameLen + extraLen + commentLen;
    }
    return entries;
  }
  function inflate(entry) {
    if (entry.method === 0) return Promise.resolve(entry.data);
    if (entry.method !== 8) return Promise.reject(new Error('طريقة ضغط غير مدعومة في ملف Excel'));
    var stream = new DecompressionStream('deflate-raw');
    var writer = stream.writable.getWriter();
    writer.write(entry.data); writer.close();
    return new Response(stream.readable).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  function xmlText(xml) {
    var out = [], re = /<t[^>]*>([^<]*)<\/t>/g, m;
    while ((m = re.exec(xml))) out.push(m[1]);
    return out.join('')
      .replace(/&#x([0-9a-fA-F]+);/g, function (_, h) { return String.fromCodePoint(parseInt(h, 16)); })
      .replace(/&#(\d+);/g, function (_, d) { return String.fromCodePoint(parseInt(d, 10)); })
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  }
  function parseXlsx(buffer) {
    var entries = unzipEntries(buffer);
    var dec = new TextDecoder();
    var sheetName = Object.keys(entries).filter(function (k) { return /^xl\/worksheets\/sheet\d+\.xml$/.test(k); }).sort()[0];
    if (!sheetName) return Promise.reject(new Error('لم نجد ورقة بيانات في ملف Excel'));
    var sharedP = entries['xl/sharedStrings.xml']
      ? inflate(entries['xl/sharedStrings.xml']).then(function (b) {
          var xml = dec.decode(b), list = [];
          xml.split(/<si>/).slice(1).forEach(function (part) { list.push(xmlText(part.split('</si>')[0])); });
          return list;
        })
      : Promise.resolve([]);
    return Promise.all([sharedP, inflate(entries[sheetName])]).then(function (res) {
      var shared = res[0], xml = dec.decode(res[1]);
      var rows = [];
      var rowRe = /<row[^>]*>([\s\S]*?)<\/row>/g, rm;
      while ((rm = rowRe.exec(xml))) {
        var row = [], cellRe = /<c\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, cm;
        while ((cm = cellRe.exec(rm[1]))) {
          var attrs = cm[1], inner = cm[2] || '';
          var ref = (attrs.match(/r="([A-Z]+)\d+"/) || [])[1] || '';
          var col = 0;
          for (var i = 0; i < ref.length; i++) col = col * 26 + (ref.charCodeAt(i) - 64);
          col -= 1;
          var type = (attrs.match(/t="([^"]+)"/) || [])[1];
          var vMatch = inner.match(/<v>([^<]*)<\/v>/);
          var value = null;
          if (type === 's' && vMatch) value = shared[parseInt(vMatch[1], 10)];
          else if (type === 'inlineStr') value = xmlText(inner);
          else if (type === 'str' && vMatch) value = vMatch[1];
          else if (vMatch) { var num = parseFloat(vMatch[1]); value = isNaN(num) ? vMatch[1] : num; }
          if (col >= 0) row[col] = value;
        }
        for (var j = 0; j < row.length; j++) if (row[j] === undefined) row[j] = null;
        rows.push(row);
      }
      return rows;
    });
  }

  function exportRows(members) {
    var head = ['اسم المشترك', 'رقم الجوال', 'الباقة', 'تاريخ البدء', 'تاريخ الانتهاء', 'المبلغ', 'المدفوع', 'المتبقي', 'الحالة', 'مؤرشف', 'ملاحظات'];
    var body = members.map(function (m) {
      return [m.name, m.phone, m.plan, m.start, m.end, m.amount, m.paid, m.amount - m.paid, m.status, m.archived ? 'نعم' : 'لا', m.notes || ''];
    });
    return [head].concat(body);
  }
  function errorReportRows(quarantined) {
    return [['رقم الصف في الملف', 'الاسم كما ورد', 'سبب عدم الإضافة — ماذا تصحح؟']]
      .concat(quarantined.map(function (q) { return [q.row, q.name, q.errors.join('؛ ')]; }));
  }

  var api = {
    normalizeDigits: normalizeDigits, cleanText: cleanText, normalizePhone: normalizePhone, validPhone: validPhone,
    parseAmount: parseAmount, parseDateValue: parseDateValue, addMonths: addMonths, addDays: addDays,
    daysBetween: daysBetween, todayISO: todayISO, validateRows: validateRows, importInBatches: importInBatches,
    dashboard: dashboard, filterMembers: filterMembers, renew: renew, addPayment: addPayment,
    freeze: freeze, unfreeze: unfreeze, stop: stop, setArchived: setArchived,
    whatsappDraft: whatsappDraft, whatsappLink: whatsappLink, parseCsv: parseCsv,
    buildXlsx: buildXlsx, parseXlsx: parseXlsx, exportRows: exportRows, errorReportRows: errorReportRows
  };
  root.ClinicCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
