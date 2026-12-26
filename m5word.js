/* ดาวน์โหลด Word (.docx) ของ Menu 5 — แปลงจากหน้าพิมพ์ที่เห็นอยู่ ข้อความ ตัวเลข และการแก้ไขก่อนพิมพ์จึงตรงกับ PDF เสมอ
   - สร้างในเบราว์เซอร์ (ไลบรารี docx เก็บใน web/vendor โหลดเมื่อกดครั้งแรก) ไม่ส่งข้อมูลออกนอกระบบ ไม่ใช้โควตา Google
   - รองรับเฉพาะโครงหน้ากระดาษของ m56.js / m5c.js (paper56) */
(window.MEDSUP_PLUGINS = window.MEDSUP_PLUGINS || []).push(function (X) {
  'use strict';
  var FONT = 'TH Sarabun New', CM = 567;   // 1 ซม. = 567 twips
  var ready = null;
  function load() {
    if (window.docx) return Promise.resolve(window.docx);
    if (!ready) ready = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = 'vendor/docx.iife.js';
      s.onload = function () { res(window.docx); }; s.onerror = function () { ready = null; rej(new Error('โหลดตัวสร้าง Word ไม่สำเร็จ ตรวจสอบอินเทอร์เน็ต')); };
      document.head.appendChild(s);
    });
    return ready;
  }
  function has(n, c) { return n.classList && n.classList.contains(c); }
  function skip(n) { return n.nodeType === 1 && (has(n, 'no-print') || n.tagName === 'BUTTON'); }

  /* หน้าพิมพ์ย่อตัวอักษรบรรทัดยาวให้พอดี (fitLines) — ใช้ขนาดเดียวกันใน Word */
  function fitPt(n, base) { var v = /pt$/.test(n.style.fontSize) ? parseFloat(n.style.fontSize) : 0; return v ? Math.min(base, v) : base; }

  function build(D, papers, landscape) {
    var W = Math.round((landscape ? 29.7 - 3 : 21 - 4) * CM), AL = D.AlignmentType;
    function run(t, o) {
      o = o || {}; var s = Math.round((o.pt || 16) * 2);
      var r = { text: t, font: FONT, size: s, sizeComplexScript: s, bold: !!o.b, boldComplexScript: !!o.b };
      if (o.u) r.underline = { type: D.UnderlineType.DOTTED };
      return new D.TextRun(r);
    }
    /** ข้อความในโหนดเป็นช่วงตัวหนา/ปกติ */
    function runs(n, o) {
      var out = [];
      (function walk(x, b) {
        [].forEach.call(x.childNodes, function (c) {
          if (c.nodeType === 3) { if (c.data) out.push(run(c.data, Object.assign({}, o, { b: b || (o && o.b) }))); }
          else if (c.nodeType === 1 && !skip(c)) walk(c, b || c.tagName === 'B');
        });
      })(n, false);
      return out;
    }
    /* ระยะบรรทัดคงที่ 1.35 เท่าตามหน้าพิมพ์ (ระยะปกติของฟอนต์นี้ใน Word ห่างกว่า ทำให้จำนวนหน้าเกิน) */
    function P(children, o, pt) {
      o = Object.assign({}, o || {}); var sp = o.spacing || {};
      o.spacing = { before: sp.before || 0, after: sp.after || 0, line: Math.round((pt || 16) * 1.35 * 20), lineRule: D.LineRuleType.EXACT };
      return new D.Paragraph(Object.assign({ children: children }, o));
    }
    function none() { var x = { style: D.BorderStyle.NONE, size: 0, color: 'auto' }; return { top: x, bottom: x, left: x, right: x, insideHorizontal: x, insideVertical: x }; }

    function memoLine(n) {
      var halves = has(n, 'm-2col') ? [].slice.call(n.children) : [n], kids = [], stops = [];
      halves.forEach(function (h, i) {
        [].forEach.call(h.children, function (c) { kids.push(c.tagName === 'B' ? run(c.textContent, { b: true, pt: 20 }) : run(c.textContent || ' ', { u: true, pt: fitPt(n, 16) })); });
        kids.push(run('\t', { u: true })); stops.push({ type: D.TabStopType.LEFT, position: Math.round(W * (i + 1) / halves.length) - (i + 1 === halves.length ? 10 : 0) });
      });
      return P(kids, { tabStops: stops }, 20);
    }
    /* ช่องลงนาม: หัวข้อ/ความเห็นชิดซ้าย · ชื่อและตำแหน่งกึ่งกลาง */
    function sigCell(b, pt) {
      var out = [];
      [].forEach.call(b.children, function (c) {
        if (skip(c)) return;
        if (has(c, 'msig-space')) { out.push(P([run('', { pt: pt })], { spacing: { before: 200, after: 0 } }, pt)); return; }
        out.push(P(runs(c, { pt: fitPt(c, pt), b: has(c, 'm-etitle') }), { keepNext: true, alignment: has(c, 'm-note') || has(c, 'm-etitle') ? AL.LEFT : AL.CENTER }, pt));
      });
      return out.length ? out : [P([])];
    }
    function grid(n) {
      var pt = has(n, 'm-endorse') ? 13.5 : 16, kids = [].slice.call(n.children), author = has(n, 'm-author');
      var w = author ? [Math.round(W * .3), W - Math.round(W * .3)] : [Math.round(W / 2), W - Math.round(W / 2)], rows = [];
      for (var i = 0; i < kids.length; i += 2) {
        rows.push(new D.TableRow({ cantSplit: true, children: [0, 1].map(function (k) {
          return new D.TableCell({ width: { size: w[k], type: D.WidthType.DXA }, borders: none(), margins: { left: 60, right: 60, top: 60 }, children: kids[i + k] ? sigCell(kids[i + k], pt) : [P([])] });
        }) }));
      }
      return new D.Table({ width: { size: W, type: D.WidthType.DXA }, columnWidths: w, layout: D.TableLayoutType.FIXED, borders: none(), rows: rows });
    }
    function table(t) {
      var ths = [].slice.call(t.querySelectorAll('thead th')), w = ths.map(function (h) { return Math.round(W * (parseFloat(h.style.width) || 100 / ths.length) / 100); });
      var line = { style: D.BorderStyle.SINGLE, size: 4, color: '555555' }, bd = { top: line, bottom: line, left: line, right: line }, sign = has(t, 'cm5-sign');
      function row(tr, head) {
        var at = 0;
        return new D.TableRow({ tableHeader: head, cantSplit: true, height: sign && !head ? { value: Math.round(1.4 * CM), rule: D.HeightRule.ATLEAST } : undefined, children: [].map.call(tr.children, function (c) {
          var span = c.colSpan || 1, ww = w.slice(at, at + span).reduce(function (a, b) { return a + b; }, 0); at += span;
          var parts = c.children.length ? [].slice.call(c.children) : [c];
          return new D.TableCell({ columnSpan: span, width: { size: ww, type: D.WidthType.DXA }, borders: bd, margins: { left: 70, right: 70 }, verticalAlign: sign ? D.VerticalAlign.CENTER : D.VerticalAlign.TOP,
            shading: head ? { type: D.ShadingType.CLEAR, color: 'auto', fill: 'F0F0F0' } : undefined,
            children: parts.map(function (x) { return P(runs(x, { pt: 14, b: head || has(tr, 'cm5-sum') }), { alignment: !head && has(c, 'num') ? AL.RIGHT : AL.LEFT }, 14); }) });
        }) });
      }
      return new D.Table({ width: { size: W, type: D.WidthType.DXA }, columnWidths: w, layout: D.TableLayoutType.FIXED,
        rows: [row(t.querySelector('thead tr'), true)].concat([].map.call(t.querySelectorAll('tbody tr'), function (tr) { return row(tr, false); })) });
    }
    function shRow(n) {
      var s = [].map.call(n.children, function (c) { return c.textContent; }), ind = { left: Math.round(2.3 * CM), hanging: Math.round(.8 * CM) }, tabs = [{ type: D.TabStopType.LEFT, position: ind.left }, { type: D.TabStopType.RIGHT, position: W }];
      return [P([run(s[0] + '\t' + s[1] + (s[2] ? '\t' + s[2] : ''))], { indent: ind, tabStops: tabs, keepNext: true }), P([run(s[4] || '')], { indent: { left: ind.left }, spacing: { before: 0, after: 80 } })];
    }
    function foot(n) {
      return [].filter.call(n.children, function (c) { return !skip(c); }).map(function (c, i) {
        return P(runs(c, { pt: 11, b: has(c, 'f-h') }), { indent: has(c, 'f-in') ? { left: 260 } : undefined, spacing: { before: i ? 0 : 200, after: 0 },
          border: i ? undefined : { top: { style: D.BorderStyle.SINGLE, size: 4, color: '000000', space: 3 } } }, 11);
      });
    }
    function block(n) {
      if (skip(n)) return [];
      if (has(n, 'm-head')) {
        var img = n.querySelector('img'), out = [];
        if (img && img.__png) out.push(new D.ImageRun({ type: 'png', data: img.__png, transformation: { width: Math.round(57 * img.naturalWidth / img.naturalHeight), height: 57 },
          floating: { horizontalPosition: { relative: D.HorizontalPositionRelativeFrom.MARGIN, offset: 0 }, verticalPosition: { relative: D.VerticalPositionRelativeFrom.PARAGRAPH, offset: 0 } } }));
        return [P(out.concat([run('บันทึกข้อความ', { b: true, pt: 29 })]), { alignment: AL.CENTER, spacing: { before: 120, after: 120 } }, 29)];
      }
      if (has(n, 'm-line')) return [memoLine(n)];
      if (has(n, 'mgrid')) return [P([run('', { pt: 6 })], { keepNext: true }, 6), grid(n)];
      if (n.tagName === 'TABLE') return [table(n)];
      if (has(n, 'sh-row')) return shRow(n);
      if (has(n, 'p-foot')) return foot(n);
      var o = { spacing: { before: 60, after: 0 } }, r = {};
      if (has(n, 'm-para') || has(n, 'm-item')) o.indent = { firstLine: Math.round(2.5 * CM) };
      else if (has(n, 'm-sub2')) { o.indent = { left: 3 * CM }; o.spacing.before = 0; r.pt = fitPt(n, 16); }
      else if (has(n, 'sh-set')) o.indent = { left: Math.round(2.5 * CM) };
      else if (has(n, 'sh-no')) o.alignment = AL.RIGHT;
      else if (has(n, 'p-title')) { o.alignment = AL.CENTER; r.b = true; }
      else if (has(n, 'p-center')) { o.alignment = AL.CENTER; o.spacing.after = 120; }
      return [P(runs(n, r), o)];
    }
    return new D.Document({
      creator: 'MedSup', title: 'MedSup',
      styles: { default: { document: { run: { font: FONT, size: 32, sizeComplexScript: 32, language: { value: 'en-US', bidirectional: 'th-TH' } } } } },
      sections: papers.map(function (p) {
        var kids = []; [].forEach.call(p.children, function (n) { kids = kids.concat(block(n)); });
        return { properties: { page: { size: { width: Math.round(21 * CM), height: Math.round(29.7 * CM), orientation: landscape ? D.PageOrientation.LANDSCAPE : D.PageOrientation.PORTRAIT },
                                      margin: { top: Math.round(1.5 * CM), bottom: Math.round(1.5 * CM), right: Math.round(1.5 * CM), left: Math.round((landscape ? 1.5 : 2.5) * CM) } } }, children: kids };
      })
    });
  }

  /** ตราครุฑ (ถ้ามีไฟล์ garuda.png ในเว็บ) */
  function crest(root) {
    var img = root.querySelector('.m-crest');
    if (!img || !img.complete || !img.naturalWidth) return Promise.resolve();
    return fetch(img.src).then(function (r) { return r.ok ? r.arrayBuffer() : null; }).then(function (b) { if (b) img.__png = new Uint8Array(b); }, function () {});
  }
  function save(root, filename, landscape) {
    return load().then(function (D) {
      return crest(root).then(function () { return D.Packer.toBlob(build(D, [].slice.call(root.querySelectorAll('article.paper56')), landscape)); });
    }).then(function (blob) {
      var a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = filename.replace(/[\\/:*?"<>|]/g, '-'); document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 30000); X.toast('สร้างไฟล์ Word แล้ว');
    }, function (e) { X.toast(e.message || 'สร้างไฟล์ Word ไม่สำเร็จ', true); });
  }
  /** ปุ่มดาวน์โหลด Word · root = กล่องที่มีหน้ากระดาษทั้งชุด */
  X.wordBtn = function (root, filename, landscape) {
    var b = X.el('button', 'ดาวน์โหลด Word', 'secondary', { type: 'button' });
    b.addEventListener('click', function () { X.guard(b, function () { return save(root, filename, landscape); }); });
    return b;
  };
});
