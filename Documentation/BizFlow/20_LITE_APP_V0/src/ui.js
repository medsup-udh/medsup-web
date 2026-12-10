/* BizFlow Lite — screens. Hash routes use plain names (no slashes): jobs, job-ID, doc-ID, pay-ID, customers, cust-ID, new, reports, rep-ar|rc|tax, setup. */
(function (root) {
  'use strict';
  var BF = root.BF, E = BF.E, esc = BF.esc, th = BF.thDate, fm = E.fmt, D = BF.docs, S;
  var app = document.getElementById('app');
  var ST = { filter: 'all', q: '', month: BF.today().slice(0, 7), nf: { cust: '', po: '', start: 'QT' }, busy: false };
  var IC = {
    jobs: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M8.5 13h7M8.5 17h5"/>',
    customers: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.8a3.4 3.4 0 0 1 0 6.4M18 14.8c1.9.7 3.1 2.4 3.5 5.2"/>',
    new: '<path d="M12 5v14M5 12h14"/>', reports: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    setup: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"/>'
  };
  function ic(n) { return '<svg viewBox="0 0 24 24">' + IC[n] + '</svg>'; }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function val(id) { var e = document.getElementById(id); return e ? (e.type === 'checkbox' ? e.checked : e.value) : ''; }
  function toast(msg, ms) { var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(function () { t.remove(); }, ms || 3200); }
  function go(h) { if (location.hash === '#' + h) render(); else location.hash = h; }
  function modal(html) { closeModal(); var m = document.createElement('div'); m.className = 'modal'; m.id = 'modal'; m.innerHTML = '<div class="box">' + html + '</div>'; document.body.appendChild(m); return m; }
  function closeModal() { var m = document.getElementById('modal'); if (m) m.remove(); }
  function ask(title, body, ok, withText, minLen) {
    return new Promise(function (res) {
      var m = modal('<h3>' + esc(title) + '</h3><div class="muted small" style="margin-bottom:10px">' + body + '</div>' + (withText ? '<textarea id="ask-t" placeholder="เหตุผล (อย่างน้อ ' + minLen + ' ตัวอักษร)"></textarea><div class="tiny muted" id="ask-n"></div>' : '') + '<div class="row" style="margin-top:12px"><button class="btn grow" data-x="no">ยกเลิก</button><button class="btn p grow" data-x="ok">' + esc(ok) + '</button></div>');
      m.onclick = function (e) { var x = e.target.getAttribute && e.target.getAttribute('data-x'); if (x === 'no' || e.target === m) { closeModal(); res(null); } else if (x === 'ok') { var v = withText ? $('#ask-t').value.trim() : true; if (withText && v.length < minLen) { $('#ask-n').textContent = 'ต้องมีอย่างน้อย ' + minLen + ' ตัวอักษร'; $('#ask-n').style.color = 'var(--bad)'; return; } closeModal(); res(v); } };
      if (withText) setTimeout(function () { $('#ask-t').focus(); }, 50);
    });
  }
  function money(x) { return fm(x == null ? '0.00' : x); }
  function badge(tone, text) { return '<span class="b ' + tone + '">' + esc(text) + '</span>'; }
  function guard(fn) { return async function (el, ev) { if (ST.busy) return; ST.busy = true; try { await fn(el, ev); } catch (e) { if (!e.code) console.error(e); toast(e.message || 'เกิดข้อผิดพลาด', 5000); } finally { ST.busy = false; } }; }
  function lastActivity(j) { var t = j.createdAt || 0; BF.jobDocs(j.id).forEach(function (d) { t = Math.max(t, d.issuedAt || 0, d.updatedAt || 0, d.createdAt || 0); }); return t; }
  function dtype(t) { return { QT: 'ใบเสนอราคา', INV: 'ใบกำกับภาษี', RC: 'ใบเสร็จรับเงิน' }[t]; }
  function statusBadge(d) {
    if (d.status === 'draft') return badge('draft', 'ฉบับร่าง'); if (d.status === 'cancelled') return badge('cancel', 'ยกเลิก'); if (d.status === 'superseded') return badge('draft', 'ถูกแทนที่');
    if (d.type === 'INV') { var s = BF.invState(d); if (s.status === 'PAID') return badge('paid', 'ชำระครบ'); if (s.overdue) return badge('over', 'เกินกำหนด ' + s.overdueDays + ' วัน'); if (s.status === 'PARTIAL') return badge('part', 'ชำระบางส่วน'); return badge('issued', 'รอรับเงิน'); }
    return badge('issued', 'ออกแล้ว');
  }
  function hist(docId) { return S.audit.filter(function (a) { return a.docId === docId || a.related === docId; }).slice().reverse().map(function (a) { var t = new Date(a.ts); var tt = BF.thDate(t.toISOString().slice(0, 10), true) + ' ' + t.toTimeString().slice(0, 5); var names = { 'DOCUMENT.ISSUED': 'ออกเอกสาร', 'DOCUMENT.CANCELLED': 'ยกเลิก', 'DOCUMENT.SUPERSEDED': 'ถูกแทนที่ด้วยฉบับใหม่', 'DOCUMENT.DRAFT_CREATED': 'สร้างฉบับร่าง', 'PAYMENT.RECORDED': 'บันทึกรับเงิน', 'PAYMENT.REVERSED': 'กลับรายการรับเงิน', 'ALLOCATION.TRANSFERRED': 'ย้ายการรับเงินไปฉบับแทน', 'DOCUMENT.REPLACEMENT_STARTED': 'เริ่มออกฉบับแทน', 'DOCUMENT.DRAFT_DELETED': 'ลบฉบับร่าง' }; return '<div class="hist"><b>' + esc(names[a.type] || a.type) + '</b> <span class="muted">· ' + tt + '</span>' + (a.next ? '<div class="muted">' + esc(a.next) + '</div>' : '') + (a.reason ? '<div class="muted">เหตุผล: ' + esc(a.reason) + '</div>' : '') + '</div>'; }).join('') || '<div class="muted small">ยังไม่มีประวัติ</div>'; }

  /* ---------- shell ---------- */
  function topbar(title, back, right) { return '<div class="top">' + (back ? '<button class="back" data-act="back" aria-label="ย้อนกลับ">‹</button>' : '') + '<h1>' + esc(title) + '</h1>' + (right || '') + '</div>'; }
  function tabs(active) { var T = [['jobs', 'งาน'], ['customers', 'ลูกค้า'], ['new', 'สร้าง'], ['reports', 'รายงาน'], ['setup', 'ตั้งค่า']]; return '<nav class="tabs"><div class="in">' + T.map(function (t) { return '<a href="#' + t[0] + '" class="' + (t[0] === 'new' ? 'plus ' : '') + (t[0] === active ? 'on' : '') + '">' + (t[0] === 'new' ? '<span>' + ic('new') + '</span>' : ic(t[0])) + t[1] + '</a>'; }).join('') + '</div></nav>'; }
  function banners() {
    var h = '', St = BF.Store;
    if (!S.settings.setupDone) h += '<div class="note warn">ยังไม่ได้ตั้งค่าข้อมูลบริษัท — <a href="#setup">ตั้งค่าก่อนออกเอกสาร</a></div>';
    if (St.err) h += '<div class="note bad">' + esc(St.err) + '</div>';
    else if (St.mode === 'local' && D.isArtifact()) h += '<div class="note warn">เชื่อมที่เก็บข้อมูลออนไลน์ไม่ได้ — ข้อมูลอยู่ในเครื่องนี้เท่านั้น กดสำรองข้อมูลที่หน้าตั้งค่า</div>';
    var days = S.meta.lastBackupAt ? BF.daysBetween(new Date(S.meta.lastBackupAt).toISOString().slice(0, 10), BF.today()) : null;
    if (S.docs.some(function (d) { return d.status !== 'draft'; }) && (days == null || days > 7)) h += '<div class="note info">' + (days == null ? 'ยังไม่เคยสำรองข้อมูล' : 'สำรองข้อมูลล่าสุดเมื่อ ' + days + ' วันก่อน') + ' — <a href="#setup">สำรองตอนนี้</a></div>';
    return h;
  }
  function parseHash() { var h = (location.hash || '#jobs').slice(1), m = h.match(/^([a-z]+)(?:-(.+))?$/); return m ? { name: m[1], id: m[2] } : { name: 'jobs' }; }
  var V = {};
  function render() {
    S = BF.getS(); var r = parseHash(), v = V[r.name] || V.jobs, out;
    try { out = v(r.id); } catch (e) { console.error(e); out = { title: 'ไม่พบหน้านี้', back: true, html: '<div class="card">ไม่พบข้อมูล (' + esc(e.message) + ')</div>' }; }
    var tabName = { job: 'jobs', doc: 'jobs', pay: 'jobs', cust: 'customers', rep: 'reports' }[r.name] || r.name;
    app.innerHTML = topbar(out.title, out.back, out.right) + (out.nobanner ? '' : banners()) + out.html + (out.bar ? '<div class="bar"><div class="bar-in">' + out.bar + '</div></div>' : '') + tabs(tabName);
    document.body.classList.toggle('has-bar', !!out.bar); if (out.after) out.after(); fitPreviews(); window.scrollTo(0, 0);
  }
  function fitPreviews() { $$('.pv').forEach(function (pv) { var inner = $('.inner', pv), w = pv.clientWidth; if (!w) return; var sc = w / 793.7; inner.style.transform = 'scale(' + sc + ')'; pv.style.height = Math.ceil(inner.offsetHeight * sc) + 'px'; }); }
  function pv(sheets) { return '<div class="pv" data-act="pv-zoom" title="แตะเพื่อขยาย"><div class="inner">' + sheets.map(function (s) { return '<div style="margin-bottom:12px">' + s + '</div>'; }).join('') + '</div></div>'; }

  /* ---------- jobs ---------- */
  function jobRows() {
    var q = ST.q.trim().toLowerCase(), list = S.jobs.map(function (j) { return { j: j, c: BF.cust(j.customerId) || { name: '(ลบแล้ว)' }, s: BF.jobSummary(j) }; }).filter(function (x) {
      var f = ST.filter, open = x.s.balance != null && E.cmp(x.s.balance, '0') > 0;
      if (f === 'open' && !open) return false; if (f === 'over' && x.s.tone !== 'over') return false; if (f === 'draft' && x.s.tone !== 'draft') return false; if (f === 'done' && x.s.tone !== 'paid') return false;
      if (q) { var hay = (x.c.name + ' ' + (x.j.po || '') + ' ' + x.s.docs.map(function (d) { return d.no || ''; }).join(' ')).toLowerCase(); if (hay.indexOf(q) < 0) return false; } return true;
    }).sort(function (a, b) { return lastActivity(b.j) - lastActivity(a.j); });
    if (!list.length) return '<div class="card muted" style="text-align:center">' + (S.jobs.length ? 'ไม่พบงานที่ตรงกับการค้นหา' : 'ยังไม่มีงาน — กดปุ่ม + ด้านล่างเพื่อสร้างงานแรก') + '</div>';
    return list.map(function (x) {
      var chips = ['QT', 'INV', 'RC'].map(function (t) { var ds = x.s.docs.filter(function (d) { return d.type === t && d.status !== 'cancelled' && d.status !== 'superseded'; }); if (!ds.length) return t === 'RC' && x.s.inv ? '<span class="wait">RC รอเงิน</span>' : ''; return ds.map(function (d) { return '<span class="' + (d.status === 'draft' ? '' : 'ok') + '">' + (d.no || t + ' ร่าง') + (d.status === 'draft' ? '' : ' ✓') + '</span>'; }).join(''); }).join('');
      return '<a class="card job" href="#job-' + x.j.id + '"><div class="row"><b class="grow">' + esc(x.c.name) + '</b>' + badge(x.s.tone, x.s.label) + '</div>' + (x.j.po ? '<div class="small muted">PO/สัญญา ' + esc(x.j.po) + (x.s.inv && x.s.inv.dueDate ? ' · ครบกำหนด ' + th(x.s.inv.dueDate, true) : '') + '</div>' : '') + '<div class="mini">' + chips + '</div>' + (x.s.balance != null ? '<div class="row"><span class="muted small grow">ค้างชำระ (จาก ' + money(x.s.total) + ')</span><b class="num" style="font-size:18px">' + money(x.s.balance) + '</b></div>' : '') + '</a>';
    }).join('');
  }
  V.jobs = function () {
    var F = [['all', 'ทั้งหมด'], ['open', 'รอรับเงิน'], ['over', 'เกินกำหนด'], ['draft', 'ฉบับร่าง'], ['done', 'ปิดงาน']];
    return { title: 'งานของฉัน', html: '<input id="q" type="search" placeholder="ค้นหา ลูกค้า / เลขที่เอกสาร / PO" value="' + esc(ST.q) + '" autocomplete="off"><div class="chips" id="chips">' + F.map(function (f) { return '<button class="chip ' + (ST.filter === f[0] ? 'on' : '') + '" data-act="chip" data-v="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div><div id="joblist">' + jobRows() + '</div>' };
  };

  /* ---------- new job ---------- */
  V.new = function () {
    var cs = S.customers.filter(function (c) { return c.active !== false; }).sort(function (a, b) { return a.name.localeCompare(b.name, 'th'); }), nf = ST.nf;
    return {
      title: 'สร้างงานใหม่', html: '<div class="card stack"><label class="f">ลูกค้า<select id="n-cust"><option value="">— เลือกลูกค้า —</option>' + cs.map(function (c) { return '<option value="' + c.id + '"' + (nf.cust === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label><a href="#cust-new" data-act="nf-keep">+ เพิ่มลูกค้าใหม่</a>' +
        '<label class="f">เลขที่ PO / สัญญา / ใบสั่งซื้อ (ถ้ามี)<input id="n-po" value="' + esc(nf.po) + '" placeholder="เช่น 0123/2569"></label>' +
        '<div class="f"><span>เริ่มจาก</span><div class="seg" id="n-start"><button data-act="nf-start" data-v="QT" class="' + (nf.start === 'QT' ? 'on' : '') + '">ใบเสนอราคา</button><button data-act="nf-start" data-v="INV" class="' + (nf.start === 'INV' ? 'on' : '') + '">ใบกำกับภาษี</button></div></div></div>' +
        '<div class="note info">เลือกใบกำกับภาษีเมื่อส่งมอบสินค้าแล้ว — ใบเสร็จจะออกเองเมื่อบันทึกรับเงินในหน้างาน</div>', bar: '<button class="btn p w" data-act="job-create">สร้างงาน</button>'
    };
  };

  /* ---------- customers ---------- */
  V.customers = function () {
    ST.back = null; var q = ST.cq || '', list = S.customers.filter(function (c) { return !q || (c.name + c.taxId).toLowerCase().indexOf(q.toLowerCase()) >= 0; }).sort(function (a, b) { return a.name.localeCompare(b.name, 'th'); });
    return {
      title: 'ลูกค้า', right: '<a class="btn s p" href="#cust-new">+ เพิ่ม</a>', html: '<input id="cq" type="search" placeholder="ค้นหาชื่อ / เลขผู้เสียภาษี" value="' + esc(q) + '"><div style="height:10px"></div>' +
        (list.length ? list.map(function (c) { var n = S.jobs.filter(function (j) { return j.customerId === c.id; }).length; return '<a class="card job" href="#cust-' + c.id + '"><div class="row"><b class="grow">' + esc(c.name) + '</b>' + (c.whtEnabled ? badge('part', 'หัก ' + (+c.whtRate) + '%') : '') + '</div><div class="small muted">' + (c.taxId ? esc(BF.fmtTin(c.taxId)) + ' · ' + esc(BF.branchText(c.branchType, c.branchCode)) : 'ไม่มีเลขผู้เสียภาษี') + ' · ' + n + ' งาน</div></a>'; }).join('') : '<div class="card muted" style="text-align:center">ยังไม่มีลูกค้า</div>')
    };
  };
  V.cust = function (id) {
    var c = id === 'new' ? { name: '', taxId: '', isVat: true, branchType: 'HEAD', branchCode: '00000', address: '', contact: '', phone: '', creditDays: S.settings.creditDays, whtEnabled: false, whtRate: S.settings.whtRate, note: '' } : BF.cust(id);
    if (!c) throw new Error('ไม่พบลูกค้า');
    return {
      title: id === 'new' ? 'เพิ่มลูกค้า' : 'ข้อมูลลูกค้า', back: true, html: '<div class="card stack" data-id="' + esc(id) + '"><label class="f">ชื่อลูกค้า / หน่วยงาน<input id="c-name" value="' + esc(c.name) + '"></label>' +
        '<label class="f">เลขประจำตัวผู้เสียภาษี 13 หลัก<input id="c-tax" inputmode="numeric" maxlength="17" value="' + esc(c.taxId) + '"></label><label class="row"><input id="c-vat" type="checkbox"' + (c.isVat ? ' checked' : '') + '> จดทะเบียนภาษีมูลค่าเพิ่ม (ต้องมีเลขผู้เสียภาษีและสาขา)</label>' +
        '<div class="g2 keep"><label class="f">สถานประกอบการ<select id="c-bt"><option value="HEAD"' + (c.branchType === 'HEAD' ? ' selected' : '') + '>สำนักงานใหญ่</option><option value="BRANCH"' + (c.branchType === 'BRANCH' ? ' selected' : '') + '>สาขา</option></select></label><label class="f">รหัสสาขา (5 หลัก)<input id="c-bc" inputmode="numeric" maxlength="5" value="' + esc(c.branchCode) + '"></label></div>' +
        '<label class="f">ที่อยู่สำหรับออกเอกสาร<textarea id="c-addr">' + esc(c.address) + '</textarea></label><label class="f">ผู้ติดต่อ / โทร<input id="c-ct" value="' + esc(c.contact) + '"></label>' +
        '<label class="f">เครดิตเทอม (วัน)<input id="c-cd" inputmode="numeric" value="' + esc(c.creditDays) + '"></label>' +
        '<label class="row"><input id="c-wht" type="checkbox"' + (c.whtEnabled ? ' checked' : '') + '> ลูกค้ารายนี้หักภาษี ณ ที่จ่าย (เช่น หน่วยงานรัฐ)</label><label class="f">อัตราหัก ณ ที่จ่าย (%)<input id="c-whtr" inputmode="decimal" value="' + esc(c.whtRate) + '"></label>' +
        '<div class="note warn small">ฐานคิดภาษีหักและเกณฑ์ขั้นต่ำ ต้องให้ผู้เชี่ยวชาญภาษียืนยัน — ระบบคิด % ของมูลค่าก่อน VAT เป็นค่าเริ่มต้น และแก้ตัวเลขได้ทุกครั้งที่รับเงิน</div></div>', bar: '<button class="btn p w" data-act="cust-save" data-id="' + esc(id) + '">บันทึก</button>'
    };
  };

  /* ---------- job detail ---------- */
  V.job = function (id) {
    var j = BF.job(id); if (!j) throw new Error('ไม่พบงาน'); var c = BF.cust(j.customerId) || { name: '(ลบแล้ว)' }, sum = BF.jobSummary(j), ds = BF.jobDocs(id).sort(function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); });
    var qt = ds.filter(function (d) { return d.type === 'QT' && d.status !== 'cancelled'; })[0], inv = ds.filter(function (d) { return d.type === 'INV' && d.status !== 'cancelled' && d.status !== 'superseded'; })[0];
    var rows = ds.map(function (d) {
      var amt = d.type === 'RC' ? d.pay.received : (d.calc ? d.calc.grand : (function () { try { return BF.calcOf(d).grand; } catch (e) { return ''; } })());
      return '<a class="job" href="#doc-' + d.id + '"><div class="row" style="padding:10px 0;border-bottom:1px solid var(--line)"><b style="width:38px;color:var(--brand)">' + d.type + '</b><div class="grow"><b>' + esc(d.no || 'ฉบับร่าง') + '</b><div class="tiny muted">' + th(d.date, true) + '</div></div>' + statusBadge(d) + '<b class="num">' + money(amt) + '</b></div></a>';
    }).join('');
    var st = inv && inv.status === 'issued' ? BF.invState(inv) : null, bar = '';
    if (st && st.status !== 'PAID') bar = '<button class="btn p w" data-act="go" data-v="pay-' + inv.id + '">รับเงิน (คงเหลือ ' + money(st.remaining) + ')</button>';
    else if (qt && qt.status === 'issued' && !inv) bar = '<button class="btn p w" data-act="inv-from-qt" data-id="' + qt.id + '">ออกใบกำกับภาษีจากใบเสนอราคา</button>';
    else if (qt && qt.status === 'draft') bar = '<button class="btn p w" data-act="go" data-v="doc-' + qt.id + '">แก้ไขใบเสนอราคาต่อ</button>';
    else if (inv && inv.status === 'draft') bar = '<button class="btn p w" data-act="go" data-v="doc-' + inv.id + '">แก้ไขใบกำกับภาษีต่อ</button>';
    var pays = inv ? BF.payFor(inv.id, false) : [], payHtml = pays.length ? '<div class="card"><h2>การรับเงิน</h2>' + pays.map(function (p) { var rc = BF.doc(p.rcId); return '<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)"><div class="grow small"><b>' + th(p.date, true) + '</b> · ' + esc(p.method) + (p.status === 'reversed' ? ' · ' + badge('cancel', 'กลับรายการ') : '') + '<div class="muted tiny">ตัดหนี้ ' + money(p.settled) + (E.cmp(p.wht, '0') ? ' · หัก ' + money(p.wht) : '') + '</div></div><a href="#doc-' + p.rcId + '">' + esc(rc ? rc.no : '') + '</a><b class="num">' + money(p.received) + '</b></div>'; }).join('') + '</div>' : '';
    var starters = '';
    if (!qt) starters += '<button class="btn s" data-act="start" data-t="QT" data-id="' + id + '">+ ใบเสนอราคา</button> ';
    if (!inv) starters += '<button class="btn s" data-act="start" data-t="INV" data-id="' + id + '">+ ใบกำกับภาษี</button>';
    return {
      title: c.name, back: true, html: '<div class="card"><div class="row"><div class="grow small muted">' + (j.po ? 'PO/สัญญา <b>' + esc(j.po) + '</b>' : 'ไม่มีเลข PO') + '</div>' + badge(sum.tone, sum.label) + '</div>' +
        (st ? '<div class="tot"><div class="r"><span class="muted">ยอดใบกำกับภาษี</span><b>' + money(inv.calc.grand) + '</b></div><div class="r"><span class="muted">รับชำระแล้ว (ตัดหนี้)</span><span>' + money(st.paid) + '</span></div><div class="r g"><span>คงเหลือ</span><span>' + money(st.remaining) + '</span></div></div>' : '') + '</div>' +
        '<div class="card"><h2>เอกสารในงานนี้</h2>' + (rows || '<div class="muted small">ยังไม่มีเอกสาร</div>') + (starters ? '<div style="margin-top:10px">' + starters + '</div>' : '') + '</div>' + payHtml +
        (ds.some(function (d) { return d.status === 'issued'; }) ? '<button class="btn w" data-act="job-pdf" data-id="' + id + '">ดาวน์โหลด PDF รวมทั้งชุด (QT + INV + RC)</button><div class="tiny muted" style="margin:6px 0 12px">ใบกำกับภาษีในไฟล์รวมเป็นฉบับต้นฉบับ (ไม่รวมหน้าสำเนา)</div>' : ''), bar: bar
    };
  };

  /* ---------- document: editor / viewer ---------- */
  var ED = null; // current editor doc id
  function itemHTML(it, i, d) {
    var ex = S.settings.allowExempt || it.tax === 'EXEMPT';
    return '<div class="item" data-i="' + i + '"><div class="row"><label class="f grow">รายการ<input class="i-name" list="itemlist" value="' + esc(it.name) + '" placeholder="ชื่อสินค้า / บริการ"></label><button class="btn s d" data-act="ed-rm" data-i="' + i + '" aria-label="ลบรายการ">ลบ</button></div>' +
      '<div class="g2 keep" style="margin-top:8px"><label class="f">จำนวน<input class="i-qty" inputmode="decimal" value="' + esc(it.qty) + '"></label><label class="f">หน่วย<input class="i-unit" value="' + esc(it.unit) + '"></label></div>' +
      '<div class="g2 keep" style="margin-top:8px"><label class="f">ราคา/หน่วย<input class="i-price" inputmode="decimal" value="' + esc(it.price) + '" placeholder="0.00"></label><label class="f">ส่วนลดรายการ<div class="row" style="flex-wrap:nowrap"><select class="i-dt" style="width:104px;flex:0 0 104px"><option value="NONE"' + (it.discType === 'NONE' ? ' selected' : '') + '>ไม่มี</option><option value="PERCENT"' + (it.discType === 'PERCENT' ? ' selected' : '') + '>%</option><option value="AMOUNT"' + (it.discType === 'AMOUNT' ? ' selected' : '') + '>บาท</option></select><input class="i-dv" inputmode="decimal" value="' + esc(it.discVal) + '"></div></label></div>' +
      (ex ? '<label class="f" style="margin-top:8px">ประเภทภาษี<select class="i-tax"><option value="VAT"' + (it.tax === 'VAT' ? ' selected' : '') + '>มี VAT</option><option value="EXEMPT"' + (it.tax === 'EXEMPT' ? ' selected' : '') + '>ยกเว้น VAT</option></select></label>' : '<input class="i-tax" type="hidden" value="' + esc(it.tax) + '">') + '<div class="row small muted" style="margin-top:6px"><span class="grow">จำนวนเงิน</span><b class="num i-line">—</b></div></div>';
  }
  function syncEd() { // DOM -> in-memory draft (no persist)
    var d = BF.doc(ED); if (!d || d.status !== 'draft') return null; var g = function (id) { var e = document.getElementById(id); return e ? e.value : undefined; };
    ['date', 'dueDate', 'validUntil', 'deliveryDate'].forEach(function (k) { var v = g('e-' + k); if (v !== undefined) d[k] = v; });
    ['po', 'notes', 'terms', 'remark'].forEach(function (k) { var v = g('e-' + k); if (v !== undefined) d[k] = v; });
    var m = $('#e-mode'); if (m) d.priceMode = m.getAttribute('data-mode');
    d.items = $$('.item').map(function (el) { return { name: $('.i-name', el).value, qty: $('.i-qty', el).value || '0', unit: $('.i-unit', el).value, price: $('.i-price', el).value, discType: $('.i-dt', el).value, discVal: $('.i-dv', el).value, tax: $('.i-tax', el).value }; });
    d.docDisc = { type: g('e-ddt') || 'NONE', val: g('e-ddv') || '' }; return d;
  }
  function totBox(d) {
    try {
      var c = BF.calcOf(d); $$('.item').forEach(function (el, i) { var l = c.lines[i]; $('.i-line', el).textContent = l ? money(l.net) : '—'; });
      return '<div class="r"><span class="muted">รวมเป็นเงิน</span><span>' + money(c.subtotal) + '</span></div>' + (E.cmp(c.docDisc, '0') > 0 ? '<div class="r"><span class="muted">ส่วนลดท้ายเอกสาร</span><span>− ' + money(c.docDisc) + '</span></div>' : '') + (E.cmp(c.exemptAmount, '0') > 0 ? '<div class="r"><span class="muted">ยกเว้นภาษี</span><span>' + money(c.exemptAmount) + '</span></div>' : '') + '<div class="r"><span class="muted">มูลค่าก่อน VAT</span><span>' + money(c.vatableBase) + '</span></div><div class="r"><span class="muted">VAT ' + (+c.vatRate) + '%</span><span>' + money(c.vat) + '</span></div><div class="r g"><span>รวมทั้งสิ้น</span><span>' + money(c.grand) + '</span></div><div class="small muted" style="text-align:right">(' + esc(c.amountInWords) + ')</div>';
    } catch (e) { return '<div class="note warn">' + esc(e.message) + '</div>'; }
  }
  function updTot() { var d = syncEd(); if (d) $('#e-tot').innerHTML = totBox(d); }
  function editor(d) {
    ED = d.id; var c = BF.cust(d.customerId) || {}, isInv = d.type === 'INV', hist2 = BF.itemHistory(d.customerId), b = d.buyer, locked = !!d.replaces;
    var credit = c.creditDays != null ? c.creditDays : S.settings.creditDays;
    return {
      title: (locked ? 'ออกฉบับแทน ' : 'ร่าง') + dtype(d.type), back: true, nobanner: false, html:
        '<datalist id="itemlist">' + hist2.map(function (h) { return '<option value="' + esc(h.name) + '">'; }).join('') + '</datalist>' +
        '<div class="card"><div class="row"><div class="grow"><b>' + esc(b.name) + '</b><div class="small muted">' + (b.taxId ? esc(BF.fmtTin(b.taxId)) + ' · ' + esc(BF.branchText(b.branchType, b.branchCode)) : 'ไม่มีเลขผู้เสียภาษี') + '</div></div><a class="small" data-act="ed-usecust">ใช้ข้อมูลลูกค้าล่าสุด</a></div><div class="small muted" style="margin-top:6px">' + esc(b.address || '— ยังไม่มีที่อยู่ลูกค้า —') + '</div></div>' +
        (locked ? '<div class="note warn">ฉบับแทนตาม ป.86/2542 ข้อ 25: ได้เลขที่ใหม่ แต่ <b>ต้องลงวันที่ ' + th(d.date) + ' ตรงกับฉบับเดิม</b> และมีหมายเหตุระบุเลขที่ฉบับเดิม</div>' : '') +
        '<div class="card stack"><div class="g2 keep"><label class="f">วันที่เอกสาร<input id="e-date" type="date" value="' + esc(d.date) + '"' + (locked ? ' readonly' : '') + ' max="' + BF.today() + '"></label>' +
        (isInv ? '<label class="f">วันส่งมอบสินค้า<input id="e-deliveryDate" type="date" value="' + esc(d.deliveryDate || '') + '"></label>' : '<label class="f">ยืนราคาถึง<input id="e-validUntil" type="date" value="' + esc(d.validUntil || '') + '"></label>') + '</div>' +
        (isInv ? '<div class="g2 keep"><label class="f">เครดิต (วัน)<input id="e-credit" inputmode="numeric" value="' + esc(credit) + '"></label><label class="f">ครบกำหนดชำระ<input id="e-dueDate" type="date" value="' + esc(d.dueDate || '') + '"></label></div>' : '') +
        '<label class="f">เลขที่ PO / สัญญา<input id="e-po" value="' + esc(d.po || '') + '"></label>' + (isInv ? '' : '') + '</div>' +
        '<div class="card"><div class="row" style="margin-bottom:10px"><h2 class="grow" style="margin:0">รายการ</h2><div class="seg" id="e-mode" data-mode="' + d.priceMode + '" style="width:auto"><button data-act="ed-mode" data-v="EXCLUSIVE" class="' + (d.priceMode === 'EXCLUSIVE' ? 'on' : '') + '">ราคาไม่รวม VAT</button><button data-act="ed-mode" data-v="INCLUSIVE" class="' + (d.priceMode === 'INCLUSIVE' ? 'on' : '') + '">รวม VAT</button></div></div>' +
        '<div id="e-items">' + d.items.map(function (it, i) { return itemHTML(it, i, d); }).join('') + '</div><button class="btn w" data-act="ed-add">+ เพิ่มรายการ</button>' +
        '<div class="g2 keep" style="margin-top:12px"><label class="f">ส่วนลดท้ายเอกสาร<select id="e-ddt"><option value="NONE"' + (d.docDisc.type === 'NONE' ? ' selected' : '') + '>ไม่มี</option><option value="PERCENT"' + (d.docDisc.type === 'PERCENT' ? ' selected' : '') + '>เป็น %</option><option value="AMOUNT"' + (d.docDisc.type === 'AMOUNT' ? ' selected' : '') + '>เป็นบาท</option></select></label><label class="f">ค่าส่วนลด<input id="e-ddv" inputmode="decimal" value="' + esc(d.docDisc.val) + '"></label></div><div class="tot" id="e-tot"></div></div>' +
        (locked ? '<div class="card stack"><label class="f">หมายเหตุการออกแทน (ต้องมีเลขที่ฉบับเดิม)<textarea id="e-remark">' + esc(d.remark || '') + '</textarea></label></div>' : '') +
        '<div class="card stack"><label class="f">' + (isInv ? 'หมายเหตุ' : 'เงื่อนไข / หมายเหตุ') + '<textarea id="e-notes" placeholder="' + (isInv ? '' : 'เช่น ราคานี้รวมค่าขนส่ง ส่งมอบภายใน 7 วัน') + '">' + esc(d.notes || '') + '</textarea></label></div>' +
        '<div style="display:flex;gap:10px;margin-bottom:12px"><button class="btn grow" data-act="ed-preview">ดูตัวอย่างเอกสาร</button><button class="btn d" data-act="ed-del">ลบร่าง</button></div>',
      bar: '<button class="btn" data-act="ed-save">บันทึกร่าง</button><button class="btn p" data-act="ed-issue">ออก' + dtype(d.type) + '</button>', after: updTot
    };
  }
  function viewer(d) {
    var j = BF.job(d.jobId), c = BF.cust(d.customerId) || {}, sheets = [], err = '';
    try { sheets = D.render(d, 'BOTH'); } catch (e) { err = e.message; }
    var st = d.type === 'INV' && d.status === 'issued' ? BF.invState(d) : null, btns = '';
    if (d.status === 'issued') {
      if (d.type === 'QT' && !BF.jobDocs(d.jobId).some(function (x) { return x.type === 'INV' && x.status !== 'cancelled' && x.status !== 'superseded'; })) btns += '<button class="btn w" data-act="inv-from-qt" data-id="' + d.id + '">ออกใบกำกับภาษีจากใบเสนอราคานี้</button>';
      if (d.type === 'INV' && st.status !== 'PAID') btns += '<button class="btn p w" data-act="go" data-v="pay-' + d.id + '">รับเงิน (คงเหลือ ' + money(st.remaining) + ')</button>';
      if (d.type === 'INV') btns += '<button class="btn w" data-act="doc-replace" data-id="' + d.id + '">แก้ไขข้อมูลที่ผิด → ออกฉบับแทน (ข้อ 25)</button>';
      btns += '<button class="btn d w" data-act="doc-cancel" data-id="' + d.id + '">' + (d.type === 'RC' ? 'ยกเลิกใบเสร็จ (กลับรายการรับเงิน)' : 'ยกเลิกเอกสาร') + '</button>';
    }
    var info = d.status === 'cancelled' || d.status === 'superseded' ? '<div class="note bad"><b>' + (d.status === 'cancelled' ? 'ยกเลิกแล้ว' : 'ถูกแทนที่แล้ว') + '</b> — ' + esc(d.cancel ? d.cancel.reason : '') + (d.supersededBy ? ' · <a href="#doc-' + d.supersededBy + '">ดูฉบับใหม่ ' + esc((BF.doc(d.supersededBy) || {}).no) + '</a>' : '') + '<div class="small">เลขที่ ' + esc(d.no) + ' ยังคงอยู่ในระบบและไม่นำกลับมาใช้ใหม่</div></div>' : '';
    var warn = d.type === 'INV' && d.status === 'issued' ? '<div class="note info small">ใบกำกับภาษีที่ส่งให้ลูกค้าตามกฎหมายคือฉบับที่พิมพ์ออกมา — ไฟล์ PDF ที่ส่งทางแชต/อีเมลไม่ใช่ใบกำกับภาษีอิเล็กทรอนิกส์ (e-Tax)</div>' : '';
    return {
      title: d.no || 'ฉบับร่าง', back: true, html: info + '<div class="row" style="margin-bottom:10px"><b class="grow">' + dtype(d.type) + ' · ' + esc(c.name || d.buyer.name) + '</b>' + statusBadge(d) + '</div>' + (err ? '<div class="note bad">' + esc(err) + '</div>' : pv(sheets)) + warn + '<div class="stack" style="margin-bottom:14px">' + btns + '</div>' +
        (d.hash ? '<div class="tiny muted" style="word-break:break-all;margin-bottom:10px">รหัสตรวจสอบเอกสาร (SHA-256): ' + esc(d.hash) + '</div>' : '') + '<div class="card"><h2>ประวัติ</h2>' + hist(d.id) + '</div>',
      bar: '<button class="btn p" data-act="doc-pdf" data-id="' + d.id + '">ดาวน์โหลด PDF</button>' + (D.isArtifact() ? '' : '<button class="btn" data-act="doc-print" data-id="' + d.id + '">พิมพ์</button>')
    };
  }
  V.doc = function (id) { var d = BF.doc(id); if (!d) throw new Error('ไม่พบเอกสาร'); return d.status === 'draft' ? editor(d) : viewer(d); };

  /* ---------- payment ---------- */
  V.pay = function (id) {
    var inv = BF.doc(id); if (!inv || inv.status !== 'issued') throw new Error('ไม่พบใบกำกับภาษี'); var st = BF.invState(inv), c = BF.cust(inv.customerId) || {}, w = BF.whtFor(inv, c, st.remaining);
    return {
      title: 'รับเงิน', back: true, html: '<div class="card"><div class="small muted">ใบกำกับภาษี</div><b>' + esc(inv.no) + '</b> · ' + esc(inv.buyer.name) + '<div class="row" style="margin-top:6px"><span class="muted small grow">คงเหลือ</span><b class="num">' + money(st.remaining) + '</b></div></div>' +
        '<div class="card stack" data-inv="' + inv.id + '" data-rem="' + st.remaining + '"><label class="f">วันที่ได้รับเงิน<input id="p-date" type="date" value="' + BF.today() + '" max="' + BF.today() + '" min="' + inv.date + '"></label>' +
        '<div class="f"><span>จำนวนที่ตัดหนี้ครั้งนี้</span><div class="seg" id="p-mode" data-mode="full" style="margin:4px 0"><button data-act="p-mode" data-v="full" class="on">เต็มจำนวน</button><button data-act="p-mode" data-v="part">บางส่วน</button></div><input id="p-settled" inputmode="decimal" value="' + st.remaining + '" readonly></div>' +
        '<div class="row"><label class="row grow"><input id="p-whton" type="checkbox"' + (c.whtEnabled ? ' checked' : '') + '> หน่วยงานหักภาษี ณ ที่จ่าย</label></div><label class="f">ภาษีหัก ณ ที่จ่าย (บาท)<input id="p-wht" inputmode="decimal" value="' + (c.whtEnabled ? w : '0.00') + '"></label><div class="tiny muted" id="p-whthint"></div>' +
        '<label class="f">ค่าธรรมเนียมที่ลูกค้าหัก (ถ้ามี)<input id="p-fee" inputmode="decimal" value="0.00"></label>' +
        '<div class="row" style="border-top:1px solid var(--line);padding-top:10px"><b class="grow">เงินที่เข้าบัญชีจริง</b><b class="num" id="p-recv" style="font-size:22px">—</b></div>' +
        '<label class="f">วิธีรับเงิน<select id="p-method"><option>โอน</option><option>เงินสด</option><option>เช็ค</option><option>พร้อมเพย์</option></select></label><label class="f">เลขอ้างอิงการโอน / เลขที่เช็ค<input id="p-ref"></label><label class="f">เลขที่หนังสือรับรองหัก ณ ที่จ่าย (50 ทวิ) ถ้ามี<input id="p-cert"></label></div>' +
        '<div class="note info small">บันทึกแล้วระบบออกใบเสร็จรับเงินให้ทันที (1 การรับเงิน = 1 ใบเสร็จ) ยอดคงเหลือลดลงตามยอดตัดหนี้ ไม่ใช่เฉพาะเงินที่เข้าบัญชี</div>', bar: '<button class="btn p w" data-act="pay-save" data-id="' + inv.id + '">บันทึกและออกใบเสร็จ</button>', after: payCalc
    };
  };
  function payCalc(manual) {
    var box = $('[data-inv]'); if (!box) return; var inv = BF.doc(box.getAttribute('data-inv')), c = BF.cust(inv.customerId) || {}, settled = val('p-settled') || '0';
    try {
      if (manual !== 'wht-edit' && val('p-whton')) { var w = BF.whtFor(inv, { whtEnabled: true, whtRate: c.whtRate || S.settings.whtRate }, settled); $('#p-wht').value = w; $('#p-whthint').textContent = 'คำนวณ ' + (+(c.whtRate || S.settings.whtRate)) + '% ของมูลค่าก่อน VAT (' + money(inv.calc.vatableBase) + ') ตามสัดส่วนยอดที่ตัดหนี้ — แก้ตัวเลขได้'; }
      if (manual !== 'wht-edit' && !val('p-whton')) { $('#p-wht').value = '0.00'; $('#p-whthint').textContent = ''; }
      var r = E.sub(E.sub(E.toDec(E.parseScaled(settled, 2)), E.toDec(E.parseScaled(val('p-wht') || 0, 2))), E.toDec(E.parseScaled(val('p-fee') || 0, 2))); $('#p-recv').textContent = money(r);
    } catch (e) { $('#p-recv').textContent = '—'; }
  }

  /* ---------- reports ---------- */
  V.reports = function () {
    return { title: 'รายงาน', html: [['ar', 'ลูกหนี้ค้างชำระ', 'ใบกำกับภาษีที่ยังรับเงินไม่ครบ พร้อมจำนวนวันเกินกำหนด'], ['rc', 'รับชำระรายเดือน', 'เงินที่ได้รับ ภาษีหัก ณ ที่จ่าย และค่าธรรมเนียม แยกตามใบเสร็จ'], ['tax', 'ภาษีขายรายเดือน', 'ใบกำกับภาษีทุกฉบับในเดือน (รวมยกเลิก/ถูกแทนที่) ยอดรวมไม่นับฉบับที่ไม่มีผล']].map(function (r) { return '<a class="card job" href="#rep-' + r[0] + '"><b>' + r[1] + '</b><div class="small muted">' + r[2] + '</div></a>'; }).join('') };
  };
  function monthPicker() { var y = new Date().getFullYear(), opts = ''; for (var i = 0; i < 24; i++) { var dt = new Date(y, new Date().getMonth() - i, 1), ym = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0'); opts += '<option value="' + ym + '"' + (ym === ST.month ? ' selected' : '') + '>' + BF.MONTHS[dt.getMonth()] + ' ' + (dt.getFullYear() + 543) + '</option>'; } return '<select id="r-month">' + opts + '</select>'; }
  V.rep = function (id) {
    var h = '', title, rows = [], csvRows;
    if (id === 'ar') {
      title = 'ลูกหนี้ค้างชำระ'; var a = BF.reportAR(), tot = '0.00'; a.forEach(function (r) { tot = E.add(tot, r.remaining); });
      csvRows = [['เลขที่', 'วันที่', 'ลูกค้า', 'ครบกำหนด', 'ยอดใบกำกับภาษี', 'ตัดหนี้แล้ว', 'คงเหลือ', 'เกินกำหนด(วัน)']].concat(a.map(function (r) { return [r.no, r.date, r.customer, r.due, r.total, r.paid, r.remaining, r.over]; }));
      h = '<div class="card scroll"><table class="rep"><thead><tr><th>เลขที่</th><th>ลูกค้า</th><th>ครบกำหนด</th><th class="num">คงเหลือ</th></tr></thead><tbody>' + (a.map(function (r) { return '<tr><td><a href="#doc-' + r.doc.id + '">' + esc(r.no) + '</a></td><td>' + esc(r.customer) + '</td><td>' + th(r.due, true) + (r.over ? '<div style="color:var(--bad)" class="tiny">เกิน ' + r.over + ' วัน</div>' : '') + '</td><td class="num">' + money(r.remaining) + '</td></tr>'; }).join('') || '<tr><td colspan="4" class="muted">ไม่มียอดค้างชำระ</td></tr>') + '</tbody><tfoot><tr><td colspan="3">รวม</td><td class="num">' + money(tot) + '</td></tr></tfoot></table></div>';
    } else if (id === 'rc') {
      title = 'รับชำระรายเดือน'; var rr = BF.reportReceipts(ST.month), t1 = '0.00', t2 = '0.00', t3 = '0.00', t4 = '0.00'; rr.forEach(function (r) { t1 = E.add(t1, r.settled); t2 = E.add(t2, r.wht); t3 = E.add(t3, r.fee); t4 = E.add(t4, r.received); });
      csvRows = [['วันที่', 'เลขที่ใบเสร็จ', 'ใบกำกับภาษี', 'ลูกค้า', 'ยอดตัดหนี้', 'ภาษีหัก', 'ค่าธรรมเนียม', 'เงินที่ได้รับ']].concat(rr.map(function (r) { return [r.date, r.rcNo, r.invNo, r.customer, r.settled, r.wht, r.fee, r.received]; }));
      h = '<div class="card">' + monthPicker() + '</div><div class="card scroll"><table class="rep"><thead><tr><th>วันที่</th><th>ใบเสร็จ</th><th class="num">ตัดหนี้</th><th class="num">หัก</th><th class="num">ได้รับ</th></tr></thead><tbody>' + (rr.map(function (r) { return '<tr><td>' + th(r.date, true) + '</td><td><a href="#doc-' + r.p.rcId + '">' + esc(r.rcNo) + '</a><div class="tiny muted">' + esc(r.customer) + '</div></td><td class="num">' + money(r.settled) + '</td><td class="num">' + money(r.wht) + '</td><td class="num">' + money(r.received) + '</td></tr>'; }).join('') || '<tr><td colspan="5" class="muted">ไม่มีการรับเงินในเดือนนี้</td></tr>') + '</tbody><tfoot><tr><td colspan="2">รวม</td><td class="num">' + money(t1) + '</td><td class="num">' + money(t2) + '</td><td class="num">' + money(t4) + '</td></tr></tfoot></table></div>';
    } else {
      title = 'ภาษีขายรายเดือน'; var sr = BF.reportSales(ST.month), tb = '0.00', tv = '0.00'; sr.forEach(function (r) { if (r.live) { tb = E.add(tb, r.base); tv = E.add(tv, r.vat); } });
      csvRows = [['วันที่', 'เลขที่', 'ผู้ซื้อ', 'เลขผู้เสียภาษี', 'สถานประกอบการ', 'มูลค่า', 'ภาษี', 'หมายเหตุ']].concat(sr.map(function (r) { return [r.date, r.no, r.buyer, r.taxId, r.branch, r.live ? r.base : '0.00', r.live ? r.vat : '0.00', r.note]; }));
      h = '<div class="card">' + monthPicker() + '<div class="tiny muted" style="margin-top:6px">รูปแบบคอลัมน์ทางการยังรอผู้เชี่ยวชาญภาษียืนยัน — ใช้เป็นข้อมูลประกอบการทำ ภ.พ.30</div></div><div class="card scroll"><table class="rep"><thead><tr><th>เลขที่</th><th>ผู้ซื้อ</th><th class="num">มูลค่า</th><th class="num">ภาษี</th></tr></thead><tbody>' + (sr.map(function (r) { return '<tr style="' + (r.live ? '' : 'opacity:.55;text-decoration:line-through') + '"><td><a href="#doc-' + r.doc.id + '">' + esc(r.no) + '</a><div class="tiny">' + th(r.date, true) + '</div></td><td>' + esc(r.buyer) + (r.note ? '<div class="tiny" style="text-decoration:none">' + esc(r.note) + '</div>' : '') + '</td><td class="num">' + money(r.base) + '</td><td class="num">' + money(r.vat) + '</td></tr>'; }).join('') || '<tr><td colspan="4" class="muted">ไม่มีใบกำกับภาษีในเดือนนี้</td></tr>') + '</tbody><tfoot><tr><td colspan="2">รวม (ไม่นับฉบับยกเลิก)</td><td class="num">' + money(tb) + '</td><td class="num">' + money(tv) + '</td></tr></tfoot></table></div>';
    }
    ST.csv = { rows: csvRows, name: 'bizflow-' + id + (id === 'ar' ? '' : '-' + ST.month) + '.csv' };
    return { title: title, back: true, html: h + '<button class="btn w" data-act="rep-csv">ดาวน์โหลดไฟล์ CSV (เปิดใน Excel ได้)</button>' };
  };

  /* ---------- setup & backup ---------- */
  V.setup = function () {
    var s = S.settings, c = s.company, n = s.numbering, v = BF.verifyAudit(), St = BF.Store, days = S.meta.lastBackupAt ? BF.daysBetween(new Date(S.meta.lastBackupAt).toISOString().slice(0, 10), BF.today()) : null;
    function f(id, label, v2, extra) { return '<label class="f">' + label + '<input id="' + id + '" value="' + esc(v2) + '" ' + (extra || '') + '></label>'; }
    return {
      title: 'ตั้งค่า', nobanner: true, html: (!s.setupDone ? '<div class="note warn">กรอกข้อมูลบริษัทให้ครบก่อนใช้งาน — ข้อมูลนี้พิมพ์ลงเอกสารทุกฉบับ</div>' : '') +
        '<div class="card stack"><h2>ข้อมูลบริษัท (ผู้ขาย)</h2>' + f('s-th', 'ชื่อบริษัท (ไทย)', c.nameTh) + f('s-en', 'ชื่อบริษัท (อังกฤษ) ถ้ามี', c.nameEn) + '<label class="f">ที่อยู่ (ตามสถานประกอบการที่ออกเอกสาร)<textarea id="s-addr">' + esc(c.address) + '</textarea></label>' + f('s-tax', 'เลขประจำตัวผู้เสียภาษี 13 หลัก', c.taxId, 'inputmode="numeric" maxlength="17"') +
        '<div class="g2 keep"><label class="f">สถานประกอบการ<select id="s-bt"><option value="HEAD"' + (c.branchType === 'HEAD' ? ' selected' : '') + '>สำนักงานใหญ่</option><option value="BRANCH"' + (c.branchType === 'BRANCH' ? ' selected' : '') + '>สาขา</option></select></label>' + f('s-bc', 'รหัสสาขา 5 หลัก', c.branchCode, 'inputmode="numeric" maxlength="5"') + '</div>' + f('s-tel', 'โทรศัพท์', c.phone) + f('s-mail', 'อีเมล', c.email) +
        '<label class="f">บัญชีธนาคารที่แสดงในใบกำกับภาษี<textarea id="s-bank" placeholder="ธนาคาร … สาขา … ชื่อบัญชี … เลขที่ …">' + esc(c.bank) + '</textarea></label><div class="g2 keep">' + f('s-sg', 'ผู้ลงนาม', c.signer) + f('s-sgt', 'ตำแหน่ง', c.signerTitle) + '</div>' +
        '<div class="f"><span>โลโก้ (ไม่บังคับ)</span><div class="row">' + (c.logo ? '<img src="' + esc(c.logo) + '" alt="" style="height:44px;border-radius:6px">' : '') + '<button class="btn s" data-act="logo-pick">เลือกรูป</button>' + (c.logo ? '<button class="btn s d" data-act="logo-clear">เอาออก</button>' : '') + '<input type="file" id="s-logo" accept="image/png,image/jpeg" hidden></div></div></div>' +
        '<div class="card stack"><h2>เลขที่เอกสารและภาษี</h2><div class="g2 keep"><label class="f">ปีในเลขที่<select id="s-ym"><option value="CE"' + (n.yearMode === 'CE' ? ' selected' : '') + '>ค.ศ. (INV-2026-0001)</option><option value="BE"' + (n.yearMode === 'BE' ? ' selected' : '') + '>พ.ศ. (INV-2569-0001)</option></select></label>' + f('s-dg', 'จำนวนหลักลำดับ', n.digits, 'inputmode="numeric"') + '</div>' +
        '<div class="g2 keep" style="grid-template-columns:repeat(3,1fr)">' + f('s-pq', 'ใบเสนอราคา', n.prefixQT) + f('s-pi', 'ใบกำกับภาษี', n.prefixINV) + f('s-pr', 'ใบเสร็จ', n.prefixRC) + '</div>' +
        '<div class="g2 keep">' + f('s-vat', 'อัตรา VAT (%)', s.vatRate, 'inputmode="decimal"') + f('s-cd', 'เครดิตเริ่มต้น (วัน)', s.creditDays, 'inputmode="numeric"') + '</div><div class="g2 keep">' + f('s-wht', 'อัตราหัก ณ ที่จ่ายเริ่มต้น (%)', s.whtRate, 'inputmode="decimal"') + f('s-qd', 'ยืนราคาใบเสนอ (วัน)', s.quoteDays, 'inputmode="numeric"') + '</div>' +
        f('s-whtmin', 'เกณฑ์ขั้นต่ำที่เริ่มหัก (บาท ของมูลค่าก่อน VAT) — เว้นว่าง = ไม่ใช้', s.whtMinBase, 'inputmode="decimal"') + '<label class="row"><input id="s-ex" type="checkbox"' + (s.allowExempt ? ' checked' : '') + '> มีรายการยกเว้นภาษีมูลค่าเพิ่มในเอกสาร</label>' +
        '<div class="note warn small">ฐานการหัก ณ ที่จ่าย วิธีปัดเศษ และรูปแบบเอกสารยังไม่ผ่านการตรวจจากผู้เชี่ยวชาญภาษี — ให้ผู้ทำบัญชีตรวจใบกำกับภาษีตัวอย่างก่อนใช้กับลูกค้าจริง</div></div>' +
        '<div class="card stack"><h2>สำรองและย้ายข้อมูล</h2><div class="small">ที่เก็บข้อมูล: <b>' + (St.mode === 'cloud' ? 'ออนไลน์ (ใช้ได้ทุกอุปกรณ์) + สำเนาในเครื่อง' : 'ในเครื่องนี้เท่านั้น') + '</b></div><div class="small">สำรองล่าสุด: <b>' + (days == null ? 'ยังไม่เคย' : days === 0 ? 'วันนี้' : days + ' วันก่อน') + '</b></div><div class="small">ตรวจประวัติการทำงาน: <b style="color:var(--' + (v.ok ? 'ok' : 'bad') + ')">' + (v.ok ? 'ผ่าน (' + v.count + ' รายการ ไม่ถูกแก้ไข)' : 'ไม่ผ่านที่รายการ ' + v.at) + '</b></div>' +
        '<button class="btn w" data-act="backup-export">ดาวน์โหลดไฟล์สำรองข้อมูล (.json)</button><button class="btn w" data-act="backup-pick">นำเข้าไฟล์สำรอง</button><input type="file" id="b-file" accept=".json,application/json" hidden><div class="tiny muted">เอกสารภาษีต้องเก็บอย่างน้อย 5 ปี — แนะนำสำรองทุกสัปดาห์และเก็บไฟล์ไว้ที่อื่น (เช่น Google Drive)</div></div>',
      bar: '<button class="btn p w" data-act="setup-save">บันทึกการตั้งค่า</button>'
    };
  };

  /* ---------- actions ---------- */
  function readCust(id) {
    var c = id === 'new' ? {} : Object.assign({}, BF.cust(id));
    Object.assign(c, { name: val('c-name'), taxId: val('c-tax'), isVat: val('c-vat'), branchType: val('c-bt'), branchCode: val('c-bc'), address: val('c-addr'), contact: val('c-ct'), creditDays: val('c-cd') || 0, whtEnabled: val('c-wht'), whtRate: val('c-whtr') || '1' });
    if (id !== 'new') { var o = BF.cust(id); Object.assign(o, c); return o; } return c;
  }
  var A = {
    back: function () {
      var r = parseHash(), d;
      if (r.name === 'doc') { d = BF.doc(r.id); go(d && BF.job(d.jobId) ? 'job-' + d.jobId : 'jobs'); }
      else if (r.name === 'pay') go('doc-' + r.id);
      else if (r.name === 'cust') { if (ST.back === 'new') { ST.back = null; go('new'); } else go('customers'); }
      else if (r.name === 'rep') go('reports'); else go('jobs');
    },
    go: function (el) { go(el.getAttribute('data-v')); },
    chip: function (el) { ST.filter = el.getAttribute('data-v'); $$('#chips .chip').forEach(function (c) { c.classList.toggle('on', c === el); }); $('#joblist').innerHTML = jobRows(); },
    'nf-keep': function () { ST.nf.cust = val('n-cust'); ST.nf.po = val('n-po'); ST.back = 'new'; },
    'nf-start': function (el) { ST.nf.start = el.getAttribute('data-v'); $$('#n-start button').forEach(function (b) { b.classList.toggle('on', b === el); }); },
    'job-create': guard(async function () {
      var cid = val('n-cust'); if (!cid) throw new Error('เลือกลูกค้าก่อน'); ST.nf = { cust: cid, po: val('n-po'), start: ST.nf.start };
      var j = BF.newJob(cid, val('n-po')), d = BF.newDraft(ST.nf.start, j.id, null); await BF.commit(); ST.nf = { cust: '', po: '', start: 'QT' }; go('doc-' + d.id);
    }),
    start: guard(async function (el) { var d = BF.newDraft(el.getAttribute('data-t'), el.getAttribute('data-id'), null); await BF.commit(); go('doc-' + d.id); }),
    'inv-from-qt': guard(async function (el) { var q = BF.doc(el.getAttribute('data-id')), d = BF.newDraft('INV', q.jobId, q); d.buyer = JSON.parse(JSON.stringify(q.buyer)); await BF.commit(); go('doc-' + d.id); }),
    'cust-save': guard(async function (el) { var id = el.getAttribute('data-id'), bak = id === 'new' ? null : JSON.stringify(BF.cust(id)), c; try { c = await BF.saveCustomer(readCust(id)); } catch (e) { if (bak) { var o = BF.cust(id); Object.keys(o).forEach(function (k) { delete o[k]; }); Object.assign(o, JSON.parse(bak)); } throw e; } toast('บันทึกลูกค้าแล้ว'); if (ST.back === 'new') { ST.back = null; ST.nf.cust = c.id; go('new'); } else go('customers'); }),
    'ed-mode': function (el) { $('#e-mode').setAttribute('data-mode', el.getAttribute('data-v')); $$('#e-mode button').forEach(function (b) { b.classList.toggle('on', b === el); }); updTot(); },
    'ed-add': function () { var d = syncEd(); d.items.push(BF.emptyItem()); app.querySelector('#e-items').innerHTML = d.items.map(function (it, i) { return itemHTML(it, i, d); }).join(''); updTot(); var all = $$('.i-name'); all[all.length - 1].focus(); },
    'ed-rm': function (el) { var d = syncEd(), i = +el.getAttribute('data-i'); if (d.items.length === 1) { d.items[0] = BF.emptyItem(); } else d.items.splice(i, 1); $('#e-items').innerHTML = d.items.map(function (it, k) { return itemHTML(it, k, d); }).join(''); updTot(); },
    'ed-usecust': function () { var d = syncEd(), c = BF.cust(d.customerId); if (c) { d.buyer = BF.buyerSnap(c); render(); toast('ใช้ข้อมูลลูกค้าล่าสุดแล้ว'); } },
    'ed-save': guard(async function () { var d = syncEd(); await BF.saveDraft(d); toast('บันทึกร่างแล้ว'); }),
    'ed-del': guard(async function () { var ok = await ask('ลบฉบับร่างนี้?', 'ฉบับร่างยังไม่มีเลขที่ ลบแล้วกู้คืนไม่ได้', 'ลบร่าง'); if (!ok) return; var d = BF.doc(ED), j = d.jobId; await BF.deleteDraft(d.id); toast('ลบร่างแล้ว'); go(BF.job(j) ? 'job-' + j : 'jobs'); }),
    'pv-zoom': function (el) {
      if (el.closest('.zoomwrap')) return; var html = el.innerHTML; var m = modal('<div class="row" style="margin-bottom:8px"><b class="grow">ขยายดูเอกสาร (เลื่อนดูได้)</b><button class="btn s" data-x="no">ปิด</button></div><div class="zoomwrap"><div class="pv" style="width:' + Math.round(Math.min(window.innerWidth * 2.2, 900)) + 'px">' + html + '</div></div>');
      m.onclick = function (e) { if (e.target === m || (e.target.getAttribute && e.target.getAttribute('data-x'))) closeModal(); }; fitPreviews();
    },
    'ed-preview': function () { var d = syncEd(), sheets; try { sheets = D.render(d, 'ORIGINAL'); } catch (e) { toast(e.message); return; } var m = modal('<div class="row" style="margin-bottom:8px"><b class="grow">ตัวอย่างเอกสาร (ยังไม่ออกเลขที่)</b><button class="btn s" data-x="no">ปิด</button></div><div style="max-height:75vh;overflow:auto">' + pv(sheets) + '</div>'); m.onclick = function (e) { if (e.target === m || e.target.getAttribute('data-x')) closeModal(); }; fitPreviews(); },
    'ed-issue': guard(async function () {
      var d = syncEd(), opts = {}; await BF.saveDraft(d);
      for (var tries = 0; tries < 2; tries++) {
        try { var r = await BF.issue(d.id, opts); toast('ออกเอกสารแล้ว: ' + r.no + ' — อย่าลืมดาวน์โหลด PDF', 4500); go('doc-' + r.id); return; }
        catch (e) { if (e.code === 'CONFIRM_DATE') { var ok = await ask('วันที่ไม่ตรงกับวันส่งมอบ', 'วันที่ใบกำกับภาษี <b>' + th(d.date) + '</b> ไม่ตรงกับวันส่งมอบสินค้า <b>' + th(d.deliveryDate) + '</b><br>ตามมาตรา 78 ความรับผิดทางภาษีของการขายสินค้าเกิดเมื่อส่งมอบ ควรออกใบกำกับภาษีในวันนั้น ยืนยันว่าจะใช้วันที่นี้?', 'ยืนยันใช้วันที่นี้'); if (!ok) return; opts.confirmDate = true; } else throw e; }
      }
    }),
    'doc-pdf': guard(async function (el) { var d = BF.doc(el.getAttribute('data-id')); toast('กำลังสร้าง PDF…', 2500); var blob = await D.makePdf(D.render(d, 'BOTH')); var r = await D.deliver(blob, (d.no || 'draft') + '.pdf', 'application/pdf'); if (r !== 'cancel') toast(r === 'saved' ? 'บันทึก PDF แล้ว' : r === 'shared' ? 'ส่งไฟล์แล้ว' : 'ดาวน์โหลด PDF แล้ว'); }),
    'doc-print': function (el) { var d = BF.doc(el.getAttribute('data-id')); D.printSheets(D.render(d, 'BOTH')); },
    'job-pdf': guard(async function (el) {
      var j = BF.job(el.getAttribute('data-id')), ds = BF.jobDocs(j.id).filter(function (d) { return d.status === 'issued'; }), order = { QT: 0, INV: 1, RC: 2 }; ds.sort(function (a, b) { return order[a.type] - order[b.type] || a.issuedAt - b.issuedAt; });
      toast('กำลังสร้าง PDF รวม…', 3000); var sheets = []; ds.forEach(function (d) { sheets = sheets.concat(D.render(d, 'ORIGINAL')); }); var blob = await D.makePdf(sheets); var r = await D.deliver(blob, ds.map(function (d) { return d.no; }).join('_') + '.pdf', 'application/pdf'); if (r !== 'cancel') toast('บันทึก PDF แล้ว');
    }),
    'doc-cancel': guard(async function (el) {
      var d = BF.doc(el.getAttribute('data-id')), extra = d.type === 'INV' ? '<br>ถ้าข้อมูลผิดและต้องแก้ ให้เลือก "ออกฉบับแทน" แทนการยกเลิก — ถ้าเป็นการลดราคา/รับคืนสินค้าหลังขาย ต้องออกใบลดหนี้ (ยังไม่มีในรุ่นนี้)' : ''; var r = await ask('ยกเลิก ' + esc(d.no) + '?', 'เลขที่เดิมยังอยู่ในระบบและไม่นำกลับมาใช้ใหม่' + extra, 'ยืนยันยกเลิก', true, 10);
      if (!r) return; await BF.cancelDoc(d.id, r); toast('ยกเลิกแล้ว'); render();
    }),
    'doc-replace': guard(async function (el) {
      var d = BF.doc(el.getAttribute('data-id')), ok = await ask('ออกใบกำกับภาษีฉบับแทน', 'ระบบสร้างฉบับร่างใหม่ <b>เลขที่ใหม่ ลงวันที่เดิม ' + th(d.date) + '</b> พร้อมหมายเหตุอ้างถึง ' + esc(d.no) + '<br>เมื่อออกฉบับใหม่ ฉบับเดิมจะเป็น "ถูกแทนที่" และการรับเงินที่มีอยู่จะย้ายตามไป<br><b>ต้องเรียกคืนต้นฉบับจากลูกค้า</b>มาเก็บรวมกับสำเนา', 'สร้างฉบับแทน'); if (!ok) return;
      var n = BF.startReplacement(d.id); await BF.commit(); go('doc-' + n.id);
    }),
    'p-mode': function (el) { var m = el.getAttribute('data-v'), inp = $('#p-settled'), rem = $('[data-inv]').getAttribute('data-rem'); $('#p-mode').setAttribute('data-mode', m); $$('#p-mode button').forEach(function (b) { b.classList.toggle('on', b === el); }); inp.readOnly = m === 'full'; if (m === 'full') inp.value = rem; else { inp.value = ''; inp.focus(); } payCalc(); },
    'pay-save': guard(async function (el) {
      var rc = await BF.createPayment(el.getAttribute('data-id'), { date: val('p-date'), settled: val('p-settled'), wht: val('p-whton') ? val('p-wht') : '0', fee: val('p-fee'), method: val('p-method'), ref: val('p-ref'), cert: val('p-cert') }); toast('บันทึกรับเงินแล้ว — ออกใบเสร็จ ' + rc.no); go('doc-' + rc.id);
    }),
    'rep-csv': guard(async function () { var r = await D.deliver(BF.csv(ST.csv.rows), ST.csv.name, 'text/csv'); if (r !== 'cancel') toast('บันทึกไฟล์ CSV แล้ว'); }),
    'logo-pick': function () { $('#s-logo').click(); },
    'logo-clear': guard(async function () { S.settings.company.logo = ''; await BF.commit(); render(); }),
    'setup-save': guard(async function () {
      var c = { nameTh: val('s-th'), nameEn: val('s-en'), address: val('s-addr'), taxId: val('s-tax'), branchType: val('s-bt'), branchCode: val('s-bc'), phone: val('s-tel'), email: val('s-mail'), bank: val('s-bank'), signer: val('s-sg'), signerTitle: val('s-sgt'), logo: S.settings.company.logo };
      var rate = val('s-vat') || '7'; E.parseScaled(rate, 2); var dg = Math.min(8, Math.max(3, +val('s-dg') || 4));
      await BF.saveSettings({ company: c, numbering: { yearMode: val('s-ym'), digits: dg, prefixQT: val('s-pq') || 'QT', prefixINV: val('s-pi') || 'INV', prefixRC: val('s-pr') || 'RC' }, vatRate: E.toDec(E.parseScaled(rate, 2)), creditDays: +val('s-cd') || 0, whtRate: val('s-wht') || '1', whtMinBase: val('s-whtmin'), allowExempt: val('s-ex'), quoteDays: +val('s-qd') || 15 });
      toast('บันทึกการตั้งค่าแล้ว'); go('jobs');
    }),
    'backup-export': guard(async function () { var t = await BF.exportJSON(); var r = await D.deliver(t, 'bizflow-backup-' + BF.today() + '.json', 'application/json'); if (r !== 'cancel') toast('บันทึกไฟล์สำรองแล้ว'); render(); }),
    'backup-pick': function () { $('#b-file').click(); }
  };
  document.addEventListener('click', function (e) { var el = e.target.closest('[data-act]'); if (!el) return; var f = A[el.getAttribute('data-act')]; if (f) { if (el.tagName === 'A' && el.getAttribute('data-act') !== 'nf-keep') e.preventDefault(); f(el, e); } });
  document.addEventListener('input', function (e) {
    var t = e.target; if (t.id === 'q') { ST.q = t.value; $('#joblist').innerHTML = jobRows(); }
    else if (t.id === 'cq') { ST.cq = t.value; var p = t.selectionStart; render(); var n = $('#cq'); n.focus(); n.setSelectionRange(p, p); }
    else if (ED && t.closest && t.closest('.item, #e-ddv')) updTot(); else if (t.id === 'p-wht') payCalc('wht-edit'); else if (t.id === 'p-settled' || t.id === 'p-fee') payCalc(t.id === 'p-fee' ? 'wht-edit' : undefined);
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.classList && t.classList.contains('i-name') && ED) { var d = BF.doc(ED), h = BF.itemHistory(d.customerId).find(function (x) { return x.name.toLowerCase() === t.value.trim().toLowerCase(); }), row = t.closest('.item'); if (h) { var src = h.mine || h.any; if (!$('.i-price', row).value) $('.i-price', row).value = src.price; if (src.unit) $('.i-unit', row).value = src.unit; } updTot(); }
    else if (t.id === 'e-ddt' || t.classList && (t.classList.contains('i-dt') || t.classList.contains('i-tax'))) updTot();
    else if (t.id === 'e-date' || t.id === 'e-credit') { var dd = $('#e-dueDate'), cr = $('#e-credit'); if (dd && cr && $('#e-date').value) dd.value = BF.addDays($('#e-date').value, +cr.value || 0); }
    else if (t.id === 'p-whton') payCalc(); else if (t.id === 'r-month') { ST.month = t.value; render(); }
    else if (t.id === 's-logo' && t.files[0]) { var fr = new FileReader(); fr.onload = function () { var im = new Image(); im.onload = function () { var k = Math.min(1, 320 / Math.max(im.width, im.height)), cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); S.settings.company.logo = cv.toDataURL('image/png'); BF.commit().then(render); }; im.src = fr.result; }; fr.readAsDataURL(t.files[0]); }
    else if (t.id === 'b-file' && t.files[0]) { var f = t.files[0], r = new FileReader(); r.onload = async function () { var ok = await ask('นำเข้าไฟล์สำรอง', 'ข้อมูลปัจจุบันทั้งหมดจะถูกแทนที่ด้วยข้อมูลในไฟล์ <b>' + esc(f.name) + '</b> ควรสำรองข้อมูลปัจจุบันก่อน', 'นำเข้าและแทนที่'); if (!ok) return; try { await BF.importJSON(r.result); toast('นำเข้าข้อมูลแล้ว'); go('jobs'); } catch (er) { toast(er.message, 5000); } }; r.readAsText(f); }
  });
  window.addEventListener('hashchange', render); window.addEventListener('resize', fitPreviews);
  document.addEventListener('visibilitychange', async function () { var n = parseHash().name; if (document.visibilityState === 'visible' && BF.Store.db && ['jobs', 'job', 'customers', 'reports', 'rep'].indexOf(n) >= 0 && !ST.busy) { if (await BF.refreshFromCloud()) render(); } });

  BF.ui = { render: render, go: go, ST: ST };
  (async function boot() {
    app.innerHTML = '<div class="card muted" style="text-align:center;margin-top:30vh">กำลังเปิด BizFlow Lite…</div>';
    var note = ''; try { note = await BF.init(); } catch (e) { console.error(e); }
    S = BF.getS(); if (!S) { BF.Store.err = 'เริ่มระบบไม่สำเร็จ'; return; }
    if (!S.settings.setupDone && !location.hash) location.hash = 'setup'; render(); if (note) toast(note, 5000); root.__bfReady = true;
  })();
})(typeof globalThis !== 'undefined' ? globalThis : this);
