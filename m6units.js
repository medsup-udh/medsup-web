/* รายการในแผนแยกตามหน่วยงาน (28 ธ.ค. 2569) — หน้าของพัสดุ เปิดจากเมนู "แผนจัดซื้อ"
   พัสดุเพิ่ม/ลบรายการ เพิ่มหน่วยงาน และผูกบัญชีหน่วยงาน · ไม่กระทบจำนวนและยอดเงินในแผน */
(window.MEDSUP_PLUGINS = window.MEDSUP_PLUGINS || []).push(function (X) {
  'use strict';
  var el = X.el, add = X.add, clear = X.clear, callApi = X.callApi, guard = X.guard, toast = X.toast, H = X.m56;
  if (!H) return;
  X.WRITE_ACTIONS.push('purchase.units.save', 'purchase.units.bulk');
  Object.assign(X.FIELD_LABEL, { unit_name: 'ชื่อหน่วยงาน', department_ids: 'บัญชีหน่วยงาน', unit_items: 'รายการของหน่วยงาน' });
  Object.assign(X.FIELD_MSG, { unit_full: 'เกิน 1,000 รายการต่อหน่วยงาน', unknown_ref: 'มีชื่อหน่วยงานหรือรายการที่ไม่พบในระบบ' });
  function input(ph, label) { return el('input', null, '', { type: 'search', placeholder: ph, 'aria-label': label, maxlength: '200' }); }
  var SHEET = 'แผนทุกรายการ', KEY = 'อ้างอิงแผน (ห้ามแก้)';
  function norm(s) { return String(s).replace(/\s+/g, '').toLowerCase(); }
  function tick(text) { var l = el('label', null, 'check'), b = el('input', null, '', { type: 'checkbox' }); add(l, b, document.createTextNode(' ' + text)); l.box = b; return l; }
  function has(t, q) { return String(t || '').toLowerCase().indexOf(q) >= 0; }

  function pageUnits(view, parts, alive) {
    X.pageTitle(view, 'รายการตามหน่วยงาน', 'หน่วยงานเห็นและขอซื้อได้เฉพาะรายการที่ระบุไว้ที่นี่ · ไม่กระทบจำนวนและยอดเงินในแผน');
    if (!X.hasRole('OFFICER') && !X.hasRole('ADMIN')) { view.appendChild(el('div', 'หน้านี้สำหรับพัสดุ', 'card fail')); return; }
    var box = X.loading(view);
    Promise.all([callApi('purchase.units.list', {}), H.loadPlan(true)]).then(function (res) {
      if (!alive()) return; box.remove();
      if (!res[0].ok) { view.appendChild(el('div', X.errText(res[0]), 'card fail')); return; }
      render(view, res[0].data, res[1], function () { clear(view); return pageUnits(view, parts, alive); });
    }).catch(function (e) { box.textContent = e.message; });
  }

  function render(view, data, plan, reload) {
    var rows = plan.rows, byId = {}, deptName = {}, units = data.units, cur = null;
    rows.forEach(function (p) { byId[p.id] = p; }); data.departments.forEach(function (d) { deptName[d.id] = d.name; });
    function value(p) { return p.value; }
    function itemsOf(u) { return u.items.filter(function (x) { return byId[x[0]]; }); }
    function source(x) { return (data.sources[x[1]] || '') + (x[2] ? ' (ชื่อคล้ายกัน)' : ''); }

    var c1 = el('div', null, 'card'), pick = el('select'), sum = el('p', null, 'muted');
    var nw = input('พิมพ์หรือเลือกจากรายชื่อ', 'ชื่อหน่วยงานใหม่'); nw.type = 'text'; nw.setAttribute('list', 'dl6u-new');
    var dl = el('datalist', null, '', { id: 'dl6u-new' }); data.departments.forEach(function (d) { var o = document.createElement('option'); o.value = d.name; dl.appendChild(o); });
    var nb = el('button', 'เพิ่มหน่วยงาน', 'secondary', { type: 'button' }), xb = H.exportBtn('Excel: รายการตามหน่วยงาน', exportAll);
    var det = el('details', null, 'route56'); add(det, el('summary', 'เพิ่มหน่วยงานที่ไม่มีในรายชื่อ'), dl, H.fieldBox('ชื่อหน่วยงาน', nw), add(el('div', null, 'actions'), nb));
    add(c1, H.fieldBox('หน่วยงาน', pick), sum, det);
    var c2 = el('div', null, 'card'); add(view, c1, c2, excelCard());

    function noItem() {   // บัญชีหน่วยงานที่ยังไม่มีรายการ = เปิดเมนูขอซื้อในแผนแล้วว่าง
      var got = {}; units.forEach(function (u) { if (itemsOf(u).length) u.department_ids.forEach(function (d) { got[d] = true; }); });
      return data.departments.filter(function (d) { return !got[d.id]; });
    }
    function unitByName(n) { return units.filter(function (u) { return norm(u.name) === norm(n); })[0]; }
    function drawPick() {
      var v = cur ? cur.id || 'D' + cur.department_ids[0] : ''; clear(pick);
      var o0 = el('option', 'เลือกหน่วยงาน'); o0.value = ''; pick.appendChild(o0);
      units.forEach(function (u) { var o = el('option', u.name + ' (' + itemsOf(u).length + ')' + (u.department_ids.length ? '' : ' · ยังไม่ผูกบัญชี')); o.value = u.id; pick.appendChild(o); });
      var free = noItem(), og = el('optgroup', null, '', { label: 'บัญชีที่ยังไม่มีรายการ (' + free.length + ')' });
      free.forEach(function (d) { if (unitByName(d.name)) return; var o = el('option', d.name); o.value = 'D' + d.id; og.appendChild(o); }); pick.appendChild(og);
      pick.value = v;
      var seen = {}; units.forEach(function (u) { itemsOf(u).forEach(function (x) { seen[x[0]] = true; }); });
      var no = units.filter(function (u) { return !u.department_ids.length; }).length, n = Object.keys(seen).length;
      sum.textContent = units.length + ' หน่วยงาน · ระบุหน่วยงานแล้ว ' + n.toLocaleString('en-US') + ' จาก ' + rows.length.toLocaleString('en-US') + ' รายการในแผน' + ' · บัญชีที่ยังไม่มีรายการ ' + free.length + ' จาก ' + data.departments.length + (no ? ' · ยังไม่ผูกบัญชี ' + no + ' หน่วยงาน' : '');
    }
    function save(btn, payload, msg) {
      return guard(btn, function () {
        var p = Object.assign(cur && !cur.id && !payload.unit_name ? { fiscal_year: data.fiscal_year, unit_name: cur.name, department_ids: cur.department_ids } : cur && !payload.unit_name ? { unit_id: cur.id, version: cur.version } : { fiscal_year: data.fiscal_year }, payload);
        return callApi('purchase.units.save', p).then(function (r) {
          if (!r.ok) { X.reportFail(r); return; }
          var i = units.map(function (u) { return u.id; }).indexOf(r.data.id);
          if (i < 0) { units.push(r.data); units.sort(function (a, b) { return a.name.localeCompare(b.name, 'th'); }); } else units[i] = r.data;
          cur = r.data; if (payload.unit_name) nw.value = ''; toast(msg); drawPick(); drawUnit();
        });
      });
    }
    nb.addEventListener('click', function () {
      var n = nw.value.replace(/\s+/g, ' ').trim(); if (!n) { toast('กรุณาระบุชื่อหน่วยงาน', true); nw.focus(); return; }
      var d = data.departments.filter(function (x) { return x.name.replace(/\s+/g, ' ').trim() === n; })[0];
      save(nb, { unit_name: n, department_ids: d ? [d.id] : [] }, 'เพิ่มหน่วยงานแล้ว');
    });
    pick.addEventListener('change', function () { 
      var d = pick.value.charAt(0) === 'D' && data.departments.filter(function (x) { return 'D' + x.id === pick.value; })[0];
      cur = d ? { id: null, name: d.name, department_ids: [d.id], items: [] } : units.filter(function (u) { return u.id === pick.value; })[0] || null; drawUnit();
    });

    function finder(label, ph, search, pickOne) {
      var q = input(ph, label), hits = el('div', null, 'hits56');
      function draw() {
        clear(hits); var k = q.value.trim().toLowerCase(); if (k.length < 2) return;
        var f = search(k); if (!f.length) { hits.appendChild(el('div', 'ไม่พบ', 'muted')); return; }
        f.slice(0, 15).forEach(function (x) { var b = el('button', x.text, 'secondary small hit', { type: 'button' }); b.addEventListener('click', function () { pickOne(x, b); }); hits.appendChild(b); });
        if (f.length > 15) hits.appendChild(el('div', 'แสดง 15 จาก ' + f.length + ' รายการ', 'muted'));
      }
      q.addEventListener('input', draw); return add(el('div'), H.fieldBox(label, q), hits);
    }
    /* เลือกหลายรายการแล้วเพิ่มครั้งเดียว · ค่าเริ่มต้นแสดงรายการที่ยังไม่มีหน่วยงานใด */
    function multiAdd(inUnit) {
      var used = {}, sel = {}, MAX = 100; units.forEach(function (u) { u.items.forEach(function (x) { used[x[0]] = true; }); });
      var q = input('พิมพ์รหัสหรือชื่อรายการ', 'เพิ่มรายการจากแผนปี ' + data.fiscal_year), only = tick('เฉพาะรายการที่ยังไม่ระบุหน่วยงาน'), all = tick('เลือกทั้งหมดที่แสดง');
      only.box.checked = true;
      var list = el('div', null, 'u6list'), info = el('div', null, 'muted'), go = el('button', '', '', { type: 'button' });
      function count() { var n = Object.keys(sel).length; go.textContent = 'เพิ่มที่เลือก (' + n + ')'; go.disabled = !n; }
      function draw() {
        clear(list); all.box.checked = false; var k = q.value.trim().toLowerCase();
        var f = rows.filter(function (p) { return !inUnit[p.id] && (!only.box.checked || !used[p.id]) && (!k || has(p.code, k) || has(p.name, k) || has(p.old_name, k) || has(p.note, k)); });
        f.slice(0, MAX).forEach(function (p) {
          var t = tick((p.code || '(ไม่มีรหัส)') + ' ' + p.name + ' · ' + p.unit + (!p.code && p.note ? ' · ' + p.note : '')); t.box.checked = !!sel[p.id];
          t.box.addEventListener('change', function () { if (t.box.checked) sel[p.id] = true; else delete sel[p.id]; count(); }); list.appendChild(t);
        });
        info.textContent = f.length ? 'แสดง ' + Math.min(MAX, f.length) + ' จาก ' + f.length.toLocaleString('en-US') + ' รายการ' : 'ไม่พบรายการ' + (only.box.checked ? ' · ลองยกเลิก "เฉพาะรายการที่ยังไม่ระบุหน่วยงาน"' : '');
        count();
      }
      all.box.addEventListener('change', function () { [].forEach.call(list.querySelectorAll('input'), function (b) { if (b.checked !== all.box.checked) { b.checked = all.box.checked; b.dispatchEvent(new Event('change')); } }); });
      q.addEventListener('input', draw); only.box.addEventListener('change', draw);
      go.addEventListener('click', function () { var ids = Object.keys(sel); save(go, { add: ids }, 'เพิ่ม ' + ids.length + ' รายการแล้ว'); });
      draw(); return add(el('div'), H.fieldBox('เพิ่มรายการจากแผนปี ' + data.fiscal_year, q), only, all, list, info, add(el('div', null, 'actions'), go));
    }

    /* Excel: ส่งออก กรอกคอลัมน์ "หน่วยงาน" แล้วนำเข้ากลับ · เพิ่มอย่างเดียว ไม่ลบของเดิม */
    function excelCard() {
      var c = el('div', null, 'card'), f = el('input', null, '', { type: 'file', accept: '.xlsx', 'aria-label': 'ไฟล์ Excel รายการตามหน่วยงาน' }), out = el('div'), go = el('button', 'นำเข้าหน่วยงาน', '', { type: 'button' }), ready = null;
      go.disabled = true;
      add(c, el('h2', 'ระบุหน่วยงานหลายรายการด้วย Excel'), add(el('ol'), el('li', 'ดาวน์โหลดไฟล์'), el('li', 'กรอกชื่อหน่วยงานในคอลัมน์ "หน่วยงาน" ของแผ่น "' + SHEET + '" หลายหน่วยงานให้คั่นด้วย ; (คัดลอกชื่อได้จากแผ่น "รายชื่อหน่วยงาน")'), el('li', 'เลือกไฟล์ ตรวจผล แล้วกดนำเข้า ระบบเพิ่มอย่างเดียว ไม่ลบของเดิม')),
          add(el('div', null, 'actions'), xb), f, out, add(el('div', null, 'actions'), go));
      f.addEventListener('click', function () { f.value = ''; });   // แก้ไฟล์เดิมแล้วเลือกซ้ำได้
      f.addEventListener('change', function () {
        clear(out); ready = null; go.disabled = true; if (!f.files[0]) return;
        H.loadXlsx().then(function (XLSX) { return f.files[0].arrayBuffer().then(function (b) { return read(XLSX, b); }); }).then(function (r) {
          out.appendChild(el('p', 'จะเพิ่ม ' + r.links.toLocaleString('en-US') + ' รายการ ใน ' + r.rows.length + ' หน่วยงาน', r.bad.length ? '' : 'pass'));
          if (r.bad.length) add(out, el('p', 'ไม่พบในระบบ ' + r.bad.length + ' จุด กรุณาแก้ไขในไฟล์แล้วเลือกใหม่', 'fail'), el('pre', r.bad.slice(0, 30).join('\n')));
          else if (r.links) { ready = r; go.disabled = false; }
        }).catch(function (e) { out.appendChild(el('p', 'อ่านไฟล์ไม่สำเร็จ: ' + e.message, 'fail')); });
      });
      function read(XLSX, buf) {
        var ws = XLSX.read(buf, { type: 'array' }).Sheets[SHEET]; if (!ws) throw new Error('ไม่พบแผ่น "' + SHEET + '"');
        var a = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }), h = a[0] || [], ik = h.indexOf(KEY), iu = h.indexOf('หน่วยงาน'); if (ik < 0 || iu < 0) throw new Error('ไม่พบคอลัมน์ "' + KEY + '" หรือ "หน่วยงาน"');
        var byKey = {}, names = {}, by = {}, bad = [], links = 0; rows.forEach(function (p) { byKey[p.key] = p; });
        data.departments.forEach(function (d) { names[norm(d.name)] = d.name; }); units.forEach(function (u) { names[norm(u.name)] = u.name; });
        a.slice(1).forEach(function (r, i) {
          var list = String(r[iu] || '').split(/[;\n]/).map(function (x) { return x.trim(); }).filter(Boolean); if (!list.length) return;
          var p = byKey[String(r[ik]).trim()]; if (!p) { bad.push('แถว ' + (i + 2) + ': รายการ ' + (r[ik] || '(ว่าง)')); return; }
          list.forEach(function (n) {
            var nm = names[norm(n)]; if (!nm) { bad.push('แถว ' + (i + 2) + ': หน่วยงาน ' + n); return; }
            var u = unitByName(nm), k = norm(nm); if (u && u.items.some(function (x) { return x[0] === p.id; })) return;
            var o = by[k] || (by[k] = { name: nm, add: [] }); if (o.add.indexOf(p.id) < 0) { o.add.push(p.id); links++; }
          });
        });
        return { rows: Object.keys(by).map(function (k) { return by[k]; }), links: links, bad: bad };
      }
      go.addEventListener('click', function () {
        if (!ready) return;
        guard(go, function () {
          var i = 0, n = 0, size = 15;
          function step() {
            if (i >= ready.rows.length) { toast('เพิ่มแล้ว ' + n.toLocaleString('en-US') + ' รายการ'); return reload(); }
            return callApi('purchase.units.bulk', { fiscal_year: data.fiscal_year, rows: ready.rows.slice(i, i + size) }, { timeout: 120000 }).then(function (r) {
              if (!r.ok) { X.reportFail(r); return n ? reload() : null; }
              n += r.data.links_added; i += size; go.textContent = 'นำเข้า ' + Math.min(i, ready.rows.length) + ' / ' + ready.rows.length; return step();
            });
          }
          return step();
        });
      });
      return c;
    }

    function drawUnit() {
      clear(c2); c2.classList.toggle('hidden', !cur); if (!cur) return;
      var its = itemsOf(cur), inUnit = {}; its.forEach(function (x) { inUnit[x[0]] = true; });
      add(c2, el('h2', cur.name), el('h3', 'บัญชีที่เห็นเป็นรายการของหน่วยงานตนเอง'));
      if (!cur.department_ids.length) c2.appendChild(el('p', 'ยังไม่ผูกบัญชี จึงยังไม่มีหน่วยงานใดเห็นรายการเหล่านี้', 'warn56'));
      cur.department_ids.forEach(function (id) {
        var row = el('div', null, 'u6row'), b = el('button', 'นำออก', 'danger small', { type: 'button', 'aria-label': 'นำออก ' + (deptName[id] || id) });
        b.addEventListener('click', function () { save(b, { department_ids: cur.department_ids.filter(function (d) { return d !== id; }) }, 'นำบัญชีออกแล้ว'); });
        c2.appendChild(add(row, el('span', deptName[id] || '(หน่วยงานถูกปิดใช้งาน)'), b));
      });
      add(c2, finder('ผูกบัญชีหน่วยงานเพิ่ม', 'พิมพ์ชื่อหน่วยงาน', function (k) {
        return data.departments.filter(function (d) { return cur.department_ids.indexOf(d.id) < 0 && has(d.name, k); }).map(function (d) { return { id: d.id, text: d.name }; });
      }, function (x, b) { save(b, { department_ids: cur.department_ids.filter(function (d) { return deptName[d]; }).concat([x.id]) }, 'ผูกบัญชีแล้ว'); }));
      add(c2, el('h3', 'รายการในแผน ' + its.length + ' รายการ'), multiAdd(inUnit));
      if (!its.length) return;
      var heads = ['รหัส', 'รายการ', 'จำนวนในแผน', 'มูลค่าทั้งรายการ (บาท)', 'ที่มา', ''], t = el('table', null, 'stack'), hr = el('tr'), tb = el('tbody');
      heads.forEach(function (h) { hr.appendChild(el('th', h)); });
      its.map(function (x) { return { x: x, p: byId[x[0]] }; }).sort(function (a, b) { return String(a.p.name).localeCompare(String(b.p.name), 'th', { numeric: true }); }).forEach(function (o) {
        var tr = el('tr'), b = el('button', 'ลบ', 'danger small', { type: 'button', 'aria-label': 'ลบ ' + o.p.name });
        b.addEventListener('click', function () { if (window.confirm('ลบ "' + o.p.name + '" ออกจากรายการของ ' + cur.name + '?\nรายการยังอยู่ในแผนตามเดิม')) save(b, { remove: [o.p.id] }, 'ลบแล้ว'); });
        add(tr, el('td', o.p.code || '(ไม่มีรหัส)'), el('td', o.p.name + ' · ' + o.p.unit), el('td', H.qtyText(o.p.plan_qty), 'num'), el('td', H.money(value(o.p)), 'num'), el('td', source(o.x)), add(el('td'), b));
        [].forEach.call(tr.children, function (td, i) { if (heads[i]) td.setAttribute('data-label', heads[i]); });
        tb.appendChild(tr);
      });
      add(t, add(el('thead'), hr), tb); c2.appendChild(add(el('div', null, 'scroll'), t));
    }

    function exportAll() {
      var a = [['หน่วยงาน', 'จำนวนรายการ', 'มูลค่าทั้งรายการในแผน (บาท)', 'บัญชีหน่วยงานที่ผูก']], b = [['หน่วยงาน', 'รหัส', 'รายการ', 'หน่วยนับ', 'จำนวนในแผน', 'ราคา/หน่วย', 'มูลค่าทั้งรายการ (บาท)', 'ที่มา']], of = {};
      units.forEach(function (u) {
        var its = itemsOf(u), v = 0;
        its.forEach(function (x) { var p = byId[x[0]]; v += value(p); (of[p.id] || (of[p.id] = [])).push(u.name); b.push([u.name, p.code || '(ไม่มีรหัส)', p.name, p.unit, p.plan_qty, p.price, value(p), source(x)]); });
        a.push([u.name, its.length, Math.round(v * 100) / 100, u.department_ids.map(function (d) { return deptName[d] || ''; }).join(', ')]);
      });
      a.push(['หมายเหตุ: รายการที่มีหลายหน่วยงานถูกนับทุกหน่วยงาน ห้ามรวมยอดเทียบกับแผน']);
      var c = [[KEY, 'รหัส', 'รายการ', 'หน่วยนับ', 'จำนวนในแผน', 'มูลค่า (บาท)', 'หน่วยงาน', 'หมายเหตุในแผน']], d = [['ชื่อหน่วยงาน', 'รายการที่ระบุแล้ว']];
      rows.forEach(function (p) { c.push([p.key, p.code || '(ไม่มีรหัส)', p.name, p.unit, p.plan_qty, value(p), (of[p.id] || []).join('; '), p.note || '']); });
      units.forEach(function (u) { d.push([u.name, itemsOf(u).length]); }); var free = noItem(); data.departments.forEach(function (x) { if (!unitByName(x.name)) d.push([x.name, free.indexOf(x) < 0 ? 'มีในชื่ออื่น' : 0]); });
      return H.exportXlsx('รายการตามหน่วยงาน-' + data.fiscal_year + '.xlsx', [{ name: 'สรุปตามหน่วยงาน', rows: a }, { name: 'รายการแยกตามหน่วยงาน', rows: b }, { name: SHEET, rows: c }, { name: 'รายชื่อหน่วยงาน', rows: d }]);
    }
    drawPick(); drawUnit();
  }

  X.pages.push({ path: 'planunits', label: 'รายการตามหน่วยงาน', nav: false, render: pageUnits });
  var st = document.createElement('style'); st.textContent = '.f>input[type=search]{width:100%;box-sizing:border-box}.u6list{max-height:320px;overflow:auto;border:1px solid var(--line,#ddd);border-radius:8px;padding:6px 10px;margin:6px 0}.u6list .check{display:block;padding:5px 0}.u6row{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line,#ddd)}.u6row button{flex:none}'; document.head.appendChild(st);
});
