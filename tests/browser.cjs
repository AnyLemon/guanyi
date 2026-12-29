// 运行前安装 Playwright 及其 Chromium，或设置环境变量使用已有工具。
const {chromium} = require(process.env.PW_MODULE || 'playwright');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const fs = require('node:fs');

(async() => {
  const url = pathToFileURL(path.resolve(__dirname,'..',process.argv[2] || 'dist/index.html')).href;
  const screenshots = process.env.GUANYI_SCREENSHOTS === '1';
  const dir = path.resolve(__dirname,'../test-results');
  if (screenshots) fs.mkdirSync(dir,{recursive:true});
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_BIN || undefined});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN'});
    const errors = [];
    page.setDefaultTimeout(4500);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',msg=>{if (msg.type() === 'error') errors.push(msg.text());});
    page.on('request',r=>{if(/^https?:/i.test(r.url()))errors.push('联网请求 '+r.url());});
    const shot = async name => {
      if (!screenshots) return;
      await page.mouse.move(0,0);
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      await page.screenshot({path:path.join(dir,name+'.png')});
    };
    const act = (name)=>page.locator('[data-action="'+name+'"]').first().click();
    const go = async name => {await page.locator('header a[href="#'+name+'"]:not(.brand)').click();await page.waitForSelector('[data-page="'+name+'"]');};
    const check = async label=>{
      const width = await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);
      assert.ok(width[0] <= width[1],label+' 页面溢出 '+width);
    };
    const manual = async digits =>{
      await act('manual');
      await page.fill('#digits',digits);await page.click('dialog [type=submit]');
    };
    await page.goto(url);
    await page.waitForSelector('.toss');await shot('desktop');
    await page.fill('#question','<img src=x>我的私人测试问题 & "是否"');
    await manual('97777');await page.waitForSelector('#error:not(:empty)');
    await act('sample');await page.click('dialog [type=submit]');
    await page.waitForSelector('.reading');
    assert.equal(await page.locator('.asked').textContent(),'<img src=x>我的私人测试问题 & "是否"');
    assert.deepEqual(await page.locator('.diagram h2').allTextContents(),['乾为天','天风姤']);
    assert.equal(await page.locator('.moving').count(),1);
    assert.match(await page.locator('.reading').nth(1).textContent(),/潜龙勿用/);
    await act('save');
    const store = await page.evaluate(()=>({...localStorage}));
    assert.equal(Object.keys(store).length,1);
    assert.deepEqual(Object.keys(JSON.parse(store['guanyi.records.v1'])[0]).sort(),['code','date']);
    await go('records');await act('open');await act('recall');await page.waitForSelector('.pair');
    assert.equal(await page.locator('.asked').count(),0);
    await go('records');await act('remove');await act('confirm-remove');await page.waitForSelector('.empty');
    await go('library');await page.fill('#search','潜龙勿用');
    assert.equal(await page.locator('.index a').count(),1);
    await page.locator('.index a').first().click();await page.waitForSelector('.line-block');
    assert.equal(await page.locator('.line-block').count(),7);
    await go('guide');await page.waitForSelector('.guide');
    await act('walk');await act('recall');await page.waitForSelector('.pair');
    await shot('reading');
    await act('reset');await act('confirm-reset');await page.waitForSelector('.toss');
    await act('toss');await page.waitForSelector('.stage.done');
    assert.equal(await page.locator('.stage.done').count(),1);
    await page.emulateMedia({reducedMotion:'reduce'});
    for(let i=2;i<=6;i++){await act('toss');if(i<6)await page.waitForSelector('.stage.done:nth-child('+i+')');}
    await page.waitForSelector('.pair');
    assert.equal(await page.locator('.audit tbody tr').count(),6);
    await act('reset');await act('confirm-reset');await page.waitForSelector('.toss');
    for(const [width,height] of [[1280,720],[768,1024],[320,640],[375,667],[390,844]]){
      await page.setViewportSize({width,height});
      await check(width);
      if(width===390)await shot('mobile');
      if(width===1280)await shot('laptop');
      if(width===768)await shot('tablet');
    }
    await manual('７８９６９８');await page.waitForSelector('.pair');
    assert.deepEqual(await page.locator('.diagram h2').allTextContents(),['水火既济','震为雷']);
    assert.equal(await page.locator('.moving').count(),3);
    await check('手机解读');await shot('mobile-reading');
    await page.click('.audit summary');await act('edit');await page.fill('#digits','888888');
    await page.click('dialog [type=submit]');
    assert.equal(await page.locator('.diagram').count(),1);
    await page.click('.audit summary');await act('edit');await page.fill('#digits','999999');
    await page.click('dialog [type=submit]');
    assert.match(await page.locator('.reading').nth(1).textContent(),/用九/);
    await go('library');await page.fill('#search','');await check('手机卦库');
    assert.equal(await page.locator('.index a').count(),64);
    await page.click('[data-value="下经"]');assert.equal(await page.locator('.index a').count(),34);
    await shot('mobile-library');
    await page.fill('#search','六二');await shot('mobile-search');
    await page.fill('#search','晋卦卦辞');await page.press('#search','Enter');
    await page.waitForSelector('.matched-passage');await shot('mobile-meaning');
    await page.click('.reader-nav a');await page.waitForSelector('#search');
    await page.click('.trigrams [data-action="clear"]');
    await page.setViewportSize({width:320,height:640});
    for (const hash of ['library','guide','records','book/62','result']){
      await page.goto(url+'#'+hash);await page.waitForSelector('[data-page="'+hash.split('/')[0]+'"]');await check('窄屏'+hash);
    }
    await act('reset');await act('confirm-reset');await page.waitForSelector('.toss');
    await act('quick');await page.waitForSelector('.pair');
    assert.deepEqual(errors,[]);
    console.log('通过：手录、错误提示、六次掷币、一键、卦库、示例、卦记存删、问题隔离、移动端和离线检查。');
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
