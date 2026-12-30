'use strict';
// 本机回归测试。下载内容在临时浏览器上下文中读取，不改动项目和个人卦记。
const {chromium} = require(process.env.PW_MODULE || 'playwright');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const file = process.argv[2] || 'dist/index.html';

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_BIN || undefined });
  try {
    const page = await browser.newPage({
      viewport: {width: 390, height: 844}, locale: 'zh-CN', reducedMotion: 'reduce', acceptDownloads: true
    });
    page.setDefaultTimeout(5000);
    const issues = [];
    page.on('pageerror', error => issues.push(error.message));
    page.on('console', msg => { if (msg.type() === 'error') issues.push(msg.text()); });
    await page.route(/^https?:/i, route => {
      issues.push('不应访问外站 ' + route.request().url());
      return route.abort();
    });
    const el = selector => page.locator(selector);
    const button = (name, value) => el('[data-action="' + name + '"]' +
      (value === undefined ? '' : '[data-value="' + value + '"]')).first();
    const click = (name, value) => button(name, value).click();
    const navigate = async name => {
      await el('header a[href="#' + name + '"]:not(.brand)').click();
      await el('body[data-page="' + name + '"]').waitFor();
    };
    const checkWidth = async name => {
      const widths = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      assert.ok(widths[0] <= widths[1], name + '出现横向滚动 ' + widths);
    };
    async function download(action, extension) {
      const [item] = await Promise.all([page.waitForEvent('download'), click(action)]);
      assert.equal(path.extname(item.suggestedFilename()), extension);
      const buffers = [];
      for await (const chunk of await item.createReadStream()) buffers.push(chunk);
      return Buffer.concat(buffers).toString('utf8').replace(/^\uFEFF/, '');
    }
    async function restore(text, notice) {
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), click('import')]);
      await chooser.setFiles({name:'backup.json', mimeType:'application/json', buffer:Buffer.from(text)});
      await el('#notice').filter({hasText:notice}).waitFor();
    }

    const question = '仅本页可见的私人问题42';
    await page.goto(pathToFileURL(path.resolve(__dirname, '..', file)).href);
    await el('#question').fill(question);
    await click('manual');
    assert.ok(await button('undo').isDisabled());
    assert.match(await el('#entry-hint').textContent(), /初爻/);
    for (const digit of '789699') await click('digit', digit);
    assert.equal(await el('#digits').inputValue(), '789699');
    assert.equal(await el('.manual-keys button:disabled').count(), 4);
    await click('undo');
    assert.equal(await el('#digits').inputValue(), '78969');
    assert.match(await el('#entry-hint').textContent(), /上爻/);
    await click('digit', '8');
    assert.equal(await el('#digits').inputValue(), '789698');
    await checkWidth('手动录入');
    await el('#manual-form [type="submit"]').click();
    await el('.pair').waitFor();
    assert.equal(await el('.asked').textContent(), question);
    assert.deepEqual(await el('.diagram h2').allTextContents(), ['水火既济','震为雷']);
    assert.equal(await el('.moving').count(),3);

    // 卦图展示顺序与投掷顺序相反，检查每个动爻的目标与焦点。
    for (const [index, label] of [[4,'九五'],[3,'六四'],[2,'九三']]) {
      await click('jump', index);
      const line = el('#line-' + index);
      assert.ok((await line.locator('h3').textContent()).startsWith(label));
      assert.ok(await line.evaluate(node => {
        const box = node.getBoundingClientRect();
        return document.activeElement === node && box.top >= 0 && box.bottom <= innerHeight;
      }), label + '未定位到可见的原文');
    }
    await el('#line-2 .term[data-value="勿用"]').click();
    assert.equal(await el('dialog[open] .headword').textContent(), '勿用');
    assert.match(await el('dialog[open]').textContent(), /暂不行动/);
    await el('dialog .primary').click();
    assert.equal(await el('dialog[open]').count(), 0);

    const reflections = [await el('#reflection').textContent()];
    for (const topic of ['work','love','relation','study','family','growth','team','choice']) {
      await click('topic', topic);
      assert.equal(await el('.topics [aria-pressed="true"]').count(), 1);
      assert.equal(await button('topic',topic).getAttribute('aria-pressed'), 'true');
      reflections.push(await el('#reflection').textContent());
    }
    assert.equal(new Set(reflections).size, 9);
    assert.ok(reflections.every(text => text.trim().length > 0));
    await click('copy');
    const excerpt = await el('#excerpt').inputValue();
    assert.ok(excerpt.includes(reflections.at(-1)));
    assert.ok(!excerpt.includes(question));
    for (const phrase of ['水火既济','震为雷','九三','六四','九五','日常选择']) assert.ok(excerpt.includes(phrase));
    assert.equal(await download('download','.txt'), excerpt);
    await click('close');

    await click('save');
    await navigate('records');
    assert.equal(await el('.record').count(), 1);
    await click('note');
    await el('[name=idea]').fill('私人笔记<&>');
    await el('#reflection-form .primary').click();
    await click('note');
    assert.equal(await el('[name=idea]').inputValue(),'私人笔记<&>');
    await page.keyboard.press('Escape');
    const backup = await download('export','.json');
    assert.ok(!backup.includes(question));
    const saved = JSON.parse(backup);
    assert.equal(saved.length,1);
    assert.deepEqual(Object.keys(saved[0]).sort(), ['code','date']);
    assert.equal(saved[0].code,'789698');
    assert.ok(Number.isSafeInteger(saved[0].date) && saved[0].date > 0);
    await click('remove');
    assert.ok(!backup.includes('私人笔记'));
    await click('confirm-remove');
    assert.ok(await page.evaluate(()=>!Object.keys(localStorage).some(k=>k.startsWith('guanyi.reflection.'))));
    await el('#history-list .empty').waitFor();
    assert.ok(await button('export').isDisabled());
    await restore(backup, /已导入 1 条，跳过 0 条/);
    assert.equal(await el('.record').count(),1);
    await restore(backup, /已导入 0 条，跳过 1 条/);
    await restore('[{"code":"000000","date":123}]', /第 1 条/);
    assert.deepEqual(JSON.parse(await download('export','.json')), saved);
    await page.reload();
    await el('.record').waitFor();
    assert.equal(await el('.record').count(),1);
    await el('#history-search').fill('乾');
    assert.equal(await el('.record').count(),0);
    await el('#history-search').fill('震');
    assert.equal(await el('.record').count(),1);
    await click('open');
    await el('.pair').waitFor();
    assert.equal(await el('.asked').count(),0);
    assert.deepEqual(await el('.diagram h2').allTextContents(), ['水火既济','震为雷']);

    await page.setViewportSize({width:320,height:690});
    await navigate('library');
    const titles = () => el('#grid a h2').allTextContents();
    assert.equal((await titles()).length,64);
    for (const query of ['jiji','JÌ JÌ','水火既濟']) {
      await el('#search').fill(query);
      assert.deepEqual(await titles(), ['水火既济'],query);
    }
    await el('#search').fill('');
    await el('#upper').selectOption('坎');
    assert.equal((await titles()).length,8);
    await el('#lower').selectOption('离');
    assert.deepEqual(await titles(), ['水火既济']);
    await checkWidth('卦库筛选');
    await click('filter','上经');
    assert.equal((await titles()).length,0);
    await el('#search').fill('jiji');
    await el('.trigrams [data-action="clear"]').click();
    assert.equal((await titles()).length,64);
    for (const id of ['search','upper','lower']) assert.equal(await el('#'+id).inputValue(),'');
    assert.equal(await button('filter','全部').getAttribute('aria-pressed'),'true');
    await click('settings');
    await click('palette','dark');
    assert.equal(await el('html').getAttribute('data-theme'),'dark');
    await page.keyboard.press('Escape');
    await el('a[href="#matrix"]').click();
    await el('.matrix').waitFor();
    assert.equal(await el('.matrix td a').count(),64);
    assert.equal(await el('.study .chips a').count(),64);
    await checkWidth('矩阵');
    await click('quiz');
    await el('[data-answer]').first().click();
    assert.ok(await el('#answer').textContent());
    await page.keyboard.press('Escape');
    await el('.matrix td a').first().click();
    await click('star','1/-1');
    await el('.commentary summary').click();
    await checkWidth('传文');
    await navigate('records');
    assert.equal(await el('.favorites a').count(),1);
    await page.reload();
    await navigate('cast');
    await click('draw');
    await el('[data-line="0"]').click();
    await el('[data-flip="0"]').click();
    assert.match(await el('.draw-preview').textContent(),/姤.*乾/);
    await el('#done-draw').click();
    await el('.focus-line').waitFor();
    assert.equal(await el('.relatives a').count(),3);
    await el('.relatives').evaluate(node=>node.parentElement.open=true);
    await checkWidth('互错综');
    await click('poster');
    const [png]=await Promise.all([page.waitForEvent('download'),el('#png').click()]);
    assert.match(png.suggestedFilename(),/姤\.png$/);
    assert.equal(await png.failure(),null);
    assert.deepEqual(issues,[]);
    console.log(file+' 通过：手录撤销、动爻定位、词义、情境、摘录隐私、本机备份恢复与去重、拼音和组合筛选。');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode=1; });
