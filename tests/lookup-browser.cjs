'use strict';
// 只打开本地页面，网络请求会被拦截并计为失败。可以传入单文件离线版路径。
const {chromium} = require(process.env.PW_MODULE || 'playwright');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const file = process.argv[2] || 'dist/index.html';

(async () => {
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_BIN || undefined});
  try {
    const page = await browser.newPage({
      viewport:{width:1280,height:800}, locale:'zh-CN', reducedMotion:'reduce', offline:true
    });
    page.setDefaultTimeout(5000);
    const issues = [];
    page.on('pageerror', err => issues.push(err.message));
    page.on('console', msg => { if (msg.type() === 'error') issues.push(msg.text()); });
    await page.route(/^https?:/i, route => {
      issues.push('外部请求 ' + route.request().url());
      return route.abort();
    });
    const el = selector => page.locator(selector);
    const search = el('#search');
    const cards = el('#grid a');
    const settle = () => page.evaluate(() => new Promise(resolve => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    }));
    const scrollY = () => page.evaluate(() => window.scrollY);
    async function checkWidth(stage) {
      const dims = await page.evaluate(() => [document.documentElement.scrollWidth,innerWidth]);
      assert.ok(dims[0] <= dims[1],stage+' 横向溢出 '+dims);
    }
    async function checkTarget(node, phrase, query) {
      assert.ok((await node.textContent()).includes(phrase),query+' 未定位到匹配原文');
      const bounds = await node.evaluate(target => {
        const rect = target.getBoundingClientRect();
        const quote = (target.querySelector('.classics p') || target).getBoundingClientRect();
        // 验证读者实际看到的区域，不能只看滚动量，吸顶工具栏也可能遮住首行。
        const front = document.elementFromPoint(rect.left+rect.width/2,rect.top+3);
        return {top:rect.top, bottom:quote.bottom, height:innerHeight, clear:target.contains(front)};
      });
      assert.ok(bounds.clear && bounds.top >= -0.5 && bounds.bottom <= bounds.height + 0.5,
        query+' 经文被遮住或不在视口内 '+JSON.stringify(bounds));
      await checkWidth(query+' 阅读页');
    }
    async function lookup(query,id,i,phrase,{multi=false,enter=false,back=false,large=false}={}) {
      await search.fill(query);
      await settle();
      assert.equal(await cards.count(),multi ? 32 : 1,query+' 命中数');
      if (multi) {
        await search.press('Enter');
        await settle();
        assert.equal(new URL(page.url()).hash,'#library','多条结果不应直接打开第一条');
      }
      const hash = '#book/'+id+'/'+i;
      const card = el('#grid a[href="'+hash+'"]');
      const hit = card.locator('.hit-text');
      await hit.waitFor();
      assert.ok((await hit.textContent()).includes(phrase),query+' 搜索卡片没有原文');
      await checkWidth(query+' 卦库');
      if (multi) await card.evaluate(node => node.scrollIntoView({block:'center'}));
      else if (!enter) await card.scrollIntoViewIfNeeded();
      await settle();
      const y = await scrollY();
      if (multi) assert.ok(y > 0,'多条结果须覆盖已向下滚动的场景');
      if (enter) await search.press('Enter');
      else await card.click();
      const target = el('body[data-page="book"] '+(i === -1 ? '#base' : '#line-'+i));
      await target.waitFor();
      await settle();
      assert.equal(new URL(page.url()).hash,hash,query+' 跳转地址');
      await checkTarget(target,phrase,query);
      if (large) {
        const fontSize = () => el('.classics p').first().evaluate(p => parseFloat(getComputedStyle(p).fontSize));
        const previous = await fontSize();
        await el('[data-action="font"]').first().click();
        await settle();
        assert.ok((await fontSize()) > previous,'切换大字后原文字号未变大');
        await checkTarget(target,phrase,'320px 大字 · '+query);
      }
      if (back) await page.goBack();
      else await el('main a[href="#library"]').first().click();
      await search.waitFor();
      await settle();
      assert.equal(await search.inputValue(),query,query+' 返回后丢失检索词');
      assert.equal(await cards.count(),multi ? 32 : 1,query+' 返回后检索结果变化');
      assert.ok(Math.abs((await scrollY())-y) <= 2,query+' 返回后滚动位置丢失');
      await checkWidth(query+' 返回卦库');
    }

    await page.goto(pathToFileURL(path.resolve(__dirname,'..',file)).href);
    await el('nav a[href="#library"]').click();
    await search.waitFor();
    await lookup('乾卦初九',1,0,'潜龙勿用');
    await lookup('六二',53,1,'鸿渐于磐',{multi:true,back:true});
    await lookup('第1卦第2爻',1,1,'见龙在田',{enter:true});
    await el('[data-action="filter"][data-value="下经"]').click();
    await el('#upper').selectOption('离');
    await el('#lower').selectOption('坤');
    await lookup('晉卦卦辭',35,-1,'康侯用锡马');
    assert.equal(await el('[data-action="filter"][aria-pressed="true"]').textContent(),'下经');
    assert.equal(await el('#upper').inputValue(),'离');
    assert.equal(await el('#lower').inputValue(),'坤');
    await el('.trigrams [data-action="clear"]').click();
    await lookup('潜龙勿用',1,0,'潜龙勿用',{enter:true,back:true});
    await page.setViewportSize({width:320,height:690});
    await lookup('乾用九',1,6,'见群龙无首',{large:true});
    await lookup('六二',53,1,'鸿渐于磐',{multi:true});
    await lookup('晉卦卦辭',35,-1,'康侯用锡马',{enter:true});
    assert.deepEqual(issues,[]);
    console.log(file+' 通过卦库原文检索、精准定位、回车、筛选与滚动恢复、320px 大字阅读检查。');
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode=1; });
