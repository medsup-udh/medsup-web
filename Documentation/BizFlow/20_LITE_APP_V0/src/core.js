/* BizFlow Lite — data layer + business rules. State lives in memory (S); persisted to the artifact `db` (when granted)
   and always mirrored to localStorage. Rules follow 02_BUSINESS_RULES.md (BR-*) for the Lite scope (19_LITE_MVP_SCOPE.md). */
(function (root) {
  'use strict';
  var E = root.BFEngine, LS_KEY = 'bizflow.lite.v1', S = null;
  var Store = { mode: 'local', db: null, saved: {}, err: null, chain: Promise.resolve(), ready: false };

  /* ---------- helpers ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function today() { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function addDays(iso, n) { var d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function daysBetween(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000); }
  function uid(p) { return p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  var MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  var MS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  function thDate(iso, short) { if (!iso) return ''; var p = iso.split('-'); return (+p[2]) + ' ' + (short ? MS : MONTHS)[+p[1] - 1] + ' ' + (+p[0] + 543); }
  function fmtTin(t) { var d = String(t || '').replace(/\D/g, ''); return d.length === 13 ? d[0] + '-' + d.slice(1, 5) + '-' + d.slice(5, 10) + '-' + d.slice(10, 12) + '-' + d[12] : (t || ''); }
  function branchText(type, code) { return type === 'BRANCH' ? 'สาขาที่ ' + (code || '').padStart(5, '0') : 'สำนักงานใหญ่'; }
  function err(msg, code) { var e = new Error(msg); e.code = code || 'RULE'; return e; }

  /* ---------- SHA-256 (sync, for content hash + audit chain) ---------- */
  function sha256(str) {
    var ascii = unescape(encodeURIComponent(str));
    function rr(v, a) { return (v >>> a) | (v << (32 - a)); }
    var mp = Math.pow, mw = mp(2, 32), result = '', i, j, words = [], bl = ascii.length * 8;
    var hash = sha256.h = sha256.h || [], k = sha256.k = sha256.k || [], pc = k.length, comp = {};
    for (var c = 2; pc < 64; c++) {
      if (!comp[c]) { for (i = 0; i < 313; i += c) comp[i] = c; hash[pc] = (mp(c, .5) * mw) | 0; k[pc++] = (mp(c, 1 / 3) * mw) | 0; }
    }
    ascii += '\x80'; while (ascii.length % 64 - 56) ascii += '\x00';
    for (i = 0; i < ascii.length; i++) { j = ascii.charCodeAt(i); words[i >> 2] |= j << ((3 - i) % 4) * 8; }
    words[words.length] = ((bl / mw) | 0); words[words.length] = bl;
    for (j = 0; j < words.length;) {
      var w = words.slice(j, j += 16), old = hash; hash = hash.slice(0, 8);
      for (i = 0; i < 64; i++) {
        var w15 = w[i - 15], w2 = w[i - 2], a = hash[0], e = hash[4];
        var t1 = hash[7] + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & hash[5]) ^ (~e & hash[6])) + k[i] +
          (w[i] = (i < 16) ? w[i] : (w[i - 16] + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))) | 0);
        var t2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(t1 + t2) | 0].concat(hash); hash[4] = (hash[4] + t1) | 0;
      }
      for (i = 0; i < 8; i++) hash[i] = (hash[i] + old[i]) | 0;
    }
    for (i = 0; i < 8; i++) for (j = 3; j + 1; j--) { var b = (hash[i] >> (j * 8)) & 255; result += ((b < 16) ? 0 : '') + b.toString(16); }
    return result;
  }

  /* ---------- state ---------- */
  function blank() {
    return {
      v: 1, customers: [], jobs: [], docs: [], payments: [], audit: [], counters: {},
      meta: { createdAt: Date.now(), updatedAt: 0, lastBackupAt: 0 },
      settings: {
        company: { nameTh: '', nameEn: '', address: '', taxId: '', branchType: 'HEAD', branchCode: '00000', phone: '', email: '', bank: '', signer: '', signerTitle: '', logo: '' },
        numbering: { yearMode: 'CE', digits: 4, prefixQT: 'QT', prefixINV: 'INV', prefixRC: 'RC' },
        vatRate: '7.00', creditDays: 30, whtRate: '1.00', whtMinBase: '', allowExempt: false, quoteDays: 15, setupDone: false
      }
    };
  }
  function getS() { return S; }
  function hasData(x) { return !!(x && (x.settings && x.settings.setupDone || (x.docs && x.docs.length) || (x.customers && x.customers.length))); }
  function normalize(x) { var b = blank(); if (!x) return b; Object.keys(b).forEach(function (k) { if (x[k] == null) x[k] = b[k]; }); Object.keys(b.settings).forEach(function (k) { if (x.settings[k] == null) x.settings[k] = b.settings[k]; }); ['company', 'numbering'].forEach(function (g) { Object.keys(b.settings[g]).forEach(function (k) { if (x.settings[g][k] == null) x.settings[g][k] = b.settings[g][k]; }); }); return x; }

  /* ---------- persistence ---------- */
  var BASE = 'bizflow/main';
  function keyPath(key) { var p = key.split(':'); return BASE + '/' + p[0] + '/' + p[1]; }
  function snapshotKeys() {
    var m = {};
    m['kv:settings'] = { v: S.settings }; m['kv:counters'] = { v: S.counters }; m['kv:meta'] = { v: S.meta };
    ['customers', 'jobs', 'docs', 'payments'].forEach(function (c) { S[c].forEach(function (o) { m[c + ':' + o.id] = o; }); });
    var byMonth = {};
    S.audit.forEach(function (a) { var ym = new Date(a.ts).toISOString().slice(0, 7).replace('-', ''); (byMonth[ym] = byMonth[ym] || []).push(a); });
    Object.keys(byMonth).forEach(function (ym) { m['audit:' + ym] = { events: byMonth[ym] }; });
    return m;
  }
  function mirrorLocal() { try { localStorage.setItem(LS_KEY, JSON.stringify(S)); return true; } catch (e) { return false; } }
  function readLocal() { try { var t = localStorage.getItem(LS_KEY); return t ? JSON.parse(t) : null; } catch (e) { return null; } }
  function withTimeout(p, ms) { return new Promise(function (res, rej) { var t = setTimeout(function () { rej(new Error('timeout')); }, ms); p.then(function (v) { clearTimeout(t); res(v); }, function (e) { clearTimeout(t); rej(e); }); }); }
  async function loadCloud() {
    var db = Store.db, out = blank(), found = false, saved = {};
    async function coll(name) { var q = await db.collection(BASE + '/' + name).get(); return q.docs.map(function (d) { return d.data(); }); }
    for (var kv of ['settings', 'counters', 'meta']) {
      var d = await db.doc(BASE + '/kv/' + kv).get();
      if (d.exists) { out[kv] = d.data().v; found = true; saved['kv:' + kv] = JSON.stringify(d.data()); }
    }
    for (var c of ['customers', 'jobs', 'docs', 'payments']) {
      var arr = await coll(c); if (arr.length) found = true; out[c] = arr; arr.forEach(function (o) { saved[c + ':' + o.id] = JSON.stringify(o); });
    }
    var au = await coll('audit'); au.forEach(function (x) { out.audit = out.audit.concat(x.events || []); });
    out.audit.sort(function (a, b) { return a.n - b.n; });
    var q = await db.collection(BASE + '/audit').get();
    q.docs.forEach(function (d) { saved['audit:' + d.id] = JSON.stringify(d.data()); });
    return { state: found ? normalize(out) : null, saved: saved };
  }
  async function init() {
    var local = readLocal(), cloud = null;
    try {
      var api = root.claude && root.claude.use ? await withTimeout(root.claude.use('db'), 8000) : null;
      if (api) { Store.db = api; cloud = await withTimeout(loadCloud(), 15000); }
    } catch (e) { Store.db = null; Store.err = 'ไม่สามารถเชื่อมต่อที่เก็บข้อมูลออนไลน์ — ใช้ข้อมูลในเครื่องนี้ชั่วคราว'; }
    Store.mode = Store.db ? 'cloud' : 'local';
    var note = '';
    if (Store.db && cloud && cloud.state) {
      var cu = cloud.state.meta.updatedAt || 0, lu = local && local.meta ? (local.meta.updatedAt || 0) : 0;
      if (local && lu > cu + 1000 && hasData(local)) { S = normalize(local); Store.saved = cloud.saved; note = 'พบข้อมูลในเครื่องที่ใหม่กว่า ส่งขึ้นที่เก็บข้อมูลออนไลน์แล้ว'; await persist(); }
      else { S = cloud.state; Store.saved = cloud.saved; mirrorLocal(); }
    } else if (Store.db && local && hasData(local)) { S = normalize(local); Store.saved = {}; note = 'ย้ายข้อมูลจากเครื่องนี้ขึ้นที่เก็บข้อมูลออนไลน์แล้ว'; await persist(); }
    else if (local) { S = normalize(local); Store.saved = {}; }
    else { S = blank(); Store.saved = {}; }
    Store.ready = true; return note;
  }
  function persist() { // serialised; local mirror first, then cloud diff
    Store.chain = Store.chain.then(async function () {
      mirrorLocal();
      if (!Store.db) return;
      try {
        var snap = snapshotKeys(), keys = Object.keys(snap);
        for (var i = 0; i < keys.length; i++) {
          var s = JSON.stringify(snap[keys[i]]);
          if (Store.saved[keys[i]] !== s) { await Store.db.doc(keyPath(keys[i])).set(JSON.parse(s)); Store.saved[keys[i]] = s; }
        }
        for (var k in Store.saved) if (!(k in snap)) { await Store.db.doc(keyPath(k)).delete(); delete Store.saved[k]; }
        Store.err = null;
      } catch (e) { Store.err = 'บันทึกขึ้นที่เก็บข้อมูลออนไลน์ไม่สำเร็จ (' + (e && e.code || e && e.message || 'error') + ') — ข้อมูลยังอยู่ในเครื่องนี้ จะลองใหม่เมื่อบันทึกครั้งถัดไป'; }
    });
    return Store.chain;
  }
  async function refreshFromCloud() { // after returning to the app; never while an unsaved edit is open
    if (!Store.db) return false;
    try { var c = await withTimeout(loadCloud(), 15000); if (c.state && (c.state.meta.updatedAt || 0) > (S.meta.updatedAt || 0)) { S = c.state; Store.saved = c.saved; mirrorLocal(); return true; } } catch (e) { }
    return false;
  }
  async function freshCounters() { // another device may have issued numbers since we loaded
    if (!Store.db) return;
    try { var d = await withTimeout(Store.db.doc(BASE + '/kv/counters').get(), 8000); if (d.exists) { var cc = d.data().v || {}; Object.keys(cc).forEach(function (k) { if ((cc[k] || 0) > (S.counters[k] || 0)) S.counters[k] = cc[k]; }); } } catch (e) { }
  }
  function commit() { S.meta.updatedAt = Date.now(); return persist(); }

  /* ---------- audit (append-only, hash chained) ---------- */
  function audit(type, docId, o) {
    o = o || {}; var last = S.audit[S.audit.length - 1], n = last ? last.n + 1 : 1, ts = Date.now();
    var body = [n, ts, type, docId || null, o.related || null, o.prev == null ? null : o.prev, o.next == null ? null : o.next, o.reason || null];
    S.audit.push({ n: n, ts: ts, type: type, docId: docId || null, related: o.related || null, prev: body[5], next: body[6], reason: body[7], hash: sha256((last ? last.hash : '0') + JSON.stringify(body)) });
  }
  function verifyAudit() {
    var prev = '0';
    for (var i = 0; i < S.audit.length; i++) { var a = S.audit[i]; if (a.hash !== sha256(prev + JSON.stringify([a.n, a.ts, a.type, a.docId, a.related, a.prev, a.next, a.reason]))) return { ok: false, at: a.n }; prev = a.hash; }
    return { ok: true, count: S.audit.length };
  }

  /* ---------- lookups ---------- */
  function cust(id) { return S.customers.find(function (c) { return c.id === id; }); }
  function job(id) { return S.jobs.find(function (j) { return j.id === id; }); }
  function doc(id) { return S.docs.find(function (d) { return d.id === id; }); }
  function jobDocs(jobId) { return S.docs.filter(function (d) { return d.jobId === jobId; }); }
  function payFor(invId, activeOnly) { return S.payments.filter(function (p) { return p.invId === invId && (!activeOnly || p.status === 'active'); }); }
  function sellerSnap() { var c = S.settings.company; return JSON.parse(JSON.stringify(c)); }
  function buyerSnap(c) { return { name: c.name, taxId: c.taxId || '', isVat: !!c.isVat, branchType: c.branchType || 'HEAD', branchCode: c.branchCode || '00000', address: c.address || '', contact: c.contact || '' }; }
  function invState(inv) {
    var pays = payFor(inv.id, true), paid = '0.00', wht = '0.00';
    pays.forEach(function (p) { paid = E.add(paid, p.settled); wht = E.add(wht, p.wht); });
    var remaining = inv.status === 'issued' ? E.sub(inv.calc.grand, paid) : '0.00';
    var st = inv.status !== 'issued' ? inv.status : (E.cmp(remaining, '0.00') <= 0 ? 'PAID' : (E.cmp(paid, '0.00') > 0 ? 'PARTIAL' : 'UNPAID'));
    var overdue = inv.status === 'issued' && st !== 'PAID' && inv.dueDate && inv.dueDate < today();
    return { paid: paid, wht: wht, remaining: remaining, status: st, overdue: overdue, overdueDays: overdue ? daysBetween(inv.dueDate, today()) : 0, payments: pays };
  }
  function jobSummary(j) {
    var ds = jobDocs(j.id), qt = ds.filter(function (d) { return d.type === 'QT' && d.status !== 'cancelled'; }), inv = ds.filter(function (d) { return d.type === 'INV' && (d.status === 'issued' || d.status === 'draft'); });
    var issuedInv = inv.filter(function (d) { return d.status === 'issued'; })[0], st = invState(issuedInv || { status: 'draft' }), label, tone;
    if (issuedInv) {
      var s = invState(issuedInv);
      if (s.status === 'PAID') { label = 'ปิดงาน'; tone = 'paid'; } else if (s.overdue) { label = 'เกินกำหนด ' + s.overdueDays + ' วัน'; tone = 'over'; } else if (s.status === 'PARTIAL') { label = 'ชำระบางส่วน'; tone = 'part'; } else { label = 'รอรับเงิน'; tone = 'issued'; }
      return { label: label, tone: tone, balance: s.remaining, total: issuedInv.calc.grand, docs: ds, inv: issuedInv };
    }
    if (inv.length) return { label: 'ร่างใบกำกับภาษี', tone: 'draft', balance: null, docs: ds };
    if (qt.length) return { label: qt[0].status === 'issued' ? 'เสนอราคาแล้ว' : 'ร่างใบเสนอราคา', tone: qt[0].status === 'issued' ? 'issued' : 'draft', balance: null, docs: ds };
    return { label: 'ยกเลิก', tone: 'cancel', balance: null, docs: ds };
  }

  /* ---------- customers & settings ---------- */
  function saveCustomer(c) {
    c.name = String(c.name || '').trim(); if (!c.name) throw err('กรุณากรอกชื่อลูกค้า');
    c.taxId = String(c.taxId || '').replace(/\D/g, '');
    if (c.taxId && !E.tinCheck(c.taxId)) throw err('เลขประจำตัวผู้เสียภาษีไม่ถูกต้อง (ต้อง 13 หลักและผ่านการตรวจเลขท้าย)', 'TIN');
    if (c.isVat && !c.taxId) throw err('ลูกค้าที่จดทะเบียน VAT ต้องมีเลขประจำตัวผู้เสียภาษี', 'TIN');
    if (c.branchType === 'BRANCH' && !/^\d{5}$/.test(c.branchCode || '')) throw err('รหัสสาขาต้องเป็นตัวเลข 5 หลัก');
    if (c.branchType === 'HEAD') c.branchCode = '00000';
    if (!c.id) { c.id = uid('c'); c.createdAt = Date.now(); c.active = true; S.customers.push(c); audit('CUSTOMER.CREATED', c.id, { next: c.name }); } else audit('CUSTOMER.UPDATED', c.id, { next: c.name });
    return commit().then(function () { return c; });
  }
  function saveSettings(patch) {
    var s = S.settings, c = patch.company, tax = String(c.taxId || '').replace(/\D/g, '');
    if (!c.nameTh.trim()) throw err('กรุณากรอกชื่อบริษัท'); if (!c.address.trim()) throw err('กรุณากรอกที่อยู่');
    if (!E.tinCheck(tax)) throw err('เลขประจำตัวผู้เสียภาษีของบริษัทไม่ถูกต้อง', 'TIN');
    if (c.branchType === 'BRANCH' && !/^\d{5}$/.test(c.branchCode)) throw err('รหัสสาขาต้องเป็นตัวเลข 5 หลัก'); if (c.branchType === 'HEAD') c.branchCode = '00000';
    c.taxId = tax; var before = JSON.stringify(s);
    Object.keys(patch).forEach(function (k) { s[k] = patch[k]; }); s.setupDone = true;
    audit('SETTINGS.UPDATED', null, { prev: before.length + 'B', next: JSON.stringify(s).length + 'B' });
    return commit();
  }

  /* ---------- documents ---------- */
  function emptyItem() { return { name: '', unit: 'ชิ้น', qty: '1', price: '', discType: 'NONE', discVal: '', tax: 'VAT' }; }
  function newJob(customerId, po) { var j = { id: uid('j'), customerId: customerId, po: String(po || '').trim(), createdAt: Date.now() }; S.jobs.push(j); return j; }
  function newDraft(type, jobId, from) {
    var j = job(jobId), c = cust(j.customerId), t = today(), d = {
      id: uid('d'), jobId: jobId, type: type, status: 'draft', no: null, date: t, dueDate: '', validUntil: '', deliveryDate: type === 'INV' ? t : '', customerId: c.id, buyer: buyerSnap(c), po: j.po,
      priceMode: 'EXCLUSIVE', items: [emptyItem()], docDisc: { type: 'NONE', val: '' }, notes: '', terms: '', createdAt: Date.now(), updatedAt: Date.now(), sourceId: from ? from.id : null
    };
    if (type === 'INV') d.dueDate = addDays(t, +c.creditDays || +S.settings.creditDays || 0);
    if (type === 'QT') d.validUntil = addDays(t, +S.settings.quoteDays || 15);
    if (from) { d.items = JSON.parse(JSON.stringify(from.items)); d.priceMode = from.priceMode; d.docDisc = JSON.parse(JSON.stringify(from.docDisc)); d.notes = from.notes || ''; }
    S.docs.push(d); audit('DOCUMENT.DRAFT_CREATED', d.id, { next: type, related: from ? from.id : null }); return d;
  }
  function saveDraft(d) { var cur = doc(d.id); if (!cur || cur.status !== 'draft') throw err('บันทึกได้เฉพาะฉบับร่าง'); Object.assign(cur, d, { updatedAt: Date.now() }); return commit(); }
  function deleteDraft(id) {
    var d = doc(id); if (!d || d.status !== 'draft') throw err('ลบได้เฉพาะฉบับร่าง');
    S.docs = S.docs.filter(function (x) { return x.id !== id; }); audit('DOCUMENT.DRAFT_DELETED', id, { prev: d.type });
    if (!jobDocs(d.jobId).length) S.jobs = S.jobs.filter(function (j) { return j.id !== d.jobId; });
    return commit();
  }
  function calcOf(d) { return E.calc({ priceMode: d.priceMode, vatRate: S.settings.vatRate, lines: d.items.map(function (i) { return { qty: i.qty, price: i.price, discType: i.discType, discVal: i.discVal, tax: i.tax }; }), docDisc: d.docDisc }); }
  function formatNo(type, date, n) { var nm = S.settings.numbering, y = +date.slice(0, 4); return nm['prefix' + type] + '-' + (nm.yearMode === 'BE' ? y + 543 : y) + '-' + String(n).padStart(nm.digits, '0'); }
  function allocNo(type, date) { var key = type + ':' + date.slice(0, 4); S.counters[key] = (S.counters[key] || 0) + 1; return formatNo(type, date, S.counters[key]); }
  function canonical(d) { return JSON.stringify([d.no, d.type, d.date, d.dueDate, d.validUntil, d.deliveryDate, d.buyer, d.seller, d.items, d.docDisc, d.priceMode, d.po, d.calc, d.remark || '', d.replaces || '', d.terms || '', d.notes || '']); }
  function checkIssue(d, opts) {
    var s = S.settings.company; opts = opts || {};
    if (!S.settings.setupDone || !s.nameTh || !E.tinCheck(s.taxId) || !s.address) throw err('ตั้งค่าข้อมูลบริษัท (ชื่อ ที่อยู่ เลขผู้เสียภาษี) ให้ครบก่อนออกเอกสาร', 'SETUP');
    if (!d.items.length || d.items.every(function (i) { return !String(i.name).trim(); })) throw err('ใส่รายการสินค้าอย่างน้อย 1 รายการ');
    d.items.forEach(function (i, n) { if (!String(i.name).trim()) throw err('บรรทัดที่ ' + (n + 1) + ': ยังไม่ได้ใส่ชื่อรายการ'); });
    var t = today(); if (d.date > t) throw err('วันที่เอกสารห้ามเป็นวันในอนาคต', 'DATE');
    if (d.type === 'INV') {
      if (d.buyer.isVat && (!d.buyer.taxId || !d.buyer.address)) throw err('ลูกค้าจด VAT ต้องมีเลขผู้เสียภาษีและที่อยู่ก่อนออกใบกำกับภาษี', 'BUYER');
      if (!d.buyer.address) throw err('ใส่ที่อยู่ลูกค้าก่อนออกใบกำกับภาษี', 'BUYER');
      if (d.dueDate && d.dueDate < d.date) throw err('วันครบกำหนดต้องไม่ก่อนวันที่ใบกำกับภาษี', 'DATE');
      if (!d.replaces) {
        var yr = d.date.slice(0, 4), latest = '';
        S.docs.forEach(function (x) { if (x.type === 'INV' && x.no && x.date.slice(0, 4) === yr && x.date > latest) latest = x.date; });
        if (latest && d.date < latest) throw err('วันที่ใบกำกับภาษีต้องไม่ก่อนฉบับล่าสุด (' + thDate(latest) + ') เพราะเลขที่ต้องเรียงตามวันที่', 'DATE');
        if (d.deliveryDate && d.deliveryDate !== d.date && !opts.confirmDate) { var e = err('วันที่ใบกำกับภาษีไม่ตรงกับวันส่งมอบสินค้า — ตามมาตรา 78 ความรับผิดทางภาษีเกิดเมื่อส่งมอบสินค้า', 'CONFIRM_DATE'); throw e; }
      } else {
        var o = doc(d.replaces); if (!o || o.status !== 'issued') throw err('ใบกำกับภาษีเดิมไม่อยู่ในสถานะที่ออกแทนได้'); if (d.date !== o.date) throw err('ฉบับแทนต้องลงวันที่เดียวกับฉบับเดิม', 'DATE');
        if (!d.remark || d.remark.indexOf(o.no) < 0) throw err('หมายเหตุต้องระบุว่ายกเลิกและออกแทนใบกำกับภาษีเลขที่ ' + o.no, 'REMARK');
      }
    }
    if (d.type === 'QT' && d.validUntil && d.validUntil < d.date) throw err('วันยืนราคาต้องไม่ก่อนวันที่ใบเสนอราคา', 'DATE');
  }
  async function issue(id, opts) {
    var d = doc(id); if (!d || d.status !== 'draft') throw err('ออกได้เฉพาะฉบับร่าง');
    var c = cust(d.customerId); d.items = d.items.map(function (i) { return Object.assign({}, i, { name: String(i.name).trim() }); });
    checkIssue(d, opts); var calc = calcOf(d); if (E.cmp(calc.grand, '0') <= 0 && d.type === 'INV') throw err('ยอดสุทธิของใบกำกับภาษีต้องมากกว่า 0');
    await freshCounters();
    d.calc = calc; d.seller = sellerSnap(); d.engine = E.VERSION; d.no = allocNo(d.type, d.date); d.status = 'issued'; d.issuedAt = Date.now();
    if (d.type === 'INV') d.terms = d.terms || '';
    d.hash = sha256(canonical(d));
    if (d.replaces) {
      var o = doc(d.replaces); o.status = 'superseded'; o.supersededBy = d.id; o.cancel = { code: 'REPLACED', reason: d.remark, at: Date.now() };
      payFor(o.id, true).forEach(function (p) { p.invId = d.id; p.transferredFrom = o.id; audit('ALLOCATION.TRANSFERRED', p.id, { related: d.id, prev: o.no, next: d.no }); });
      audit('DOCUMENT.SUPERSEDED', o.id, { related: d.id, reason: d.remark });
    }
    audit('DOCUMENT.ISSUED', d.id, { next: d.no, related: d.sourceId || d.replaces || null });
    var cc = cust(d.customerId); if (cc) { /* remember last price per item (derived later from documents) */ }
    await commit(); return d;
  }
  async function cancelDoc(id, reason) {
    var d = doc(id); if (!d || d.status !== 'issued') throw err('ยกเลิกได้เฉพาะเอกสารที่ออกแล้ว'); reason = String(reason || '').trim();
    if (reason.length < 10) throw err('ต้องระบุเหตุผลการยกเลิกอย่างน้อย 10 ตัวอักษร');
    if (d.type === 'INV' && payFor(d.id, true).length) throw err('ใบกำกับภาษีนี้มีการรับชำระเงินแล้ว — กลับรายการรับชำระ (ยกเลิกใบเสร็จ) ก่อน', 'HASPAY');
    if (d.type === 'RC') return reversePayment(d.paymentId, reason);
    d.status = 'cancelled'; d.cancel = { code: 'CANCELLED', reason: reason, at: Date.now() }; audit('DOCUMENT.CANCELLED', d.id, { prev: 'issued', next: 'cancelled', reason: reason }); await commit(); return d;
  }
  function startReplacement(invId) {
    var o = doc(invId); if (!o || o.type !== 'INV' || o.status !== 'issued') throw err('ออกแทนได้เฉพาะใบกำกับภาษีที่ออกแล้ว');
    if (S.docs.some(function (x) { return x.replaces === invId && x.status === 'draft'; })) return S.docs.filter(function (x) { return x.replaces === invId && x.status === 'draft'; })[0];
    var d = JSON.parse(JSON.stringify(o)); ['no', 'hash', 'issuedAt', 'calc', 'seller', 'engine', 'cancel', 'supersededBy'].forEach(function (k) { delete d[k]; });
    d.id = uid('d'); d.status = 'draft'; d.replaces = o.id; d.sourceId = o.id; d.date = o.date; d.createdAt = Date.now(); d.updatedAt = Date.now();
    d.remark = 'ยกเลิกและออกใบกำกับภาษีฉบับนี้แทนฉบับเลขที่ ' + o.no + ' ลงวันที่ ' + thDate(o.date) + ' เนื่องจาก ';
    S.docs.push(d); audit('DOCUMENT.REPLACEMENT_STARTED', d.id, { related: o.id }); return d;
  }

  /* ---------- payments & receipts ---------- */
  function whtFor(inv, cu, settled) {
    var s = invState(inv); if (!cu || !cu.whtEnabled) return '0.00';
    var min = S.settings.whtMinBase; if (min && E.cmp(inv.calc.vatableBase, min) < 0) return '0.00';
    return E.whtSuggest({ rate: cu.whtRate || S.settings.whtRate, base: inv.calc.vatableBase, grand: inv.calc.grand, settled: settled, remaining: s.remaining, alreadyWithheld: s.wht });
  }
  async function createPayment(invId, p) {
    var inv = doc(invId); if (!inv || inv.type !== 'INV' || inv.status !== 'issued') throw err('รับเงินได้เฉพาะใบกำกับภาษีที่ออกแล้ว');
    var st = invState(inv), settled = E.toDec(E.parseScaled(p.settled, 2)), wht = E.toDec(E.parseScaled(p.wht || 0, 2)), fee = E.toDec(E.parseScaled(p.fee || 0, 2));
    if (E.cmp(settled, '0') <= 0) throw err('จำนวนที่ตัดหนี้ต้องมากกว่า 0'); if (E.cmp(settled, st.remaining) > 0) throw err('จำนวนที่ตัดหนี้ (' + E.fmt(settled) + ') เกินยอดคงเหลือ (' + E.fmt(st.remaining) + ')', 'OVER');
    if (E.cmp(wht, '0') < 0 || E.cmp(fee, '0') < 0) throw err('ภาษีหักและค่าธรรมเนียมต้องไม่ติดลบ');
    var received = E.sub(E.sub(settled, wht), fee); if (E.cmp(received, '0') <= 0) throw err('เงินที่ได้รับต้องมากกว่า 0 (ตรวจภาษีหักและค่าธรรมเนียม)');
    if (!p.date || p.date > today()) throw err('วันที่รับเงินห้ามเป็นวันในอนาคต', 'DATE'); if (p.date < inv.date) throw err('วันที่รับเงินต้องไม่ก่อนวันที่ใบกำกับภาษี', 'DATE');
    await freshCounters();
    var pay = { id: uid('p'), jobId: inv.jobId, invId: inv.id, date: p.date, method: p.method || 'โอน', settled: settled, wht: wht, fee: fee, received: received, cert: String(p.cert || '').trim(), ref: String(p.ref || '').trim(), status: 'active', createdAt: Date.now() };
    var rc = {
      id: uid('d'), jobId: inv.jobId, type: 'RC', status: 'issued', date: p.date, customerId: inv.customerId, buyer: JSON.parse(JSON.stringify(inv.buyer)), seller: sellerSnap(), po: inv.po, paymentId: pay.id, engine: E.VERSION,
      invRef: { id: inv.id, no: inv.no, date: inv.date, grand: inv.calc.grand, prevPaid: st.paid, thisPaid: settled, remaining: E.sub(st.remaining, settled) },
      pay: { settled: settled, wht: wht, fee: fee, received: received, method: pay.method, ref: pay.ref, cert: pay.cert, whtRate: (cust(inv.customerId) || {}).whtRate || S.settings.whtRate, whtBase: inv.calc.vatableBase },
      calc: { grand: settled, amountInWords: E.bahtText(received) }, createdAt: Date.now()
    };
    rc.no = allocNo('RC', rc.date); rc.issuedAt = Date.now(); rc.hash = sha256(JSON.stringify([rc.no, rc.date, rc.buyer, rc.seller, rc.invRef, rc.pay])); pay.rcId = rc.id;
    S.payments.push(pay); S.docs.push(rc); audit('PAYMENT.RECORDED', pay.id, { related: inv.id, next: settled + '/' + wht + '/' + received }); audit('DOCUMENT.ISSUED', rc.id, { next: rc.no, related: inv.id });
    await commit(); return rc;
  }
  async function reversePayment(payId, reason) {
    var p = S.payments.find(function (x) { return x.id === payId; }); reason = String(reason || '').trim();
    if (!p || p.status !== 'active') throw err('ไม่พบการรับชำระที่ยังมีผล'); if (reason.length < 10) throw err('ต้องระบุเหตุผลอย่างน้อย 10 ตัวอักษร');
    p.status = 'reversed'; p.reverseReason = reason; p.reversedAt = Date.now(); var rc = doc(p.rcId);
    if (rc) { rc.status = 'cancelled'; rc.cancel = { code: 'PAYMENT_REVERSED', reason: reason, at: Date.now() }; }
    audit('PAYMENT.REVERSED', p.id, { related: p.invId, reason: reason }); audit('DOCUMENT.CANCELLED', p.rcId, { prev: 'issued', next: 'cancelled', reason: reason });
    await commit(); return rc;
  }

  /* ---------- suggestions ---------- */
  function itemHistory(customerId) { // last price per item name, this customer first (BR-PR-03)
    var map = {};
    S.docs.filter(function (d) { return (d.type === 'QT' || d.type === 'INV') && d.status !== 'draft' && d.no; }).sort(function (a, b) { return a.issuedAt - b.issuedAt; }).forEach(function (d) {
      d.items.forEach(function (i) { var k = i.name.toLowerCase(), r = map[k] = map[k] || { name: i.name }; r.any = { price: i.price, unit: i.unit, date: d.date, mode: d.priceMode }; if (d.customerId === customerId) r.mine = { price: i.price, unit: i.unit, date: d.date, mode: d.priceMode }; });
    });
    return Object.keys(map).map(function (k) { return map[k]; });
  }

  /* ---------- reports ---------- */
  function csv(rows) { return '﻿' + rows.map(function (r) { return r.map(function (v) { v = String(v == null ? '' : v); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n'); }
  function reportAR() {
    var rows = S.docs.filter(function (d) { return d.type === 'INV' && d.status === 'issued'; }).map(function (d) { var s = invState(d); return { doc: d, st: s, customer: d.buyer.name, no: d.no, date: d.date, due: d.dueDate, total: d.calc.grand, paid: s.paid, wht: s.wht, remaining: s.remaining, over: s.overdueDays }; }).filter(function (r) { return E.cmp(r.remaining, '0') > 0; });
    rows.sort(function (a, b) { return (a.due || '9') < (b.due || '9') ? -1 : 1; }); return rows;
  }
  function reportReceipts(ym) {
    return S.payments.filter(function (p) { return p.status === 'active' && p.date.slice(0, 7) === ym; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }).map(function (p) { var rc = doc(p.rcId), inv = doc(p.invId); return { p: p, rcNo: rc ? rc.no : '', invNo: inv ? inv.no : '', customer: inv ? inv.buyer.name : '', date: p.date, settled: p.settled, wht: p.wht, fee: p.fee, received: p.received }; });
  }
  function reportSales(ym) {
    return S.docs.filter(function (d) { return d.type === 'INV' && d.no && d.date.slice(0, 7) === ym; }).sort(function (a, b) { return a.no < b.no ? -1 : 1; }).map(function (d) {
      var base = E.add(d.calc.vatableBase, d.calc.exemptAmount), live = d.status === 'issued', note = d.status === 'cancelled' ? 'ยกเลิก: ' + (d.cancel && d.cancel.reason || '') : d.status === 'superseded' ? 'ถูกแทนที่โดย ' + (doc(d.supersededBy) || {}).no : d.replaces ? 'ออกแทน ' + (doc(d.replaces) || {}).no + ' (ข้อ 25)' : '';
      return { doc: d, live: live, no: d.no, date: d.date, buyer: d.buyer.name, taxId: d.buyer.taxId, branch: d.buyer.taxId ? branchText(d.buyer.branchType, d.buyer.branchCode) : '', base: base, vat: d.calc.vat, note: note };
    });
  }

  /* ---------- backup ---------- */
  function exportJSON() { S.meta.lastBackupAt = Date.now(); return commit().then(function () { return JSON.stringify({ app: 'bizflow-lite', v: 1, exportedAt: new Date().toISOString(), data: S }, null, 1); }); }
  async function importJSON(text) {
    var x; try { x = JSON.parse(text); } catch (e) { throw err('ไฟล์ไม่ถูกต้อง (อ่านไม่ได้)'); }
    if (!x || x.app !== 'bizflow-lite' || !x.data || !Array.isArray(x.data.docs) || !x.data.settings) throw err('ไม่ใช่ไฟล์สำรองของ BizFlow Lite');
    var v = verifyAuditOf(x.data); if (!v.ok) throw err('ไฟล์สำรองถูกแก้ไข (ประวัติการทำงานไม่ต่อเนื่องที่รายการ ' + v.at + ')'); S = normalize(x.data); return commit();
  }
  function verifyAuditOf(data) { var prev = '0', a; for (var i = 0; i < (data.audit || []).length; i++) { a = data.audit[i]; if (a.hash !== sha256(prev + JSON.stringify([a.n, a.ts, a.type, a.docId, a.related, a.prev, a.next, a.reason]))) return { ok: false, at: a.n }; prev = a.hash; } return { ok: true }; }

  root.BF = {
    E: E, Store: Store, esc: esc, today: today, addDays: addDays, daysBetween: daysBetween, uid: uid, thDate: thDate, fmtTin: fmtTin, branchText: branchText, sha256: sha256, MONTHS: MONTHS,
    init: init, getS: getS, commit: commit, refreshFromCloud: refreshFromCloud, verifyAudit: verifyAudit,
    cust: cust, job: job, doc: doc, jobDocs: jobDocs, payFor: payFor, invState: invState, jobSummary: jobSummary, buyerSnap: buyerSnap,
    saveCustomer: saveCustomer, saveSettings: saveSettings, newJob: newJob, newDraft: newDraft, saveDraft: saveDraft, deleteDraft: deleteDraft, calcOf: calcOf, emptyItem: emptyItem,
    issue: issue, cancelDoc: cancelDoc, startReplacement: startReplacement, createPayment: createPayment, reversePayment: reversePayment, whtFor: whtFor,
    itemHistory: itemHistory, csv: csv, reportAR: reportAR, reportReceipts: reportReceipts, reportSales: reportSales, exportJSON: exportJSON, importJSON: importJSON, blankState: blank
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
