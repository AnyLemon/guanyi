'use strict';
// 使用临时 Chromium 上下文和本机子目录，共用同一来源的卦记，不碰用户的浏览器。
const assert = require('node:assert/strict');
const {createServer} = require('node:http');
const {readdirSync, readFileSync} = require('node:fs');
const {resolve, extname} = require('node:path');
const {chromium} = require(process.env.PW_MODULE || 'playwright');
const site = resolve(__dirname, '..', process.argv[2] || 'dist');
const prefix = '/qa/guanyi/';
const types = {'.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript',
  '.png':'image/png','.webmanifest':'application/manifest+json','.webp':'image/webp', '.svg':'image/svg+xml', '.txt':'text/plain'};
const files = new Map(readdirSync(site).filter(name => types[extname(name)])
  .map(name => [prefix + name, readFileSync(resolve(site, name))]));
const server = createServer((req, res) => {
  const url = req.url === prefix ? prefix + 'index.html' : req.url;
  if (!files.has(url)) return res.writeHead(404).end();
  res.writeHead(200, {'Content-Type':types[extname(url)]}).end(files.get(url));
});
const key = 'guanyi.records.v1';
const code = '977777';
const question = '跨页验证问题只在本页可见';
const action = (page, name) => page.locator('[data-action="' + name + '"]').first().click();
const readRows = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
const lengthIs = (page, n) => page.waitForFunction(count =>
  document.querySelectorAll('#history-list .record').length === count, n, {polling:30});
const saved = (page, expected) => page.waitForFunction(value => {
  const controls = [...document.querySelectorAll('.result .record-action')];
  return controls.length===2 && controls.every(b=>!b.disabled && b.dataset.action===(value?'note':'save')) &&
    (!value || (controls[0].dataset.value && controls[0].dataset.value===controls[1].dataset.value));
}, expected, {polling:30});

async function restore(page, data) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), action(page,'import')]);
  await chooser.setFiles({name:'观易-卦记备份.json', mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(data))});
  await page.click('#apply-json');
}

async function exportBackup(page) {
  const [file] = await Promise.all([page.waitForEvent('download'), action(page,'export')]);
  const chunks = [];
  for await (const part of await file.createReadStream()) chunks.push(part);
  const text = Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/, '');
  assert.ok(!text.includes(question));
  return JSON.parse(text);
}

