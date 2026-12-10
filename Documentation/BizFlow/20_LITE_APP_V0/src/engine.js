/* BizFlow Lite — Tax Engine (pure functions, no DOM). Integer (BigInt) arithmetic; rounding = half up.
   Rules follow 06_TAX_SPECIFICATION.md (TR-01..TR-12). Rounding of VAT: ป.86/2542 ข้อ 2 (V1, ยังไม่ยืนยันต้นฉบับ). */
(function (root) {
  'use strict';
  var VERSION = 'tax-lite-0.1.0';
  function pow10(n) { return 10n ** BigInt(n); }
  function fail(msg, code, idx) { var e = new Error(msg); e.code = code || 'CALC'; e.line = idx; return e; }
  // parse "1,234.5678" into BigInt scaled by 10^scale (extra digits rounded half up)
  function parseScaled(v, scale) {
    var s = String(v == null ? '' : v).trim().replace(/,/g, '');
    if (s === '') return 0n;
    var neg = false;
    if (s[0] === '-') { neg = true; s = s.slice(1); }
    if (!/^\d*\.?\d*$/.test(s) || s === '.') throw fail('ตัวเลขไม่ถูกต้อง: ' + v, 'NUM');
    var parts = s.split('.'), ip = parts[0] || '0', fp = parts[1] || '', up = false;
    if (fp.length > scale) { up = fp[scale] >= '5'; fp = fp.slice(0, scale); }
    var r = BigInt(ip + fp.padEnd(scale, '0')) + (up ? 1n : 0n);
    return neg ? -r : r;
  }
  function divRound(n, d) { // half up (away from zero for negatives)
    if (d === 0n) throw fail('หารด้วยศูนย์', 'DIV0');
    var neg = n < 0n; if (neg) n = -n;
    var q = (2n * n + d) / (2n * d);
    return neg ? -q : q;
  }
  function group(s) { return s.replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function toDec(bi, scale) { // plain decimal string, e.g. 1450760n -> "14507.60"
    scale = scale == null ? 2 : scale;
    var neg = bi < 0n; if (neg) bi = -bi;
    var s = bi.toString().padStart(scale + 1, '0');
    var out = scale ? s.slice(0, -scale) + '.' + s.slice(-scale) : s;
    return (neg ? '-' : '') + out;
  }
  function fmt(dec) { // "14507.60" -> "14,507.60"
    var neg = String(dec)[0] === '-', s = String(dec).replace('-', ''), p = s.split('.');
    return (neg ? '-' : '') + group(p[0]) + (p[1] != null ? '.' + p[1] : '');
  }
  function allocate(total, weights) { // proportional split; rounding remainder goes to the largest weight
    var S = weights.reduce(function (a, b) { return a + b; }, 0n);
    if (S === 0n || total === 0n) return weights.map(function () { return 0n; });
    var out = weights.map(function (w) { return divRound(total * w, S); });
    var diff = total - out.reduce(function (a, b) { return a + b; }, 0n), idx = 0;
    for (var i = 1; i < weights.length; i++) if (weights[i] > weights[idx]) idx = i;
    out[idx] += diff;
    return out;
  }
  // input: {priceMode, vatRate, lines:[{qty,price,discType,discVal,tax}], docDisc:{type,val}}
  function calc(input) {
    var rate = parseScaled(input.vatRate == null ? '7' : input.vatRate, 2);
    var inclusive = input.priceMode === 'INCLUSIVE';
    var lines = (input.lines || []).map(function (ln, i) {
      var qty = parseScaled(ln.qty, 3), price = parseScaled(ln.price, 4);
      if (qty <= 0n) throw fail('บรรทัดที่ ' + (i + 1) + ': จำนวนต้องมากกว่า 0', 'QTY', i);
      if (price < 0n) throw fail('บรรทัดที่ ' + (i + 1) + ': ราคาต้องไม่ติดลบ', 'PRICE', i);
      var gross = divRound(qty * price, pow10(5)), d = 0n, t = ln.discType || 'NONE';
      if (t === 'PERCENT') {
        var p = parseScaled(ln.discVal, 2);
        if (p < 0n || p > 10000n) throw fail('บรรทัดที่ ' + (i + 1) + ': ส่วนลด % ต้องอยู่ระหว่าง 0–100', 'DISC', i);
        d = divRound(gross * p, 10000n);
      } else if (t === 'AMOUNT') d = parseScaled(ln.discVal, 2);
      if (d < 0n || d > gross) throw fail('บรรทัดที่ ' + (i + 1) + ': ส่วนลดเกินยอดของรายการ', 'DISC', i);
      return { gross: gross, disc: d, net: gross - d, tax: ln.tax === 'EXEMPT' ? 'EXEMPT' : 'VAT' };
    });
    var sumV = 0n, sumE = 0n, lineDisc = 0n;
    lines.forEach(function (l) { lineDisc += l.disc; if (l.tax === 'VAT') sumV += l.net; else sumE += l.net; });
    var subtotal = sumV + sumE, dd = 0n, dt = (input.docDisc && input.docDisc.type) || 'NONE';
    if (dt === 'PERCENT') {
      var pp = parseScaled(input.docDisc.val, 2);
      if (pp < 0n || pp > 10000n) throw fail('ส่วนลดท้ายเอกสาร % ต้องอยู่ระหว่าง 0–100', 'DOCDISC');
      dd = divRound(subtotal * pp, 10000n);
    } else if (dt === 'AMOUNT') dd = parseScaled(input.docDisc.val, 2);
    if (dd < 0n || dd > subtotal) throw fail('ส่วนลดท้ายเอกสารเกินยอดรวม', 'DOCDISC');
    var catAlloc = allocate(dd, [sumV, sumE]); // TR-04: split by tax category, then by line
    var lineAlloc = lines.map(function () { return 0n; });
    [['VAT', 0], ['EXEMPT', 1]].forEach(function (c) {
      var idxs = [], w = [];
      lines.forEach(function (l, i) { if (l.tax === c[0]) { idxs.push(i); w.push(l.net); } });
      allocate(catAlloc[c[1]], w).forEach(function (a, k) { lineAlloc[idxs[k]] = a; });
    });
    var afterV = sumV - catAlloc[0], afterE = sumE - catAlloc[1], base, vat;
    if (inclusive) { vat = divRound(afterV * rate, 10000n + rate); base = afterV - vat; }
    else { base = afterV; vat = divRound(base * rate, 10000n); }
    var grand = base + vat + afterE;
    return {
      engine: VERSION, priceMode: inclusive ? 'INCLUSIVE' : 'EXCLUSIVE', vatRate: toDec(rate),
      lines: lines.map(function (l, i) { return { gross: toDec(l.gross), disc: toDec(l.disc), net: toDec(l.net), docDiscAlloc: toDec(lineAlloc[i]), tax: l.tax }; }),
      lineDiscTotal: toDec(lineDisc), subtotal: toDec(subtotal), docDisc: toDec(dd),
      vatableBase: toDec(base), exemptAmount: toDec(afterE), vat: toDec(vat), grand: toDec(grand),
      amountInWords: bahtText(toDec(grand))
    };
  }
  var DIG = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'], POS = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน'];
  function six(n) {
    var s = '', d = String(n).split('').reverse();
    for (var i = 0; i < d.length; i++) {
      var x = +d[i]; if (!x) continue;
      if (i === 0 && x === 1 && n > 1) s = 'เอ็ด' + s;
      else if (i === 1 && x === 1) s = 'สิบ' + s;
      else if (i === 1 && x === 2) s = 'ยี่สิบ' + s;
      else s = DIG[x] + POS[i] + s;
    }
    return s;
  }
  function intText(n) {
    if (n === 0) return '';
    if (n < 1000000) return six(n);
    var hi = Math.floor(n / 1000000), lo = n % 1000000;
    return intText(hi) + 'ล้าน' + (lo ? (lo === 1 ? 'เอ็ด' : six(lo)) : '');
  }
  function bahtText(dec) {
    var b = parseScaled(dec, 2), baht = Number(b / 100n), sat = Number(b % 100n);
    if (b === 0n) return 'ศูนย์บาทถ้วน';
    return (baht ? intText(baht) + 'บาท' : '') + (sat ? six(sat) + 'สตางค์' : 'ถ้วน');
  }
  function tinCheck(v) { // 13 digits + checksum (BR-CU-01)
    var d = String(v || '').replace(/\D/g, '');
    if (d.length !== 13) return false;
    var s = 0; for (var i = 0; i < 12; i++) s += (+d[i]) * (13 - i);
    return ((11 - (s % 11)) % 10) === +d[12];
  }
  // withholding suggestion (OI-T20: ฐานคิดและเกณฑ์ ยังรอผู้เชี่ยวชาญภาษียืนยัน — ค่าที่เสนอ แก้ได้)
  function whtSuggest(o) { // {rate, base, grand, settled, remaining, alreadyWithheld}
    var rate = parseScaled(o.rate, 2), base = parseScaled(o.base, 2), grand = parseScaled(o.grand, 2);
    var settled = parseScaled(o.settled, 2), remaining = parseScaled(o.remaining, 2), done = parseScaled(o.alreadyWithheld || 0, 2);
    if (rate <= 0n || settled <= 0n || grand <= 0n) return '0.00';
    var expected = divRound(base * rate, 10000n), w;
    if (settled === remaining) w = expected - done; // last instalment: total withheld = rate × base exactly
    else w = divRound(settled * base * rate, grand * 10000n);
    if (w < 0n) w = 0n;
    return toDec(w);
  }
  function add(a, b) { return toDec(parseScaled(a, 2) + parseScaled(b, 2)); }
  function sub(a, b) { return toDec(parseScaled(a, 2) - parseScaled(b, 2)); }
  function cmp(a, b) { var x = parseScaled(a, 2), y = parseScaled(b, 2); return x < y ? -1 : x > y ? 1 : 0; }
  var api = { VERSION: VERSION, calc: calc, bahtText: bahtText, tinCheck: tinCheck, whtSuggest: whtSuggest, parseScaled: parseScaled, divRound: divRound, toDec: toDec, fmt: fmt, add: add, sub: sub, cmp: cmp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BFEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
