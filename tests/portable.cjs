// 以 HTTP 子路径测试静态包，再断网打开本地单文件。只监听本机，浏览器退出时关闭。
'use strict';
const pw=require(process.env.PW_MODULE || 'playwright');
const {createServer}=require('node:http');
const {readFileSync,readdirSync}=require('node:fs');
const {resolve,extname}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const base=resolve(__dirname,'..');
const site=resolve(base,process.argv[2] || 'dist');
const offline=pathToFileURL(resolve(base,process.argv[3] || '观易-离线体验.html')).href;
const files=new Map(readdirSync(site).map(name=>['/guanyi/'+name,readFileSync(resolve(site,name))]));
const media={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.png':'image/png','.webmanifest':'application/manifest+json','.webp':'image/webp','.svg':'image/svg+xml','.txt':'text/plain'};
const server=createServer((req,res)=>{
  const key=req.url==='/guanyi/'?'/guanyi/index.html':req.url;
  if(!files.has(key)) return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':media[extname(key)]}).end(files.get(key));
});
async function check(browser,addr,local) {
  // Windows WebKit 会把 file: 导航本身拦下。先拦截全部网络请求，再于本地文档载入后模拟断网。
  const webkitFile = local && browser.browserType().name()==='webkit';
  const context=await browser.newContext({viewport:{width:390,height:844},locale:'zh-CN',reducedMotion:'reduce',offline:local&&!webkitFile});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('request',req=>{if (/^https?:/.test(req.url()) && (local || !req.url().startsWith(addr))) errors.push(req.url());});
  page.on('response',res=>{if (res.status()>=400) errors.push(res.url()+' '+res.status());});
  if (local) await page.route(/^https?:/i,route=>route.abort());
  page.setDefaultTimeout(6000);
  const action = (name,value)=>page.locator('[data-action="'+name+'"]'+(value===undefined ? '' : '[data-value="'+value+'"]')).first().click();
  const settled = ()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  await page.goto(addr);
  if (webkitFile) await context.setOffline(true);
  await page.waitForSelector('.toss');
  const images = await page.evaluate(async ()=>{
    const load=css=>new Promise(resolve=>{
      const img = new Image();
      img.onload = () =>resolve(img.naturalWidth);
      img.onerror = () =>resolve(0);
      img.src=css.slice(4,-1).replace(/^["']|["']$/g,'');
    });
    return Promise.all([load(getComputedStyle(document.querySelector('.coin')).backgroundImage),load(getComputedStyle(document.body,'::before').backgroundImage)]);
  });
  assert.ok(images.every(n=>n>0),'检查本机图片 '+images);
  await page.fill('#question','这是一条仅在本机测试中的问题');
  await action('manual');await page.fill('#digits','9 7 7 7 7 7');await page.click('#manual-form [type=submit]');
  await page.waitForSelector('.pair');
  assert.deepEqual(await page.locator('.diagram h2').allTextContents(),['乾为天','天风姤']);
  assert.equal(await page.locator('.meaning').count(),2);
  assert.equal(await page.locator('.example-note').count(),2);
  await action('section','changes');
  await settled();
  assert.equal(await page.evaluate(()=>document.activeElement.id),'changes');
  assert.ok(await page.locator('#changes').evaluate(el=>el.getBoundingClientRect().top>=45));
  await action('font');
  await action('topic','work');
  const note = await page.textContent('#reflection');
  await page.locator('#all summary').first().click();
  await action('section','next');
  await settled();
  const y = await page.evaluate(()=>scrollY);
  await page.evaluate(()=>{location.hash='book/35/-1'});
  await page.waitForSelector('.book .matched-passage');
  assert.match(await page.textContent('.meaning'),/马匹.*三次.*接见/);
  assert.equal(await page.locator('.topics [aria-pressed=true]').getAttribute('data-value'),'general');
  await action('topic','choice');
  await page.goBack();
  await page.waitForSelector('.result');
  await settled();
  assert.equal(await page.textContent('#reflection'),note);
  assert.equal(await page.locator('#all details[open]').count(),1);
  assert.ok(Math.abs(await page.evaluate(()=>scrollY)-y)<3,'切换回本次解读时应保留阅读位置');
  await action('copy');
  const excerpt=await page.locator('#excerpt').inputValue();
  assert.ok(excerpt.includes('卦辞大意') && excerpt.includes('生活提示') && excerpt.includes(note));
  assert.ok(!excerpt.includes('仅在本机测试中的问题'));
  await action('close');
  await page.emulateMedia({media:'print'});
  assert.equal(await page.locator('.asked').isVisible(),false);
  assert.equal(await page.locator('.pair').isVisible(),true);
  assert.equal(await page.locator('.reader-nav').isVisible(),false);
  assert.equal(await page.locator('#base .meaning').isVisible(),true);
  assert.ok(await page.locator('.pair .yin').first().evaluate(el=>parseFloat(getComputedStyle(el,'::after').borderTopWidth)>0));
  await page.emulateMedia({media:'screen'});
  await action('font');
  await action('reset'); await action('confirm-reset');await page.waitForSelector('.toss');
  await action('toss');await page.waitForSelector('.stage.done');await action('quick');
  await page.waitForSelector('.pair');
  await page.click('nav a[href="#library"]');
  await page.waitForSelector('#search');
  await page.fill('#search','shuihuojiji');
  assert.deepEqual(await page.locator('.index a h2').allTextContents(),['水火既济']);
  await page.click('nav a[href="#guide"]');
  await page.click('.dictionary summary');
  await page.fill('#word-search','锡马');
  assert.equal(await page.locator('.dictionary dt:visible').count(),1);
  assert.equal(await page.textContent('.dictionary div:not([hidden]) > dt'),'锡马');
  await action('walk');await action('recall');await page.waitForSelector('.demo');
  await action('edit');await action('slot',0);await action('digit',7);
  assert.equal(await page.inputValue('#digits'),'777777');
  await action('undo');
  assert.equal(await page.inputValue('#digits'),'977777');
  await page.fill('#digits','⑦，⑦，⑦，⑦，⑦，⑦');
  await page.click('#manual-form [type=submit]');
  await page.waitForSelector('.summary');
  assert.match(await page.textContent('.summary'),/静卦/);
  await action('section','all');
  assert.equal(await page.locator('#all details[open]').count(),1);
  assert.equal(await page.locator('#all .line-block').count(),7);
  assert.deepEqual(errors,[]);
  await context.close();
}
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {
    for(const name of (process.env.BROWSERS || 'chromium').split(',')){
      const browser=await pw[name].launch({headless:true,executablePath:name==='chromium'?process.env.CHROME_BIN:undefined});
      try {
        await check(browser,'http://127.0.0.1:'+server.address().port+'/guanyi/',false);
        console.log(name+' · HTTP 子目录运行通过');
        await check(browser,offline,true);
        console.log(name+' · 独立文件断网运行通过');
      } finally { await browser.close(); }
    }
  } finally { server.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
