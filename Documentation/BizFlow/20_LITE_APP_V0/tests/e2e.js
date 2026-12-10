const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
// Usage: python3 build.py && BF_VENDOR=<dir with jspdf/ and html2canvas/ from `npm pack`> [BF_FONTS=<dir with fonts.css + files/>] [BF_OUT=<dir>] node tests/e2e.js artifact|local
const VENDOR = process.env.BF_VENDOR, FONTS = process.env.BF_FONTS || '', OUT = process.env.BF_OUT || path.join(require('os').tmpdir(), 'bizflow-e2e');
if (!VENDOR) { console.error('set BF_VENDOR (see header comment)'); process.exit(2); }
const mode = process.argv[2] || 'artifact'; // artifact | local
const html = fs.readFileSync(path.join(__dirname, '..', 'dist', mode === 'artifact' ? 'artifact.html' : 'index.html'), 'utf8');
const jspdf = fs.readFileSync(path.join(VENDOR, 'jspdf/package/dist/jspdf.umd.min.js'));
const h2c = fs.readFileSync(path.join(VENDOR, 'html2canvas/package/dist/html2canvas.min.js'));
const results = []; let fails = 0;
function ok(name, cond, extra) { results.push((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : ' :: ' + (extra || ''))); if (!cond) fails++; }
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'th-TH', timezoneId: 'Asia/Bangkok' });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push('pageerror: ' + e.message)); page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const saved = []; await page.exposeFunction('__save', (n, len) => saved.push([n, len]));
  const store = {}; // mock cloud db
  await page.exposeFunction('__dbget', p => store[p] === undefined ? null : store[p]);
  await page.exposeFunction('__dbset', (p, v) => { store[p] = v; });
  await page.exposeFunction('__dbdel', p => { delete store[p]; });
  await page.exposeFunction('__dblist', p => Object.keys(store).filter(k => k.startsWith(p + '/') && !k.slice(p.length + 1).includes('/')).map(k => [k.slice(p.length + 1), store[k]]));
  await page.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith('about:') || u.startsWith('data:')) return route.continue();
    if (u.includes('jspdf.umd.min.js')) return route.fulfill({ contentType: 'application/javascript', body: jspdf });
    if (u.includes('html2canvas.min.js')) return route.fulfill({ contentType: 'application/javascript', body: h2c });
    if (u === 'https://app.test/') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
    if (u.startsWith('https://fonts.googleapis.com/')) return route.fulfill({ contentType: 'text/css', body: FONTS ? fs.readFileSync(path.join(FONTS, 'fonts.css')) : '' });
    if (u.startsWith('https://fonts.gstatic.com/')) { const f = path.join(FONTS || '/nonexistent', 'files', u.replace('https://fonts.gstatic.com/', '').replace(/\//g, '_')); return fs.existsSync(f) ? route.fulfill({ contentType: 'font/woff2', body: fs.readFileSync(f) }) : route.abort(); }
    return route.abort();
  });
  if (mode === 'artifact') await page.addInitScript(() => {
    window.__downloads = [];
    function doc(path) { return { async get() { const v = await window.__dbget(path); return { exists: v !== null, data: () => v, id: path.split('/').pop() }; }, async set(o) { await window.__dbset(path, JSON.parse(JSON.stringify(o))); }, async delete() { await window.__dbdel(path); } }; }
    window.claude = { use: async (n) => {
      if (n === 'db') return { doc, collection: (p) => ({ async get() { const rows = await window.__dblist(p); return { docs: rows.map(([id, v]) => ({ id, exists: true, data: () => v })) }; } }) };
      if (n === 'downloads') return { async save(o) { const d = o.data; let size = 0, head = ''; if (d instanceof Blob) { size = d.size; head = new TextDecoder().decode(new Uint8Array(await d.slice(0, 8).arrayBuffer())); window.__downloads.push({ filename: o.filename, size, head, blob: d }); } else { window.__downloads.push({ filename: o.filename, size: String(d).length, head: String(d).slice(0, 8), text: String(d) }); } } };
      return null; } };
  });
  if (mode !== 'artifact') await page.addInitScript(() => {
    window.__downloads = []; const oc = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (this.download) { const fn = this.download, href = this.href; fetch(href).then(r => r.blob()).then(async b => { const head = new TextDecoder().decode(new Uint8Array(await b.slice(0, 8).arrayBuffer())); const text = /json|csv|text/.test(b.type) ? new TextDecoder('utf-8', { ignoreBOM: true }).decode(await b.arrayBuffer()) : undefined; window.__downloads.push({ filename: fn, size: b.size, head, blob: b, text }); }); return; } return oc.call(this); };
  });
  await page.goto('https://app.test/');
  await page.waitForFunction(() => window.__bfReady === true, null, { timeout: 20000 });
  const shot = async n => page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: false });
  fs.mkdirSync(path.join(OUT), { recursive: true });
  const tap = async (sel, o) => { await page.locator(sel).first().click(o); };
  const toastText = async () => (await page.locator('.toast').allInnerTexts()).join(' | ');

  // 1. first run → setup screen
  ok('first run goes to setup', page.url().endsWith('#setup'), page.url());
  await shot('01-setup-empty');
  await page.fill('#s-th', 'บริษัท ทดสอบ เมดิคอล จำกัด'); await page.fill('#s-addr', '99/9 ถนนทดสอบ ตำบลหมากแข้ง อำเภอเมือง จังหวัดอุดรธานี 41000');
  await page.fill('#s-tax', '0105559999996'); await page.fill('#s-tel', '042-000000'); await page.fill('#s-bank', 'ธนาคารทดสอบ สาขาอุดรธานี ชื่อบัญชี บจก.ทดสอบ เลขที่ 123-4-56789-0');
  await page.fill('#s-sg', 'นายทดสอบ ใจดี'); await page.fill('#s-sgt', 'กรรมการผู้จัดการ');
  await tap('[data-act=setup-save]'); await page.waitForTimeout(300);
  ok('setup saved → jobs', page.url().endsWith('#jobs'), page.url() + ' toast=' + await toastText());

  // 2. customer (gov, WHT 1%)
  await page.goto('https://app.test/#customers'); await page.waitForTimeout(100);
  await tap('a[href="#cust-new"]'); await page.waitForSelector('#c-name');
  await page.fill('#c-name', 'โรงพยาบาลทดสอบ'); await page.fill('#c-tax', '0994000123451'); await page.fill('#c-addr', '1 ถนนราชการ อำเภอเมือง จังหวัดอุดรธานี 41000'); await page.fill('#c-cd', '30');
  await page.check('#c-wht'); await tap('[data-act=cust-save]'); await page.waitForTimeout(300);
  ok('customer saved', await page.locator('text=โรงพยาบาลทดสอบ').count() > 0, await toastText());
  // bad TIN rejected
  await tap('a[href="#cust-new"]'); await page.waitForSelector('#c-name'); await page.fill('#c-name', 'ผิด'); await page.fill('#c-tax', '1234567890123'); await tap('[data-act=cust-save]'); await page.waitForTimeout(200);
  ok('bad TIN rejected', /ไม่ถูกต้อง/.test(await toastText()), await toastText()); await page.goto('https://app.test/#customers');

  // 3. new job with QT
  await page.goto('https://app.test/#new'); await page.waitForSelector('#n-cust');
  await page.selectOption('#n-cust', { label: 'โรงพยาบาลทดสอบ' }); await page.fill('#n-po', 'PO-0123/2569'); await tap('[data-act=job-create]'); await page.waitForSelector('.item');
  ok('job created → QT draft editor', page.url().includes('#doc-'), page.url());
  await page.fill('.i-name', 'ถุงมือยางทางการแพทย์ (กล่อง)'); await page.fill('.i-qty', '100'); await page.fill('.i-unit', 'กล่อง'); await page.fill('.i-price', '125.50');
  await tap('[data-act=ed-add]'); const items = page.locator('.item'); await items.nth(1).locator('.i-name').fill('หน้ากากอนามัย'); await items.nth(1).locator('.i-qty').fill('50'); await items.nth(1).locator('.i-price').fill('45');
  await page.waitForTimeout(100);
  const tot = await page.locator('#e-tot').innerText(); ok('live totals exact (14,800.00 + VAT 1,036.00 = 15,836.00)', /14,800\.00/.test(tot) && /1,036\.00/.test(tot) && /15,836\.00/.test(tot), tot);
  await shot('02-qt-editor');
  await tap('[data-act=ed-save]'); await page.waitForTimeout(200);
  await tap('[data-act=ed-preview]'); await page.waitForSelector('#modal .sheet'); await shot('03-qt-preview'); await tap('#modal [data-x=no]');
  await tap('[data-act=ed-issue]'); await page.waitForSelector('.pv'); ok('QT issued with number', /QT-\d{4}-0001/.test(await page.locator('.top h1').innerText()), await page.locator('.top h1').innerText() + ' ' + await toastText());
  await shot('04-qt-viewer');
  // PDF
  await tap('[data-act=doc-pdf]'); await page.waitForFunction(() => window.__downloads.length > 0, null, { timeout: 40000 }).catch(() => { });
  const dl = await page.evaluate(() => window.__downloads.map(d => ({ filename: d.filename, size: d.size, head: d.head })));
  ok('QT PDF delivered', dl.length === 1 && dl[0].head.startsWith('%PDF') && dl[0].size > 20000, JSON.stringify(dl) + ' ' + await toastText());
  if (dl.length) { const b64 = await page.evaluate(async () => { const b = window.__downloads[0].blob; const buf = new Uint8Array(await b.arrayBuffer()); let s = ''; buf.forEach(x => s += String.fromCharCode(x)); return btoa(s); }); fs.writeFileSync(path.join(OUT, 'qt.pdf'), Buffer.from(b64, 'base64')); }

  // 4. INV from QT
  await page.goBack().catch(() => { });
  await page.goto('https://app.test/#jobs'); await page.waitForTimeout(200); await tap('.job.card'); await page.waitForSelector('[data-act=inv-from-qt]');
  await shot('05-job-after-qt');
  await tap('[data-act=inv-from-qt]'); await page.waitForSelector('.item'); ok('INV draft copies items', await page.locator('.item').count() === 2);
  await page.fill('#e-deliveryDate', '2026-12-01'); // mismatch with today → confirm modal
  await page.fill('#e-remark', 'x').catch(() => { });
  await tap('[data-act=ed-issue]'); await page.waitForSelector('#modal'); ok('date mismatch asks to confirm', /ไม่ตรงกับวันส่งมอบ/.test(await page.locator('#modal').innerText()));
  await tap('#modal [data-x=ok]'); await page.waitForSelector('.pv'); const invNo = await page.locator('.top h1').innerText(); ok('INV issued', /INV-\d{4}-0001/.test(invNo), invNo + ' ' + await toastText());
  await shot('06-inv-viewer');

  // 5. payment 1: partial 50% with WHT
  await tap('[data-act=go][data-v^=pay-]'); await page.waitForSelector('#p-settled');
  await tap('[data-act=p-mode][data-v=part]'); await page.fill('#p-settled', '8000'); await page.waitForTimeout(100);
  const wht1 = await page.inputValue('#p-wht'), recv1 = await page.locator('#p-recv').innerText(); ok('WHT suggested on partial', /^\d+\.\d\d$/.test(wht1) && parseFloat(wht1) > 0, wht1 + ' recv=' + recv1);
  await shot('07-pay-form'); await tap('[data-act=pay-save]'); await page.waitForSelector('.pv'); const rc1 = await page.locator('.top h1').innerText(); ok('RC #1 issued', /RC-\d{4}-0001/.test(rc1), rc1 + ' ' + await toastText());
  await shot('08-rc-viewer');
  // payment 2: remainder (last instalment)
  await page.goto('https://app.test/#jobs'); await tap('.job.card'); await page.waitForSelector('[data-act=go][data-v^=pay-]'); const bar = await page.locator('.bar-in').innerText(); ok('bar shows remaining', /คงเหลือ/.test(bar), bar);
  await tap('[data-act=go][data-v^=pay-]'); await page.waitForSelector('#p-settled'); const wht2 = await page.inputValue('#p-wht'); await tap('[data-act=pay-save]'); await page.waitForSelector('.pv'); const rc2 = await page.locator('.top h1').innerText(); ok('RC #2 issued', /RC-\d{4}-0002/.test(rc2), rc2 + ' ' + await toastText());
  const totWht = (parseFloat(wht1) + parseFloat(wht2)).toFixed(2);
  ok('total WHT across 2 instalments = 1% of 14,800.00 = 148.00', totWht === '148.00', totWht);
  await page.goto('https://app.test/#jobs'); await page.waitForTimeout(200); const card = await page.locator('.job.card').first().innerText(); ok('job closed (paid)', /ปิดงาน/.test(card), card); await shot('09-jobs-done');

  // 6. reports + CSV
  for (const r of ['ar', 'rc', 'tax']) { await page.goto('https://app.test/#rep-' + r); await page.waitForSelector('table.rep'); await shot('10-rep-' + r); }
  await tap('[data-act=rep-csv]'); await page.waitForFunction(() => window.__downloads.length > 1, null, { timeout: 5000 }).catch(() => { });
  const csv = await page.evaluate(() => { const d = window.__downloads[window.__downloads.length - 1]; return d && d.text ? d.text.slice(0, 200) : ''; }); ok('CSV delivered with BOM', csv.charCodeAt(0) === 0xFEFF && /เลขที่/.test(csv), csv);

  // 7. cancel RC → reversal; then replacement flow on a second invoice
  await page.goto('https://app.test/#jobs'); await tap('.job.card'); await page.waitForSelector('.card a[href^="#doc-"], a.job[href^="#doc-"]');
  await tap('a.job[href^="#doc-"] >> text=RC'); await page.waitForSelector('[data-act=doc-cancel]'); await tap('[data-act=doc-cancel]'); await page.waitForSelector('#ask-t'); await page.fill('#ask-t', 'สั้น'); await tap('#modal [data-x=ok]'); ok('cancel needs ≥10 chars', /อย่างน้อย 10/.test(await page.locator('#ask-n').innerText()));
  await page.fill('#ask-t', 'บันทึกจำนวนเงินผิดพลาดต้องกลับรายการ'); await tap('#modal [data-x=ok]'); await page.waitForTimeout(400); ok('RC cancelled', await page.locator('.note.bad').count() > 0, await toastText());
  await shot('11-rc-cancelled');
  // replacement on INV
  await page.goto('https://app.test/#jobs'); await tap('.job.card'); await page.waitForSelector('a.job[href^="#doc-"]');
  const invLink = await page.locator('a.job[href^="#doc-"]:has-text("INV")').first().getAttribute('href'); await page.goto('https://app.test/' + invLink); await page.waitForSelector('[data-act=doc-replace]');
  await tap('[data-act=doc-replace]'); await page.waitForSelector('#modal'); await tap('#modal [data-x=ok]'); await page.waitForSelector('#e-remark'); ok('replacement draft has locked date + remark with original no', await page.locator('#e-date[readonly]').count() === 1 && /INV-\d{4}-0001/.test(await page.inputValue('#e-remark')));
  await page.fill('#e-remark', (await page.inputValue('#e-remark')) + 'พิมพ์ที่อยู่ผิด'); await page.fill('.i-price', '130'); await tap('[data-act=ed-issue]'); await page.waitForSelector('.pv');
  const newNo = await page.locator('.top h1').innerText(); ok('replacement INV gets a NEW number', /INV-\d{4}-0002/.test(newNo), newNo + ' ' + await toastText());
  await shot('12-inv-replacement');
  await page.goto('https://app.test/' + invLink); await page.waitForSelector('.note.bad'); ok('original INV marked superseded', /ถูกแทนที่/.test(await page.locator('.note.bad').innerText()));

  // 8. backup export / import roundtrip
  await page.goto('https://app.test/#setup'); await page.waitForSelector('[data-act=backup-export]'); await tap('[data-act=backup-export]'); await page.waitForFunction(() => window.__downloads.some(d => /backup/.test(d.filename)), null, { timeout: 5000 }).catch(() => { });
  const bk = await page.evaluate(() => { const d = window.__downloads.find(d => /backup/.test(d.filename)); return d ? d.text : ''; }); ok('backup JSON exported', bk.length > 2000 && JSON.parse(bk).app === 'bizflow-lite', String(bk.length));
  fs.writeFileSync(path.join(OUT, 'backup.json'), bk);
  await shot('13-setup');
  const tampered = bk.replace('"คงเหลือ"', '"คงเหลือ"'); // placeholder no-op
  const j = JSON.parse(bk); j.data.audit[2].next = 'HACK'; const bad = JSON.stringify(j);
  const imp = await page.evaluate(async t => { try { await BF.importJSON(t); return 'accepted'; } catch (e) { return e.message; } }, bad); ok('tampered backup rejected', /ถูกแก้ไข/.test(imp), imp);
  const imp2 = await page.evaluate(async t => { try { await BF.importJSON(t); return 'accepted'; } catch (e) { return e.message; } }, bk); ok('good backup accepted', imp2 === 'accepted', imp2);
  const au = await page.evaluate(() => BF.verifyAudit()); ok('audit chain verifies', au.ok === true, JSON.stringify(au));

  // 9. persistence: reload → data still there (cloud in artifact mode, localStorage otherwise)
  const storeKeys = Object.keys(store).length; if (mode === 'artifact') ok('cloud docs written (' + storeKeys + ' keys)', storeKeys > 5);
  await page.reload(); await page.waitForFunction(() => window.__bfReady === true); await page.goto('https://app.test/#jobs'); await page.waitForTimeout(300); ok('data survives reload', await page.locator('.job.card').count() >= 1);
  // 9b. long invoice → multi-page PDF
  await page.goto('https://app.test/#jobs'); await page.waitForTimeout(100);
  const big = await page.evaluate(async () => { const cs = BF.getS().customers[0]; const j = BF.newJob(cs.id, 'PO-BIG'); const d = BF.newDraft('INV', j.id, null); d.items = Array.from({ length: 28 }, (_, i) => ({ name: 'รายการทดสอบที่ ' + (i + 1) + (i % 5 === 0 ? ' ชื่อยาวมากเพื่อทดสอบการตัดบรรทัดในช่องรายการของใบกำกับภาษีฉบับนี้ ให้ยาวเกินหนึ่งบรรทัดแน่นอน' : ''), unit: 'ชิ้น', qty: String(i + 1), price: String(10 + i * 3.5), discType: 'NONE', discVal: '', tax: 'VAT' })); await BF.saveDraft(d); const x = await BF.issue(d.id, { confirmDate: true }); const sheets = BF.docs.render(x, 'BOTH'); const pdf = await BF.docs.makePdf(sheets); const buf = new Uint8Array(await pdf.arrayBuffer()); let b = ''; buf.forEach(c => b += String.fromCharCode(c)); return { no: x.no, sheets: sheets.length, grand: x.calc.grand, b64: btoa(b) }; });
  fs.writeFileSync(path.join(OUT, 'big.pdf'), Buffer.from(big.b64, 'base64')); const pages = (fs.readFileSync(path.join(OUT, 'big.pdf'), 'latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  ok('28-item INV paginates (orig+copy) and PDF page count = sheet count', big.sheets >= 4 && big.sheets % 2 === 0 && pages === big.sheets, JSON.stringify({ sheets: big.sheets, pages, no: big.no }));
  // zoom preview
  await page.goto('https://app.test/#jobs'); await tap('.job.card >> nth=0'); await page.waitForSelector('a.job[href^="#doc-"]'); await tap('a.job[href^="#doc-"] >> nth=0'); await page.waitForSelector('.pv'); await tap('.pv'); await page.waitForSelector('.zoomwrap'); await shot('15-zoom'); ok('tap preview opens zoom', await page.locator('.zoomwrap .sheet').count() >= 1); await tap('#modal [data-x=no]');
  // 10. dark-mode screenshot + narrow-phone overflow check
  await page.emulateMedia({ colorScheme: 'dark' }); await shot('14-dark-jobs');
  for (const h of ['jobs', 'customers', 'new', 'reports', 'setup']) { await page.goto('https://app.test/#' + h); await page.waitForTimeout(150); const ov = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); ok('no horizontal overflow on #' + h, ov <= 1, 'overflow ' + ov); }
  ok('no page/console errors', errors.length === 0, errors.slice(0, 5).join(' || '));
  console.log(results.join('\n')); console.log(fails ? '\nFAILED: ' + fails : '\nALL PASSED (' + results.filter(r => r.startsWith('PASS')).length + ')');
  await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error('CRASH', e); process.exit(2); });
