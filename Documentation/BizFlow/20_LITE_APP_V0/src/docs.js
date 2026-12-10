/* BizFlow Lite — A4 document templates (QT / INV / RC), pagination, PDF output. Layout mirrors 09_DOCUMENT_TEMPLATES. */
(function (root) {
  'use strict';
  var BF = root.BF, E = BF.E, esc = BF.esc, th = BF.thDate, fm = E.fmt;
  var TITLES = { QT: ['ใบเสนอราคา', 'QUOTATION'], INV: ['ใบกำกับภาษี', 'TAX INVOICE'], RC: ['ใบเสร็จรับเงิน', 'RECEIPT'] };
  function nl(s) { return esc(s).replace(/\n/g, '<br>'); }
  function logo(s) { return s.logo ? '<img class="lg" src="' + esc(s.logo) + '" alt="">' : '<div class="lg mk">' + esc((s.nameTh || 'B').trim().charAt(0)) + '</div>'; }
  function sellerBlock(d, inv) {
    var s = d.seller, br = BF.branchText(s.branchType, s.branchCode);
    return '<div class="seller">' + logo(s) + '<div><div class="sn">' + esc(s.nameTh) + '</div>' + (s.nameEn ? '<div class="sne">' + esc(s.nameEn) + '</div>' : '') +
      '<div class="sa">' + nl(s.address) + '</div><div class="sa">เลขประจำตัวผู้เสียภาษีอากร ' + esc(BF.fmtTin(s.taxId)) + ' · <b>' + esc(br) + '</b></div>' +
      ((s.phone || s.email) ? '<div class="sa">' + (s.phone ? 'โทร ' + esc(s.phone) : '') + (s.phone && s.email ? ' · ' : '') + esc(s.email) + '</div>' : '') + '</div></div>';
  }
  function metaRows(d) {
    var r = '<tr><td>เลขที่</td><td><b>' + esc(d.no || '(ร่าง)') + '</b></td></tr><tr><td>วันที่</td><td>' + th(d.date) + '</td></tr>';
    if (d.type === 'QT') r += (d.validUntil ? '<tr><td>ยืนราคาถึง</td><td>' + th(d.validUntil) + '</td></tr>' : '') + (d.po ? '<tr><td>อ้างอิง</td><td>' + esc(d.po) + '</td></tr>' : '');
    if (d.type === 'INV') {
      var src = d.sourceId && !d.replaces ? BF.doc(d.sourceId) : null, refs = [src && src.no, d.po].filter(Boolean).join(' · ');
      r += (d.dueDate ? '<tr><td>ครบกำหนด</td><td>' + th(d.dueDate) + '</td></tr>' : '') + (d.deliveryDate && d.deliveryDate !== d.date ? '<tr><td>ส่งมอบ</td><td>' + th(d.deliveryDate) + '</td></tr>' : '') + (refs ? '<tr><td>อ้างอิง</td><td>' + esc(refs) + '</td></tr>' : '');
    }
    if (d.type === 'RC') r += (d.pay.ref ? '<tr><td>อ้างอิงโอน</td><td>' + esc(d.pay.ref) + '</td></tr>' : '') + (d.po ? '<tr><td>PO/สัญญา</td><td>' + esc(d.po) + '</td></tr>' : '');
    return r;
  }
  function head(d, label, page, n, compact) {
    var t = TITLES[d.type], title = d.type === 'INV' && label === 'COPY' ? 'สำเนา' + t[0] : t[0];
    var lab = d.type === 'INV' ? '<div class="copylab ' + (label === 'COPY' ? 'copy' : 'orig') + '">' + (label === 'COPY' ? 'สำเนา' : 'ต้นฉบับ') + '</div>' : '';
    var pg = '<div class="pg">หน้า ' + page + '/' + n + '</div>';
    if (compact) return '<header class="hd c"><div class="sn">' + esc(d.seller.nameTh) + '</div><div class="docid">' + lab + '<div class="dt1 s">' + esc(title) + ' ' + esc(d.no || '(ร่าง)') + '</div><div class="pg">วันที่ ' + th(d.date) + ' · หน้า ' + page + '/' + n + '</div></div></header>';
    return '<header class="hd">' + sellerBlock(d) + '<div class="docid">' + lab + '<div class="dt1">' + esc(title) + '</div><div class="dt2">' + t[1] + '</div><table class="meta">' + metaRows(d) + '</table>' + (n > 1 ? pg : '') + '</div></header>';
  }
  function buyer(d, label) {
    var b = d.buyer, showTin = b.taxId, br = (b.isVat || d.type === 'INV') && b.taxId ? ' · <b>' + esc(BF.branchText(b.branchType, b.branchCode)) + '</b>' : '';
    return '<section class="parties"><div class="bx"><div class="bl">' + label + '</div><div><b>' + esc(b.name) + '</b></div><div>' + nl(b.address) + '</div>' + (showTin ? '<div>เลขประจำตัวผู้เสียภาษีอากร ' + esc(BF.fmtTin(b.taxId)) + br + '</div>' : '') + (b.contact ? '<div>ผู้ติดต่อ ' + esc(b.contact) + '</div>' : '') + '</div></section>';
  }
  function hasExempt(d) { return d.items.some(function (i) { return i.tax === 'EXEMPT'; }); }
  function itemRows(d, idxs, startNo) {
    var c = d.calc || BF.calcOf(d), rows = '';
    idxs.forEach(function (ix) {
      var it = d.items[ix], l = c.lines[ix], disc = E.cmp(l.disc, '0') ? fm(l.disc) : '–';
      rows += '<tr><td class="c">' + (ix + 1) + '</td><td>' + nl(it.name) + (it.tax === 'EXEMPT' ? ' <span class="ex">(ย)</span>' : '') + '</td><td class="r">' + esc(trimQty(it.qty)) + '</td><td>' + esc(it.unit) + '</td><td class="r">' + fmtPrice(it.price) + '</td><td class="r">' + disc + '</td><td class="r">' + fm(l.net) + '</td></tr>';
    });
    return rows;
  }
  function fmtPrice(p) { var d = E.toDec(E.parseScaled(p, 4), 4); return fm(/00$/.test(d) ? d.slice(0, -2) : d); }
  function trimQty(q) { var s = String(q).replace(/,/g, ''); if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, ''); return fm(s); }
  function itemsTable(d, idxs, withPad) {
    var head = '<tr><th class="c" style="width:7mm">#</th><th>รายการ</th><th class="r" style="width:17mm">จำนวน</th><th style="width:13mm">หน่วย</th><th class="r" style="width:22mm">ราคา/หน่วย</th><th class="r" style="width:19mm">ส่วนลด</th><th class="r" style="width:26mm">จำนวนเงิน</th></tr>';
    var pad = ''; if (withPad) for (var i = 0; i < withPad; i++) pad += '<tr class="pad"><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>';
    return '<table class="items"><thead>' + head + '</thead><tbody>' + itemRows(d, idxs) + pad + '</tbody></table>' + (hasExempt(d) ? '<div class="legend">(ย) = สินค้า/บริการที่ได้รับยกเว้นภาษีมูลค่าเพิ่ม</div>' : '');
  }
  function totals(d, extra) {
    var c = d.calc || BF.calcOf(d), rows = '<tr><td>รวมเป็นเงิน</td><td>' + fm(c.subtotal) + '</td></tr>';
    if (E.cmp(c.docDisc, '0') > 0) rows += '<tr><td>หักส่วนลดท้ายเอกสาร</td><td>' + fm(c.docDisc) + '</td></tr>';
    if (E.cmp(c.exemptAmount, '0') > 0) rows += '<tr><td>มูลค่าสินค้า/บริการยกเว้นภาษี</td><td>' + fm(c.exemptAmount) + '</td></tr>';
    rows += '<tr><td>มูลค่าก่อนภาษีมูลค่าเพิ่ม</td><td>' + fm(c.vatableBase) + '</td></tr><tr><td>ภาษีมูลค่าเพิ่ม ' + esc(String(+c.vatRate)) + '%</td><td>' + fm(c.vat) + '</td></tr><tr class="gt"><td>จำนวนเงินรวมทั้งสิ้น</td><td>' + fm(c.grand) + '</td></tr>';
    return '<section class="tot"><div class="words"><div class="bl">จำนวนเงินเป็นตัวอักษร</div><div class="w">(' + esc(c.amountInWords) + ')</div>' + (extra || '') + '</div><table class="sum">' + rows + '</table></section>';
  }
  function sigs(a, b) { return '<section class="sigs"><div><div class="line"></div><div>' + a + '</div><div class="sub">วันที่ ____ / ____ / ________</div></div><div><div class="line"></div><div>' + b + '</div><div class="sub">วันที่ ____ / ____ / ________</div></div></section>'; }
  function wm(d) { var t = d.status === 'draft' ? 'ฉบับร่าง' : d.status === 'cancelled' ? 'ยกเลิก' : d.status === 'superseded' ? 'ถูกแทนที่' : ''; return t ? '<div class="wm">' + t + '</div>' : ''; }
  function foot(page, n) { return '<footer class="ft"><span>' + (n > 1 ? 'หน้า ' + page + '/' + n + ' · ' : '') + 'จัดทำด้วย BizFlow Lite</span></footer>'; }

  function paginate(d) {
    var rows = d.items.map(function (i) { var s = String(i.name), lines = Math.max(1, Math.ceil(s.length / 42)) + (s.split('\n').length - 1); return (7 + 3.9 * (lines - 1)) * 1.08; });
    var CAP = { firstLast: 80, firstMid: 160, contLast: 135, contMid: 220 }, pages = [], i = 0, n = rows.length, first = true;
    while (i < n) {
      var rem = 0, j; for (j = i; j < n; j++) rem += rows[j];
      if (rem <= (first ? CAP.firstLast : CAP.contLast)) { pages.push(range(i, n)); break; }
      var used = 0; j = i; while (j < n && used + rows[j] <= (first ? CAP.firstMid : CAP.contMid)) { used += rows[j]; j++; }
      if (j === i) j = i + 1; pages.push(range(i, j)); i = j; first = false;
    }
    if (!pages.length) pages = [[]]; return pages;
  }
  function range(a, b) { var r = []; for (var i = a; i < b; i++) r.push(i); return r; }
  function sheet(inner, d) { return '<div class="sheet">' + wm(d) + inner + '</div>'; }

  function renderQT(d) {
    var pgs = paginate(d), n = pgs.length, out = [];
    pgs.forEach(function (idx, p) {
      var last = p === n - 1, html = head(d, null, p + 1, n, p > 0) + (p === 0 ? buyer(d, 'เสนอราคาให้') : '') + itemsTable(d, idx, last ? Math.max(0, 4 - idx.length) : 0);
      if (last) {
        var terms = d.terms || ('ราคานี้ยืนราคาถึงวันที่ ' + th(d.validUntil) + (d.notes ? '' : ''));
        html += totals(d) + '<section class="terms"><div class="bl">เงื่อนไข / หมายเหตุ</div><div>' + nl([d.terms, d.notes].filter(Boolean).join('\n') || terms) + '</div></section>' + sigs('ผู้เสนอราคา' + (d.seller.signer ? ' · ' + esc(d.seller.signer) : ''), 'ผู้สั่งซื้อ / ลูกค้า (ลงนามยืนยัน)');
      } else html += '<div class="cont">(ต่อหน้าถัดไป)</div>';
      out.push(sheet(html + foot(p + 1, n), d));
    });
    return out;
  }
  function renderINV(d, label) {
    var pgs = paginate(d), n = pgs.length, out = [];
    pgs.forEach(function (idx, p) {
      var last = p === n - 1, html = head(d, label, p + 1, n, p > 0) + (p === 0 ? buyer(d, 'ผู้ซื้อ / ลูกค้า') : '') + itemsTable(d, idx, last ? Math.max(0, 4 - idx.length) : 0);
      if (last) {
        var pay = '<div class="pay"><div class="bl">การชำระเงิน</div>' + (d.seller.bank ? '<div>' + nl(d.seller.bank) + '</div>' : '') + (d.dueDate ? '<div>กำหนดชำระภายใน ' + th(d.dueDate) + '</div>' : '') + '</div>';
        html += totals(d, pay) + (d.remark ? '<div class="remark">หมายเหตุ: ' + nl(d.remark) + '</div>' : '') + (d.notes ? '<div class="remark">' + nl(d.notes) + '</div>' : '') + sigs('ผู้รับเงิน / ผู้มีอำนาจลงนาม' + (d.seller.signer ? ' · ' + esc(d.seller.signer) : ''), 'ผู้รับสินค้า / ผู้ซื้อ');
      } else html += '<div class="cont">(ต่อหน้าถัดไป)</div>';
      out.push(sheet(html + foot(p + 1, n), d));
    });
    return out;
  }
  function renderRC(d) {
    var r = d.invRef, p = d.pay, c = d.calc;
    var html = head(d, null, 1, 1, false) + buyer(d, 'ได้รับเงินจาก') +
      '<table class="items rc"><thead><tr><th class="c" style="width:7mm">#</th><th>ใบกำกับภาษีที่ชำระ</th><th class="r">ยอดใบกำกับภาษี</th><th class="r">ชำระก่อนหน้า</th><th class="r">ชำระครั้งนี้</th><th class="r">คงเหลือ</th></tr></thead><tbody>' +
      '<tr><td class="c">1</td><td><b>' + esc(r.no) + '</b> · ลงวันที่ ' + th(r.date) + '</td><td class="r">' + fm(r.grand) + '</td><td class="r">' + fm(r.prevPaid) + '</td><td class="r"><b>' + fm(r.thisPaid) + '</b></td><td class="r">' + fm(r.remaining) + '</td></tr>' +
      '<tr class="pad"><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td></tr><tr class="pad"><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td></tr><tr class="pad"><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td></tr></tbody></table>';
    var hasW = E.cmp(p.wht, '0') > 0, hasF = E.cmp(p.fee, '0') > 0;
    html += '<section class="tot"><div class="words"><div class="bl">เงินที่ได้รับจริง (ตัวอักษร)</div><div class="w">(' + esc(c.amountInWords) + ')</div><div class="pay"><div class="bl">วิธีรับชำระ</div><div>' + esc(p.method) + (p.ref ? ' · อ้างอิง ' + esc(p.ref) : '') + ' · วันที่รับเงิน ' + th(d.date) + '</div>' +
      (hasW ? '<div>ผู้จ่ายเงินหักภาษี ณ ที่จ่ายร้อยละ ' + esc(String(+p.whtRate)) + ' ของมูลค่าก่อนภาษีมูลค่าเพิ่ม (' + fm(p.whtBase) + ')' + (p.cert ? ' · เลขที่หนังสือรับรอง ' + esc(p.cert) : ' · เลขที่หนังสือรับรอง: ____________') + '</div>' : '') + '</div></div>' +
      '<table class="sum"><tr><td>ยอดตัดหนี้ (ตามใบกำกับภาษี)</td><td>' + fm(p.settled) + '</td></tr>' + (hasW ? '<tr><td>– ภาษีหัก ณ ที่จ่าย</td><td>' + fm(p.wht) + '</td></tr>' : '') + (hasF ? '<tr><td>– ค่าธรรมเนียมที่ลูกค้าหัก</td><td>' + fm(p.fee) + '</td></tr>' : '') + '<tr class="gt"><td>เงินที่ได้รับ</td><td>' + fm(p.received) + '</td></tr></table></section>' +
      '<div class="refline">ยอดตัดหนี้รวมภาษีมูลค่าเพิ่มแล้วตามใบกำกับภาษีเลขที่ ' + esc(r.no) + ' · ใบเสร็จรับเงินนี้ไม่ใช่ใบกำกับภาษี' + (d.status === 'cancelled' ? '' : '') + '</div>' + sigs('ผู้รับเงิน' + (d.seller.signer ? ' · ' + esc(d.seller.signer) : ''), 'ผู้จ่ายเงิน');
    return [sheet(html + foot(1, 1), d)];
  }
  function render(d, variant) { // returns array of sheet HTML strings
    if (d.type === 'QT') return renderQT(withSeller(d));
    if (d.type === 'RC') return renderRC(d);
    d = withSeller(d); var v = variant || 'BOTH';
    return (v === 'COPY' ? [] : renderINV(d, 'ORIGINAL')).concat(v === 'ORIGINAL' ? [] : renderINV(d, 'COPY'));
  }
  function withSeller(d) { if (d.seller) return d; var c = Object.assign({}, d); c.seller = BF.getS().settings.company; return c; } // drafts preview with current company data

  /* ---------- PDF ---------- */
  async function loadLibs() {
    function has() { return root.html2canvas && root.jspdf && root.jspdf.jsPDF; }
    if (has()) return true;
    for (var i = 0; i < 40 && !has(); i++) await new Promise(function (r) { setTimeout(r, 250); });
    return !!has();
  }
  async function makePdf(sheets, onProgress) {
    if (!(await loadLibs())) throw new Error('โหลดตัวสร้าง PDF ไม่ได้ — ตรวจอินเทอร์เน็ตแล้วลองใหม่');
    var stage = document.getElementById('pdf-stage'); stage.innerHTML = sheets.join(''); stage.style.display = 'block';
    try { await document.fonts.load('400 16px Sarabun'); await document.fonts.load('600 16px Sarabun'); await document.fonts.load('700 16px Sarabun'); await document.fonts.ready; } catch (e) { }
    await new Promise(function (r) { setTimeout(r, 120); });
    var pdf = new root.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true }), els = stage.querySelectorAll('.sheet');
    try {
      for (var i = 0; i < els.length; i++) {
        if (onProgress) onProgress(i + 1, els.length);
        var cv = await root.html2canvas(els[i], { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false });
        if (i) pdf.addPage('a4', 'portrait'); pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
      }
    } finally { stage.style.display = 'none'; stage.innerHTML = ''; }
    return pdf.output('blob');
  }
  async function getDownloads() { try { return root.claude && root.claude.use ? await root.claude.use('downloads') : null; } catch (e) { return null; } }
  async function deliver(data, filename, mime) { // artifact: downloads capability · standalone: share sheet or <a download>
    var dl = await getDownloads();
    if (dl) {
      try { await dl.save({ filename: filename, data: data }); return 'saved'; }
      catch (e) {
        if (e && e.code === 'declined') return 'cancel';
        throw new Error(e && e.code === 'host_unavailable' ? 'แอปนี้บันทึกไฟล์ไม่ได้ — เปิดลิงก์นี้ในเบราว์เซอร์แล้วลองอีกครั้ง' : e && e.code === 'rate_limited' ? 'รอสักครู่แล้วกดบันทึกอีกครั้ง' : 'บันทึกไฟล์ไม่สำเร็จ (' + ((e && e.code) || 'error') + ')');
      }
    }
    var blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'text/plain' }), file;
    try { file = new File([blob], filename, { type: mime || blob.type }); if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: filename }); return 'shared'; } } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000); return 'downloaded';
  }
  function isArtifact() { return !!(root.claude && root.claude.use); }
  function printSheets(sheets) { var r = document.getElementById('print-root'); r.innerHTML = sheets.join(''); document.body.classList.add('printing'); setTimeout(function () { try { root.print(); } finally { setTimeout(function () { document.body.classList.remove('printing'); r.innerHTML = ''; }, 500); } }, 80); }

  BF.docs = { render: render, paginate: paginate, makePdf: makePdf, deliver: deliver, isArtifact: isArtifact, printSheets: printSheets, trimQty: trimQty };
})(typeof globalThis !== 'undefined' ? globalThis : this);
