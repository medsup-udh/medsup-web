/* คณะกรรมการเวชภัณฑ์มิใช่ยา (26 ธ.ค. 2569) — ส่วนขยายของ Menu 5 ขอซื้อนอกแผน
   - หน้า "พิจารณานอกแผน": รายการทุกหน่วยงาน กรอง พิมพ์ และส่งออก Excel จากข้อมูลชุดเดียวกัน (บทบาท COMMITTEE และ OFFICER)
   - หน้าเอกสาร: กล่องความเห็นคณะกรรมการ · กรรมการกดลงความเห็นได้จนกว่าจะบันทึกผลของผู้บริหาร · ไม่เปลี่ยนสถานะเอกสาร
   - หน่วยงานที่ขอไม่เห็นความเห็น (Backend ส่ง committee = null) */
(window.MEDSUP_PLUGINS = window.MEDSUP_PLUGINS || []).push(function (X) {
  'use strict';
  var el = X.el, add = X.add, clear = X.clear, callApi = X.callApi, guard = X.guard, toast = X.toast, H = X.m56;
  if (!H) return;
  var LABEL = { AGREE: 'เห็นควรอนุมัติ', DISAGREE: 'ไม่เห็นควรอนุมัติ' };
  var OPEN = ['SUBMITTED', 'IN_REVIEW', 'WAIT_EXEC'];
  X.WRITE_ACTIONS.push('m5.committee.opinion');
  Object.assign(X.FIELD_LABEL, { member_name: 'ชื่อ-สกุลกรรมการ', comment: X.FIELD_LABEL.comment || 'เหตุผล' });

  function kindChip(o) { return el('span', LABEL[o], 'chip ' + (o === 'AGREE' ? 'ok' : 'bad')); }

  /* ---------- หน้าเอกสาร ---------- */
  function committeeCard(doc, c, refresh) {
    var card = el('div', null, 'card doc-part cm5');
    add(card, el('h2', 'ความเห็นคณะกรรมการเวชภัณฑ์มิใช่ยา'),
        el('p', 'ลงความเห็นแล้ว ' + c.opinions.length + ' จาก ' + c.members + ' ท่าน · เห็นควรอนุมัติ ' + c.count.agree + ' · ไม่เห็นควรอนุมัติ ' + c.count.disagree, 'p-sum56'));
    var mine = null;
    if (c.opinions.length) {
      var ul = el('ul', null, 'cm5-list');
      c.opinions.forEach(function (o) {
        if (o.mine) mine = o;
        var li = el('li'); add(li, kindChip(o.opinion), el('b', ' ' + o.member_name), el('span', ' · ' + X.fmtDate(o.acted_at), 'muted'));
        if (o.comment) li.appendChild(el('div', o.comment, 'pre'));
        ul.appendChild(li);
      });
      card.appendChild(ul);
    }
    if (c.can_vote) {
      var f = el('div', null, 'sec'); f.appendChild(el('h3', mine ? 'แก้ไขความเห็นของท่าน' : 'ลงความเห็น'));
      var nm = el('input', null, '', { type: 'text', maxlength: '200', autocomplete: 'name' }); nm.value = (mine && mine.member_name) || c.my_name || '';
      var cm = el('textarea', null, '', { rows: '2', maxlength: '2000' }); cm.value = (mine && mine.comment) || '';
      add(f, H.fieldBox('ชื่อ-สกุลกรรมการ', nm, true), H.fieldBox('เหตุผลหรือข้อเสนอแนะ', cm, false, 'ต้องระบุเมื่อไม่เห็นควรอนุมัติ · ห้ามใส่ HN หรือชื่อผู้ป่วย'));
      var acts = el('div', null, 'actions');
      [['AGREE', ''], ['DISAGREE', 'danger']].forEach(function (x) {
        var b = el('button', LABEL[x[0]], x[1], { type: 'button' });
        b.addEventListener('click', function () {
          if (!nm.value.trim()) { toast('กรุณาระบุชื่อ-สกุลกรรมการ', true); nm.focus(); return; }
          if (x[0] === 'DISAGREE' && !cm.value.trim()) { toast('กรุณาระบุเหตุผลที่ไม่เห็นควรอนุมัติ', true); cm.focus(); return; }
          guard(b, function () {
            return callApi('m5.committee.opinion', { document_id: doc.id, member_name: nm.value.trim(), opinion: x[0], comment: cm.value.trim() })
              .then(function (r) { if (!r.ok) { X.reportFail(r); return; } toast('บันทึกความเห็นแล้ว'); return refresh(); });
          });
        });
        acts.appendChild(b);
      });
      add(f, acts, el('div', 'แก้ไขได้จนกว่าพัสดุจะบันทึกผลการพิจารณา', 'muted'));
      card.appendChild(f);
    } else if (c.is_requester && X.hasRole('COMMITTEE')) card.appendChild(el('div', 'เอกสารนี้ท่านเป็นผู้ขอ จึงลงความเห็นไม่ได้', 'muted'));
    else if (OPEN.indexOf(doc.status) < 0) card.appendChild(el('div', doc.status === 'RETURNED' ? 'ส่งกลับให้หน่วยงานแก้ไข เมื่อส่งใหม่จะลงความเห็นได้อีกครั้ง' : 'สิ้นสุดการลงความเห็นแล้ว', 'muted'));
    return card;
  }

  var base = X.detail.M5;
  X.detail.M5 = Object.assign({}, base, {
    body: function (view, doc, md, data, refresh) {
      base.body(view, doc, md, data, refresh);
      if (md.committee && doc.doc_no) view.appendChild(committeeCard(doc, md.committee, refresh));
    }
  });

  /* ---------- แบบพิมพ์: ช่องความเห็นในบันทึก + เอกสาร ๒ (แนบบันทึกข้อความ = เลขไทย) ---------- */
  X.m5c = {
    memoLine: function (md) {
      var c = md.committee; if (!c || !c.opinions.length) return null;
      return 'เห็นควร ' + c.count.agree + ' ท่าน ไม่เห็นควร ' + c.count.disagree + ' ท่าน (เอกสาร 2)';
    },
    sheet: function (doc, md) {
      var c = md.committee; if (!c || !c.opinions.length) return null;
      var d = md.data, p = H.paperEl('เอกสาร ๒ ความเห็นคณะกรรมการเวชภัณฑ์มิใช่ยา'); p.className += ' memo56 sheet56';
      add(p, el('p', 'เอกสาร 2', 'sh-no'), el('p', 'ความเห็นคณะกรรมการเวชภัณฑ์มิใช่ยา', 'p-title'),
          el('p', 'เรื่อง ขออนุมัติจัดซื้อวัสดุการแพทย์นอกแผน ของ ' + H.shortDept(d.department_name) + ' จำนวน ' + d.line_count + ' รายการ รวมเป็นเงิน ' + H.money(d.total_amount) + ' บาท', 'm-para'));
      p.appendChild(paperTable([['ที่', '6%'], ['ชื่อ-สกุล', '26%'], ['ความเห็น', '21%', 'nw'], ['เหตุผล', '27%'], ['ลายมือชื่อ', '20%']],
        c.opinions.map(function (o, i) { return [String(i + 1), o.member_name, LABEL[o.opinion], o.comment || '-', '']; }), 'cm5-sign'));
      p.appendChild(el('p', 'สรุป เห็นควรอนุมัติ ' + c.count.agree + ' ท่าน ไม่เห็นควรอนุมัติ ' + c.count.disagree + ' ท่าน', 'm-para'));
      p.appendChild(add(el('div', null, 'p-foot'), el('div', 'หมายเหตุ', 'f-h'), el('div', '*  หน่วยงานที่ขอ: ' + (d.department_name || '-')), el('div', '**** ประกอบเอกสารเลขที่ในระบบ ' + doc.doc_no)));
      return X.app.digitsIn(p, true);
    }
  };

  function paperTable(cols, rows, cls, foot) {
    var t = el('table', null, 'ptable cm5-pt ' + (cls || '')), hr = el('tr');
    cols.forEach(function (c) { var h = el('th', c[0]); h.style.width = c[1]; hr.appendChild(h); }); add(t, add(el('thead'), hr));
    var tb = el('tbody');
    rows.forEach(function (r) { var tr = el('tr'); r.forEach(function (v, i) { var td = el('td', null, cols[i][2] || ''); String(v).split('\n').forEach(function (s) { td.appendChild(el('div', s)); }); tr.appendChild(td); }); tb.appendChild(tr); });
    if (foot) { var tr = el('tr', null, 'cm5-sum'); foot.forEach(function (x) { var td = el('td', x[0], x[2] || ''); td.colSpan = x[1]; tr.appendChild(td); }); tb.appendChild(tr); }
    add(t, tb); return t;
  }

  /* ---------- หน้ารายการ ---------- */
  var filter = { show: 'open', q: '' };
  var SHOW = { open: 'รอพิจารณา', todo: 'รอความเห็นของท่าน', all: 'ทั้งหมด' };
  function pick(rows) {
    var k = filter.q.trim().toLowerCase();
    return rows.filter(function (r) {
      if (filter.show === 'open' && OPEN.indexOf(r.status) < 0) return false;
      if (filter.show === 'todo' && !(r.can_vote && !r.my_opinion)) return false;
      return !k || [r.doc_no, r.department_name, r.reason_text].concat(r.lines.map(function (l) { return l.item_name; })).join('\n').toLowerCase().indexOf(k) >= 0;
    });
  }
  function sum(rows) { return Math.round(rows.reduce(function (s, r) { return s + r.total_amount; }, 0) * 100) / 100; }
  function itemsText(r) { return r.lines.map(function (l, i) { return (r.lines.length > 1 ? (i + 1) + '. ' : '') + l.item_name + ' ' + H.qtyText(l.qty) + ' ' + (l.unit || ''); }); }
  function reason(r) { return (r.reason_codes || []).join(', ') + (r.reason_text ? (r.reason_codes.length ? ' — ' : '') + r.reason_text : ''); }

  function pageList(view, parts, alive) {
    if (!X.hasRole('COMMITTEE') && filter.show === 'todo') filter.show = 'open';
    X.pageTitle(view, 'พิจารณาขอซื้อนอกแผน', 'รายการที่ทุกหน่วยงานยื่น · เลือกรายการเพื่อดูเหตุผล เอกสารแนบ และลงความเห็น');
    var box = X.loading(view);
    callApi('m5.committee.list', {}).then(function (r) {
      if (!alive()) return; box.remove();
      if (!r.ok) { add(view, el('div', X.errText(r), 'card fail')); return; }
      var data = r.data, bar = el('div', null, 'card'), sel = el('select'), q = el('input', null, '', { type: 'search', placeholder: 'เลขที่ หน่วยงาน หรือรายการ' });
      Object.keys(SHOW).forEach(function (k) { if (k !== 'todo' || X.hasRole('COMMITTEE')) sel.appendChild(el('option', SHOW[k], '', { value: k })); });
      sel.value = filter.show; q.value = filter.q;
      var pr = el('a', 'พิมพ์รายการ / PDF / Word', 'btn secondary', { href: '#/oopcprint' }), xl = el('button', 'ส่งออก Excel', 'secondary', { type: 'button' });
      xl.addEventListener('click', function () { guard(xl, function () { return exportList(pick(data.rows), data); }); });
      add(bar, add(el('div', null, 'row'), H.fieldBox('แสดง', sel), H.fieldBox('ค้นหา', q)), add(el('div', null, 'actions'), pr, xl));
      var out = el('div', null, 'card'); add(view, bar, out);
      function draw() {
        clear(out); var rows = pick(data.rows);
        add(out, el('p', 'พบ ' + rows.length + ' เรื่อง · รวม ' + H.money(sum(rows)) + ' บาท', 'p-sum56'));
        if (!rows.length) { out.appendChild(el('div', 'ไม่มีรายการ', 'muted')); return; }
        var heads = ['เลขที่', 'หน่วยงาน', 'รายการ', 'เหตุผลความจำเป็น', 'จำนวนเงิน (บาท)', 'สถานะ', 'ความเห็นกรรมการ'].concat(X.hasRole('COMMITTEE') ? ['ความเห็นของท่าน'] : []);
        var t = el('table', null, 'stack cm5-tb'), hr = el('tr'), tb = el('tbody'); heads.forEach(function (h) { hr.appendChild(el('th', h)); });
        rows.forEach(function (d) {
          var tr = el('tr', null, 'click', { tabindex: '0', role: 'link' }), go = function () { location.hash = '#/documents/' + encodeURIComponent(d.id); };
          tr.addEventListener('click', go); tr.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') go(); });
          var it = el('td'), w = el('div'); itemsText(d).slice(0, 3).forEach(function (s) { w.appendChild(el('div', s)); }); if (d.lines.length > 3) w.appendChild(el('div', 'และอีก ' + (d.lines.length - 3) + ' รายการ', 'muted')); it.appendChild(w);
          add(tr, el('td', d.doc_no), el('td', H.shortDept(d.department_name) || '-'), it, el('td', reason(d) || '-', 'cm5-why'), el('td', H.money(d.total_amount), 'num'), add(el('td'), X.badge(d.status)),
              el('td', d.opinions.length ? 'เห็นควร ' + d.agree + ' · ไม่เห็นควร ' + d.disagree : '-'));
          if (X.hasRole('COMMITTEE')) add(tr, add(el('td'), d.my_opinion ? kindChip(d.my_opinion) : el('span', d.can_vote ? 'รอความเห็น' : '-', d.can_vote ? 'chip' : '')));
          [].forEach.call(tr.children, function (td, i) { td.setAttribute('data-label', heads[i]); });
          tb.appendChild(tr);
        });
        out.appendChild(add(el('div', null, 'scroll'), add(t, add(el('thead'), hr), tb)));
      }
      sel.addEventListener('change', function () { filter.show = sel.value; draw(); });
      q.addEventListener('input', function () { filter.q = q.value; draw(); });
      draw();
    });
  }

  function exportList(rows, data) {
    var a = [['เลขที่', 'วันที่ยื่น', 'หน่วยงาน', 'รายการ', 'จำนวนรายการ', 'จำนวนเงิน (บาท)', 'ค่าใช้ต่อเดือน (บาท)', 'เหตุผลความจำเป็น', 'ความเห็นพัสดุ', 'สถานะ', 'เห็นควรอนุมัติ (ท่าน)', 'ไม่เห็นควรอนุมัติ (ท่าน)', 'กรรมการทั้งหมด (ท่าน)', 'ไฟล์แนบ']];
    var b = [['เลขที่', 'หน่วยงาน', 'กรรมการ', 'บัญชี', 'ความเห็น', 'เหตุผลหรือข้อเสนอแนะ', 'วันที่ลงความเห็น']];
    var c = [['เลขที่', 'หน่วยงาน', 'รายการ', 'จำนวน', 'หน่วยนับ', 'ราคา/หน่วย', 'จำนวนเงิน (บาท)', 'ใช้/เดือน']];
    rows.forEach(function (r) {
      a.push([r.doc_no, H.thaiDay(r.submitted_at), r.department_name, itemsText(r).join('\n'), r.lines.length, r.total_amount, r.monthly_cost, reason(r), r.officer_opinion, X.statusLabel(r.status), r.agree, r.disagree, data.members, r.files]);
      r.opinions.forEach(function (o) { b.push([r.doc_no, r.department_name, o.member_name, o.account_name, LABEL[o.opinion], o.comment || '', X.fmtDate(o.acted_at)]); });
      r.lines.forEach(function (l) { c.push([r.doc_no, r.department_name, l.item_name, l.qty, l.unit, l.unit_price, l.amount, l.use_per_month]); });
    });
    a.push(['รวม', '', '', '', rows.reduce(function (s, r) { return s + r.lines.length; }, 0), sum(rows)]);
    c.push(['รวม', '', '', '', '', '', sum(rows)]);
    return H.exportXlsx('พิจารณาขอซื้อนอกแผน-' + X.app.todayYmd() + '.xlsx', [{ name: 'เรื่องที่ยื่น', rows: a }, { name: 'รายการวัสดุ', rows: c }, { name: 'ความเห็นกรรมการ', rows: b }]);
  }

  /* พิมพ์รายการตามตัวกรองปัจจุบัน ใช้ประกอบการประชุม (เอกสารภายใน = เลขอารบิก) */
  function pagePrintList(view, parts, alive) {
    var box = X.loading(view);
    callApi('m5.committee.list', {}).then(function (r) {
      if (!alive()) return; box.remove();
      if (!r.ok) { add(view, el('div', X.errText(r), 'card fail')); return; }
      var rows = pick(r.data.rows), pr = el('button', 'พิมพ์ / บันทึกเป็น PDF', '', { type: 'button' }); pr.addEventListener('click', function () { window.print(); });
      add(view, add(el('div', null, 'card no-print actions'), el('a', '← กลับ', '', { href: '#/oopc' }), pr, X.wordBtn(view, 'รายการขอซื้อนอกแผน ' + X.app.todayYmd() + '.docx', true)));
      var p = H.paperEl('รายการขอซื้อนอกแผนเพื่อพิจารณา'); p.className += ' cm5-paper';
      add(p, el('p', 'รายการขอซื้อวัสดุการแพทย์นอกแผน', 'p-title'), el('p', 'เสนอคณะกรรมการเวชภัณฑ์มิใช่ยา (' + (filter.show === 'todo' ? SHOW.open : SHOW[filter.show]) + ')', 'p-center'));
      p.appendChild(paperTable([['ที่', '4%'], ['เลขที่ / หน่วยงาน', '21%'], ['รายการ', '24%'], ['จำนวนเงิน (บาท)', '13%', 'num'], ['เหตุผลความจำเป็น', '24%'], ['ความเห็นกรรมการ', '14%', 'nw']],
        rows.map(function (d, i) { return [i + 1, d.doc_no + '\n' + (H.shortDept(d.department_name) || '-'), itemsText(d).join('\n'), H.money(d.total_amount), reason(d) || '-', 'เห็นควร ' + d.agree + '\nไม่เห็นควร ' + d.disagree]; }),
        '', [['รวม ' + rows.length + ' เรื่อง', 3], [H.money(sum(rows)), 1, 'num'], ['', 2]]));
      p.appendChild(add(el('div', null, 'p-foot'), el('div', 'พิมพ์จากระบบ MedSup ' + X.fmtDate(new Date().toISOString()))));
      view.appendChild(X.app.digitsIn(p, false));
    });
  }

  /* กรรมการ: ทางเข้าบนหน้าหลัก (มือถือแถบเมนูยาว ต้องเลื่อนหา) */
  var home = X.pages.filter(function (p) { return p.path === ''; })[0];
  if (home) {
    var homeRender = home.render;
    home.render = function (view, parts, alive) {
      homeRender(view, parts, alive);
      if (!X.hasRole('COMMITTEE')) return;
      var c = add(el('div', null, 'card'), el('h2', 'คณะกรรมการเวชภัณฑ์มิใช่ยา'), add(el('div', null, 'actions'), el('a', 'พิจารณาขอซื้อนอกแผน', 'btn', { href: '#/oopc' })));
      view.insertBefore(c, view.children[1] || null);
    };
  }

  var at = X.pages.map(function (p) { return p.path; }).indexOf('oop');
  X.pages.splice(at < 0 ? X.pages.length : at + 1, 0, { path: 'oopc', label: 'พิจารณานอกแผน', roles: ['COMMITTEE', 'OFFICER'], render: pageList },
    { path: 'oopcprint', label: 'พิมพ์', nav: false, roles: ['COMMITTEE', 'OFFICER'], render: pagePrintList });

  var st = document.createElement('style');
  st.textContent = '.cm5-list{list-style:none;padding:0;margin:8px 0}.cm5-list li{padding:8px 0;border-top:1px solid var(--line,#ddd)}.cm5-pt{table-layout:fixed}.paper56 table.cm5-pt td,.paper56 table.cm5-pt td:nth-child(2){overflow-wrap:break-word;white-space:normal}.paper56 table.cm5-pt td.nw{white-space:nowrap}.cm5-pt tr{page-break-inside:avoid}.paper56 table.cm5-pt td.num{text-align:right;white-space:nowrap}' +
    '.cm5-sign td{height:1.4cm;vertical-align:middle!important}.cm5-sum{font-weight:700}.paper56.cm5-paper.th16 table.ptable{font-size:14pt;line-height:1.25}.cm5-pt thead{display:table-header-group}' +
    '@page cm5{size:A4 landscape;margin:1.5cm}.paper56.cm5-paper{width:297mm;max-width:100%;padding:15mm;page:cm5}@media print{.paper56.cm5-paper{width:auto;padding:0}}@media (max-width:640px){.paper56.cm5-paper{padding:12px}}td>.chip{align-self:start}@media (min-width:641px){.cm5-why{min-width:13em}.cm5-tb .chip,.cm5-tb td:first-child{white-space:nowrap}}';
  document.head.appendChild(st);
});