async function test(browser, url) {
  const context = await browser.newContext({locale:'zh-CN', reducedMotion:'reduce', acceptDownloads:true});
  context.setDefaultTimeout(6000);
  const issues = [];
  await context.route(/^https?:/i, route => {
    if (route.request().url().startsWith(url)) return route.continue();
    issues.push('非测试目录请求 ' + route.request().url());
    return route.abort();
  });
  context.on('response', res => { if (res.status() >= 400) issues.push(res.url()); });
  async function tab(hash, blocked = false) {
    const page = await context.newPage();
    page.on('pageerror', error => issues.push(error.message));
    if (blocked) await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {get() {
        throw new DOMException('测试禁用本机存储', 'SecurityError');
      }});
    });
    await page.goto(url + hash);
    return page;
  }
  async function readWithoutStorage(page, expected) {
    await page.locator('#history-list').filter({hasText:expected}).waitFor();
    await page.locator('#cast-link').click();
    await action(page, 'walk');
    await page.locator('.pair').waitFor();
    assert.deepEqual(await page.locator('.diagram h2').allTextContents(), ['乾为天','天风姤']);
  }
  try {
    const history = await tab('#records');
    await history.locator('#history-list .empty').waitFor();
    const result = await tab('#cast');
    await result.fill('#question', question);
    await action(result, 'manual');
    await result.fill('#digits', code);
    await result.click('#manual-form [type=submit]');
    await saved(result, false);
    await action(result, 'save');
    await saved(result, true);
    await lengthIs(history, 1);
    const [first] = await readRows(history);
    assert.deepEqual(first, {code, date:first.date});
    assert.deepEqual(await exportBackup(history), [first]);

    // Two editors open the same snapshot. A stale update or deletion must not erase the other draft.
    const editor=await tab('#records');
    await action(history,'note');await action(editor,'note');
    await history.fill('[name=idea]','草稿甲');
    await editor.fill('[name=idea]','更新乙');
    await editor.click('#reflection-form .primary');
    await history.click('#reflection-form .primary');
    await history.locator('#note-error').filter({hasText:/其他页面/}).waitFor();
    assert.equal(await history.inputValue('[name=idea]'),'草稿甲');
    await history.click('.dismiss');await history.click('#discard');
    await action(history,'remove');
    await action(editor,'note');
    assert.equal(await editor.inputValue('[name=idea]'),'更新乙');
    await editor.fill('[name=review]','最新进度');
    await editor.click('#reflection-form .primary');
    await action(history,'confirm-remove');
    await history.locator('#notice').filter({hasText:/取消删除/}).waitFor();
    await lengthIs(history,1);
    await editor.close();
    await action(result,'redraw');await result.click('#done-draw');
    await saved(result,true);
    await result.click('.audit summary');await action(result,'edit');await result.click('#manual-form [type=submit]');
    await saved(result,true);
    // 同一条卦记在另一个标签被打开，删除后两处解读都能重新保存。
    const recalled = await tab('#records');
    await action(recalled, 'open');
    await saved(recalled, true);
    await action(history, 'remove');
    await action(history, 'confirm-remove');
    await lengthIs(history, 0);
    await saved(result, false);
    await saved(recalled, false);
    assert.equal(await result.locator('.asked').textContent(), question);
    assert.equal(await recalled.locator('.asked').count(), 0);
    await recalled.close();

    // 导入更早的同码记录，只删除本次记录，旧记录仍保留。
    await result.locator('[data-action="save"]').last().click();
    await saved(result, true);
    await lengthIs(history, 1);
    const [current] = await readRows(history);
    const old = {date:current.date - 60000, code};
    await restore(history, [old]);
    await lengthIs(history, 2);
    await saved(result, true);
    await history.locator('[data-action="remove"][data-value="' + current.date + '-' + code + '"]').click();
    await action(history, 'confirm-remove');
    await lengthIs(history, 1);
    await saved(result, false);
    assert.deepEqual(await readRows(history), [old]);
    await action(result, 'save');
    await saved(result, true);
    await lengthIs(history, 2);
    assert.deepEqual((await exportBackup(history)).map(row => row.code), [code, code]);

    // 权限被拒绝与损坏是两类错误。只在本测试的临时上下文内模拟与恢复。
    await readWithoutStorage(await tab('#records', true), /存储权限/);
    const damaged = '{"unfinished":';
    await result.evaluate(([k, value]) => localStorage.setItem(k, value), [key, damaged]);
    await history.locator('#history-list').filter({hasText:/格式异常/}).waitFor();
    await readWithoutStorage(await tab('#records'), /格式异常/);
    assert.equal(await history.evaluate(k => localStorage.getItem(k), key), damaged);
    await result.evaluate(() => localStorage.clear());
    await history.locator('#history-list .empty').waitFor();
    await restore(history, [{...first, question, note:'旧版附加数据应忽略'}]);
    await lengthIs(history, 1);
    assert.deepEqual(await readRows(history), [first]);
    assert.deepEqual(await exportBackup(history), [first]);
    await history.reload();
    await action(history, 'open');
    await saved(history, true);
    assert.equal(await history.locator('.asked').count(), 0);
    assert.deepEqual(issues, []);
  } finally {
    await context.close();
  }
}

(async () => {
  await new Promise((ok, reject) => server.once('error', reject).listen(0, '127.0.0.1', ok));
  try {
    const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_BIN || undefined});
    try {
      await test(browser, 'http://127.0.0.1:' + server.address().port + prefix);
      console.log('卦记通过跨标签存删、同码记录辨别、存储拒绝与损坏、旧版备份恢复和隐私检查。');
    } finally { await browser.close(); }
  } finally { server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
