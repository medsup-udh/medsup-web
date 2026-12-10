// Verifies the JS engine against the Python-computed test vectors in 06_TAX_SPECIFICATION.md (TV-01..TV-11) + baht text list.
const E = require('../src/engine.js');
let ok = 0, bad = 0;
function eq(name, got, want) { if (String(got) === String(want)) ok++; else { bad++; console.log('FAIL', name, 'got', got, 'want', want); } }
function C(mode, lines, dd) { return E.calc({ priceMode: mode, vatRate: '7', lines: lines, docDisc: dd || { type: 'NONE' } }); }
const L = (q, p, extra) => Object.assign({ qty: q, price: p, discType: 'NONE', tax: 'VAT' }, extra || {});
let r;
r = C('EXCLUSIVE', [L('2', '1250.00'), L('1', '3600.00')]);
eq('TV01 sub', r.subtotal, '6100.00'); eq('TV01 vat', r.vat, '427.00'); eq('TV01 grand', r.grand, '6527.00');
r = C('EXCLUSIVE', [L('10', '185.50', { discType: 'PERCENT', discVal: '5' }), L('3', '1290.00', { discType: 'AMOUNT', discVal: '90.00' })], { type: 'AMOUNT', val: '500.00' });
eq('TV02 sub', r.subtotal, '5542.25'); eq('TV02 base', r.vatableBase, '5042.25'); eq('TV02 vat', r.vat, '352.96'); eq('TV02 grand', r.grand, '5395.21');
r = C('INCLUSIVE', [L('1', '100.00')]); eq('TV03 base', r.vatableBase, '93.46'); eq('TV03 vat', r.vat, '6.54'); eq('TV03 grand', r.grand, '100.00');
r = C('INCLUSIVE', [L('1', '180.00')]); eq('TV04 base', r.vatableBase, '168.22'); eq('TV04 vat', r.vat, '11.78'); eq('TV04 grand', r.grand, '180.00');
r = C('INCLUSIVE', [L('3', '535.00'), L('2', '249.00', { discType: 'PERCENT', discVal: '10' })], { type: 'PERCENT', val: '2' });
eq('TV05 sub', r.subtotal, '2053.20'); eq('TV05 dd', r.docDisc, '41.06'); eq('TV05 base', r.vatableBase, '1880.50'); eq('TV05 vat', r.vat, '131.64'); eq('TV05 grand', r.grand, '2012.14');
r = C('EXCLUSIVE', [L('4', '750.00'), L('10', '120.00', { tax: 'EXEMPT' }), L('1', '333.33')], { type: 'PERCENT', val: '3' });
eq('TV06 sub', r.subtotal, '4533.33'); eq('TV06 dd', r.docDisc, '136.00'); eq('TV06 base', r.vatableBase, '3233.33'); eq('TV06 exempt', r.exemptAmount, '1164.00'); eq('TV06 vat', r.vat, '226.33'); eq('TV06 grand', r.grand, '4623.66');
const sumAlloc = r.lines.reduce((a, l) => a + Number(l.docDiscAlloc.replace('.', '')), 0); eq('TV06 alloc sum', sumAlloc, 13600);
[['0.07', '0.00'], ['0.08', '0.01'], ['1.49', '0.10'], ['1.50', '0.11'], ['2.50', '0.18']].forEach(([b, v]) => eq('TV07 ' + b, C('EXCLUSIVE', [L('1', b)]).vat, v));
r = C('EXCLUSIVE', [L('2.5', '33.33')]); eq('TV08 sub', r.subtotal, '83.33'); eq('TV08 vat', r.vat, '5.83'); eq('TV08 grand', r.grand, '89.16');
r = C('EXCLUSIVE', [L('500', '18.50'), L('72', '39.00', { discType: 'PERCENT', discVal: '5' }), L('6', '420.00'), L('1', '350.00')], { type: 'AMOUNT', val: '300.00' });
eq('TV09 sub', r.subtotal, '14787.60'); eq('TV09 base', r.vatableBase, '14487.60'); eq('TV09 vat', r.vat, '1014.13'); eq('TV09 grand', r.grand, '15501.73');
eq('TV09 words', r.amountInWords, 'หนึ่งหมื่นห้าพันห้าร้อยเอ็ดบาทเจ็ดสิบสามสตางค์');
// withholding 1%: TV-10 / TV-11
const wb = { rate: '1', base: '14487.60', grand: '15501.73' };
eq('TV10 wht', E.whtSuggest(Object.assign({ settled: '15501.73', remaining: '15501.73', alreadyWithheld: '0' }, wb)), '144.88');
eq('TV11 w1', E.whtSuggest(Object.assign({ settled: '9300.00', remaining: '15501.73', alreadyWithheld: '0' }, wb)), '86.92');
eq('TV11 w2', E.whtSuggest(Object.assign({ settled: '6201.73', remaining: '6201.73', alreadyWithheld: '86.92' }, wb)), '57.96');
// baht text list from 06 §5.5
const T = { '0': 'ศูนย์บาทถ้วน', '1': 'หนึ่งบาทถ้วน', '11': 'สิบเอ็ดบาทถ้วน', '21': 'ยี่สิบเอ็ดบาทถ้วน', '101': 'หนึ่งร้อยเอ็ดบาทถ้วน', '1001': 'หนึ่งพันเอ็ดบาทถ้วน', '0.50': 'ห้าสิบสตางค์', '1.01': 'หนึ่งบาทหนึ่งสตางค์', '11.21': 'สิบเอ็ดบาทยี่สิบเอ็ดสตางค์', '20.25': 'ยี่สิบบาทยี่สิบห้าสตางค์', '1000000': 'หนึ่งล้านบาทถ้วน', '1000001': 'หนึ่งล้านเอ็ดบาทถ้วน', '2000021': 'สองล้านยี่สิบเอ็ดบาทถ้วน', '21000000': 'ยี่สิบเอ็ดล้านบาทถ้วน', '100000000': 'หนึ่งร้อยล้านบาทถ้วน', '1234567.89': 'หนึ่งล้านสองแสนสามหมื่นสี่พันห้าร้อยหกสิบเจ็ดบาทแปดสิบเก้าสตางค์' };
Object.keys(T).forEach(k => eq('text ' + k, E.bahtText(k), T[k]));
// tax id checksum
['0105559999996', '0105568888883', '0105561234560', '0994000123451'].forEach(t => eq('tin ' + t, E.tinCheck(t), true));
['0105559999990', '1234567890123', '010556'].forEach(t => eq('tin bad ' + t, E.tinCheck(t), false));
// invariants over random documents: grand = base+vat+exempt; alloc sum = doc discount; inclusive grand = sum after discount
let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
for (let n = 0; n < 3000; n++) {
  const lines = []; const k = 1 + Math.floor(rnd() * 5);
  for (let i = 0; i < k; i++) lines.push(L((1 + Math.floor(rnd() * 200)) / (rnd() < .2 ? 8 : 1) + '', (rnd() * 5000).toFixed(2), { discType: rnd() < .3 ? 'PERCENT' : 'NONE', discVal: String(Math.floor(rnd() * 30)), tax: rnd() < .25 ? 'EXEMPT' : 'VAT' }));
  const dd = rnd() < .5 ? { type: 'PERCENT', val: String(Math.floor(rnd() * 15)) } : { type: 'NONE' };
  const mode = rnd() < .5 ? 'INCLUSIVE' : 'EXCLUSIVE';
  const x = C(mode, lines, dd), P = s => BigInt(s.replace('.', ''));
  eq('inv1 #' + n, P(x.grand), P(x.vatableBase) + P(x.vat) + P(x.exemptAmount));
  eq('inv2 #' + n, x.lines.reduce((a, l) => a + P(l.docDiscAlloc), 0n), P(x.docDisc));
  eq('inv3 #' + n, P(x.subtotal) - P(x.docDisc), mode === 'INCLUSIVE' ? P(x.grand) : P(x.vatableBase) + P(x.exemptAmount));
}
console.log(`engine tests: ${ok} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
