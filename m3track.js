/* ติดตามเอกสาร (17 ธ.ค. 2569) — ส่วนขยายของ app.js แทนหน้ารายการ "เอกสาร" เดิม (หน้ารายละเอียดใช้ของเดิม)
   - ค้นหาทุกเมนูในหน้าเดียว · พัสดุกรองตามหน่วยงานได้ · คอลัมน์ "ขั้นตอนล่าสุด" (ใคร ทำอะไร เมื่อไร)
   - ส่งออก Excel ทุกรายการตามตัวกรอง (ตัวเลขเดียวกับ "พบ n รายการ") · งานประเมินวัสดุของหน่วยงานอยู่ด้านบน
   - สิทธิ์การเห็นตาม Backend เดิม: หน่วยงานเห็นเฉพาะของหน่วยงาน · ร่างที่ยังไม่ส่งเห็นเฉพาะผู้เขียน */
(window.MEDSUP_PLUGINS = window.MEDSUP_PLUGINS || []).push(function (X) {
  'use strict';
  var el = X.el, add = X.add, clear = X.clear, callApi = X.callApi, guard = X.guard, toast = X.toast, A = X.app;
  if (!A) return;
  X.STATUS_LABEL.IN_REVIEW = 'พัสดุรับเรื่องแล้ว';
  var MODS = ['M1', 'M2', 'M4', 'M5', 'M6'], MOD_NAME = { M1: 'แจ้งปัญหาวัสดุ', M2: 'ประเมินวัสดุ', M4: 'เบิกวัสดุควบคุม', M5: 'ขอซื้อนอกแผน', M6: 'ยืนยันขอซื้อในแผน' };
  var STEP = { SUBMIT: 'ส่งเรื่อง', RECEIVE: 'พัสดุรับเรื่อง', RETURN: 'ส่งกลับแก้ไข', COMPLETE: 'ปิดงาน', CANCEL: 'ยกเลิก', APPROVE: 'อนุมัติ', REJECT: 'ไม่อนุมัติ' };
  function modName(m) { return MOD_NAME[m] || m || '-'; }
  function stepText(d) {
    var s = d.last_step;
    if (!s) return d.status === 'DRAFT' ? 'ยังไม่ส่ง' : '-';
    return (STEP[s.action] || X.actionLabel(s.action)) + ' ' + A.thaiDate(s.acted_at);
  }

  var xlsxReady = null;
  function loadXlsx() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (!xlsxReady) xlsxReady = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = 'vendor/xlsx.full.min.js';
      s.onload = function () { res(window.XLSX); }; s.onerror = function () { xlsxReady = null; rej(new Error('โหลดตัวสร้าง Excel ไม่สำเร็จ ตรวจสอบอินเทอร์เน็ต')); };
      document.head.appendChild(s);
    });
    return xlsxReady;
  }

  function evalBox(view, alive) {
    var me = X.me();
    if (!me.department_id || !(X.hasRole('USER') || X.hasRole('OFFICER'))) return;
    var slot = el('div'); view.appendChild(slot);
    callApi('m2.tasks').then(function (r) {
      if (!alive() || !r.ok || !r.data.length) return;
      var c = add(el('div', null, 'card'), el('h2', 'งานประเมินวัสดุของหน่วยงาน (' + r.data.length + ' รายการ)'));
      var ul = el('ul', null, 'tasklist');
      r.data.forEach(function (t) {
        var a = el('a', null, 'task', { href: '#/evalform/' + encodeURIComponent(t.assignment_id) });
        var st = t.submitted_at ? el('span', 'ส่งครบแล้ว', 'chip ok') : t.overdue ? el('span', 'เลยกำหนด', 'chip bad') : el('span', 'รอประเมิน', 'chip');
        add(a, add(el('div', null, 'task-main'), el('b', t.item_name), el('span', ' · ' + (t.product_name || t.vendor_text || ''), 'muted')),
            add(el('div', null, 'task-meta'), st, el('span', ' ประเมินแล้ว ' + t.evaluated + '/' + t.max_evaluators + ' ท่าน · ภายใน ' + A.thaiDate(t.due_date), 'muted')));
        ul.appendChild(add(el('li'), a));
      });
      slot.appendChild(add(c, ul));
    });
  }

  function table(rows) {
    var wrap = el('div', null, 'scroll'), t = el('table', null, 'stack'), head = el('tr');
    var heads = ['เลขที่', 'เรื่อง', 'เมนู', 'สถานะ', 'หน่วยงาน', 'ขั้นตอนล่าสุด'];
    heads.forEach(function (h) { head.appendChild(el('th', h)); });
    add(t, add(el('thead'), head));
    var tb = el('tbody');
    rows.forEach(function (d) {
      var tr = el('tr', null, 'click', { tabindex: '0', role: 'link' });
      var go = function () { location.hash = '#/documents/' + encodeURIComponent(d.id); };
      tr.addEventListener('click', go); tr.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') go(); });
      add(tr, el('td', d.doc_no || '(ยังไม่มีเลขที่)'), el('td', d.title), el('td', modName(d.module)), add(el('td'), X.badge(d.status)), el('td', d.department_name || '-'), el('td', stepText(d)));
      [].forEach.call(tr.children, function (td, i) { td.setAttribute('data-label', heads[i]); });
      tb.appendChild(tr);
    });
    add(t, tb); wrap.appendChild(t); return wrap;
  }

  function pageTrack(view, args, alive) {
    var officer = X.hasRole('OFFICER');
    X.pageTitle(view, 'ติดตามเอกสาร', officer ? 'ค้นหาจากเลขที่ ชื่อเรื่อง หน่วยงาน หรือชื่อผู้ขอ · ทุกเมนูในหน้าเดียว' : 'เอกสารของหน่วยงาน ทุกเมนูในหน้าเดียว · กดรายการเพื่อดูประวัติทุกขั้นตอน');
    evalBox(view, alive);
    var f = { q: '', module: '', status: '', from: '', to: '', mine_only: false, department_id: '', page: 1 };
    var card = el('div', null, 'card'), form = el('form', null, '', { autocomplete: 'off' }), row = el('div', null, 'row');
    function field(id, label, input) { input.id = 'tr-' + id; return add(el('div'), el('label', label, '', { for: input.id }), input); }
    var q = el('input', null, '', { type: 'search', placeholder: 'เลขที่ ชื่อเรื่อง ชื่อผู้ขอ', maxlength: '100' });
    var mod = el('select'); mod.appendChild(el('option', 'ทุกเมนู')); mod.firstChild.value = '';
    MODS.forEach(function (m) { var o = el('option', modName(m)); o.value = m; mod.appendChild(o); });
    var st = el('select'); st.appendChild(el('option', 'ทุกสถานะ')); st.firstChild.value = '';
    Object.keys(X.STATUS_LABEL).forEach(function (s) { var o = el('option', X.STATUS_LABEL[s]); o.value = s; st.appendChild(o); });
    var from = el('input', null, '', { type: 'date' }), to = el('input', null, '', { type: 'date' });
    var dept = el('input', null, '', { type: 'search', list: 'dl-tr-dept', placeholder: 'พิมพ์ชื่อหน่วยงานแล้วเลือก', maxlength: '200' }), deptErr = el('div', null, 'ferr'), byName = {};
    add(row, field('q', 'คำค้น', q));
    if (officer) add(row, add(field('dept', 'หน่วยงาน', dept), deptErr));
    var fd = field('from', 'สร้างตั้งแต่', from), td = field('to', 'ถึงวันที่', to);
    [fd, td].forEach(function (x) { x.style.flex = '0 1 200px'; });   // ช่องวันที่ไม่ยืดเต็มบรรทัดเมื่อขึ้นบรรทัดใหม่
    add(row, field('mod', 'เมนู', mod), field('st', 'สถานะ', st), fd, td);
    if (officer) A.loadMaster('departments').then(function (r) {
      if (!r.ok) return; var names = r.data.rows.filter(function (x) { return x.is_active !== false; });
      names.forEach(function (x) { byName[x.name] = x.id; }); form.appendChild(A.dataList('dl-tr-dept', names.map(function (x) { return x.name; })));
    });
    var mine = el('input', null, '', { type: 'checkbox' }), mineL = add(el('label', null, 'check'), mine, document.createTextNode(' เฉพาะที่ฉันเป็นผู้ขอ'));
    var go = el('button', 'ค้นหา', '', { type: 'submit' }), reset = el('button', 'ล้างตัวกรอง', 'secondary', { type: 'button' }), xl = el('button', 'ส่งออก Excel', 'secondary', { type: 'button' });
    add(form, row, mineL, add(el('div', null, 'actions'), go, reset, xl)); card.appendChild(form); view.appendChild(card);
    var result = el('div'); view.appendChild(result);
    // ทางลัดจากหน้าหลัก (กดตัวเลขสถานะ/เมนู) ส่งตัวกรองมาทาง sessionStorage 'docfilter'
    try { var pre = JSON.parse(sessionStorage.getItem('docfilter') || 'null'); sessionStorage.removeItem('docfilter'); if (pre) { if (pre.status) st.value = pre.status; if (pre.module) mod.value = pre.module; } } catch (e) { /* ข้าม */ }

    function params(forExport) {
      f.q = q.value.trim(); f.module = mod.value; f.status = st.value; f.from = from.value; f.to = to.value; f.mine_only = mine.checked;
      deptErr.textContent = ''; f.department_id = '';
      var dn = dept.value.trim(); if (officer && dn) { if (byName[dn]) f.department_id = byName[dn]; else { deptErr.textContent = 'เลือกจากรายการ'; return null; } }
      var p = forExport ? { export: true } : { page: f.page, page_size: 20 };
      ['q', 'module', 'status', 'from', 'to', 'department_id'].forEach(function (k) { if (f[k]) p[k] = f[k]; });
      if (f.mine_only) p.mine_only = true;
      return p;
    }
    function load() {
      var p = params(false); if (!p) return Promise.resolve();
      clear(result); X.loading(result);
      return callApi('documents.list', p).then(function (r) {
        if (!alive()) return; clear(result);
        var c = el('div', null, 'card');
        if (!r.ok) { add(c, el('span', X.errText(r), 'fail')); result.appendChild(c); return; }
        var d = r.data;
        add(c, el('div', 'พบ ' + d.total + ' รายการ', 'muted', { id: 'tr-total' }));
        if (d.rows.length) add(c, table(d.rows)); else add(c, el('p', 'ไม่พบเอกสารตามเงื่อนไข', 'muted'));
        var pages = Math.max(1, Math.ceil(d.total / d.page_size)), pager = el('div', null, 'pager');
        var prev = el('button', 'ก่อนหน้า', 'secondary small', { type: 'button' }), next = el('button', 'ถัดไป', 'secondary small', { type: 'button' });
        prev.disabled = d.page <= 1; next.disabled = d.page >= pages;
        prev.addEventListener('click', function () { f.page--; load(); }); next.addEventListener('click', function () { f.page++; load(); });
        add(pager, prev, el('span', 'หน้า ' + d.page + ' / ' + pages), next); if (d.total > d.page_size) c.appendChild(pager);
        result.appendChild(c);
      });
    }
    form.addEventListener('submit', function (ev) { ev.preventDefault(); f.page = 1; guard(go, load); });
    reset.addEventListener('click', function () { q.value = ''; mod.value = ''; st.value = ''; from.value = ''; to.value = ''; dept.value = ''; mine.checked = false; f.page = 1; load(); });
    xl.addEventListener('click', function () {
      var p = params(true); if (!p) return;
      guard(xl, function () {
        return callApi('documents.list', p).then(function (r) {
          if (!r.ok) { X.reportFail(r); return; }
          var rows = [['เลขที่', 'เรื่อง', 'เมนู', 'สถานะ', 'หน่วยงาน', 'ผู้ขอ', 'วันที่สร้าง', 'วันที่ส่ง', 'ขั้นตอนล่าสุด', 'ผู้ดำเนินการล่าสุด', 'วันที่ปิดงาน']];
          r.data.rows.forEach(function (d) {
            rows.push([d.doc_no || '', d.title || '', modName(d.module), X.statusLabel(d.status), d.department_name || '', d.requester_name || '', A.thaiDate(d.created_at), A.thaiDate(d.submitted_at),
                       stepText(d), d.last_step ? d.last_step.acted_by_name || '' : '', A.thaiDate(d.closed_at)]);
          });
          if (r.data.total > r.data.rows.length) toast('ส่งออก ' + r.data.rows.length + ' จาก ' + r.data.total + ' รายการ (สูงสุดต่อครั้ง) กรุณากรองเพิ่ม', true);
          return loadXlsx().then(function (XL) {
            var wb = XL.utils.book_new(), ws = XL.utils.aoa_to_sheet(rows);
            ws['!cols'] = [14, 40, 16, 16, 30, 22, 14, 14, 26, 22, 14].map(function (w) { return { wch: w }; });
            XL.utils.book_append_sheet(wb, ws, 'ติดตามเอกสาร');
            XL.writeFile(wb, 'ติดตามเอกสาร-' + new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10) + '.xlsx');
            toast('สร้างไฟล์ Excel แล้ว ' + (rows.length - 1) + ' รายการ');
          }, function (e) { toast(e.message, true); });
        });
      });
    });
    load();
  }

  X.pages.forEach(function (p) {
    if (p.path !== 'documents') return;
    var orig = p.render;
    p.label = 'ติดตามเอกสาร';
    p.render = function (view, args, alive) { return args && args[0] ? orig(view, args, alive) : pageTrack(view, args, alive); };
  });
});
