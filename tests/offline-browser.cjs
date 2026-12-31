'use strict';
// Local, disposable origin. Exercise installation, broken update, valid update
// and an offline restart without relying on a public hosting service.
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {resolve,extname}=require('node:path');
const {readFileSync,readdirSync}=require('node:fs');
const {chromium}=require(process.env.PW_MODULE || 'playwright');
const site=require('../scripts/site.json');
const files=new Map([...site.static,...site.generated].map(n=>[n,readFileSync(resolve(process.argv[2]||'dist',n))]));
// Optionally supply a previous, trusted website directory as the second
// argument to run the same test with the two real service workers.
const previous=process.argv[3];
const before=previous?new Map(readdirSync(previous).map(n=>[n,readFileSync(resolve(previous,n))])):files;
const latest=previous?files.get('sw.js').toString().match(/prefix \+ '([a-f0-9]{24})'/)[1]:'new';
const cacheItems=(map,url)=>[...map.keys()].filter(k=>k!=='sw.js').map(k=>url+k).sort();
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css',
  '.webp':'image/webp','.png':'image/png','.webmanifest':'application/manifest+json',
  '.svg':'image/svg+xml','.txt':'text/plain'};
let release='original';
const prefix='/projects/guanyi/';
const server=createServer((req,res)=>{
  if(!req.url.startsWith(prefix)) return res.writeHead(404).end();
  const name=req.url.slice(prefix.length)||'index.html';
  const current=release==='original'?before:files;
  if(!current.has(name))return res.writeHead(404).end();
  let body=current.get(name);
  if(!previous && name==='sw.js' && release!=='original') {
    body=body.toString().replace(/prefix \+ '[a-f0-9]{24}'/,"prefix + '"+release+"'");
  }
  // Static hosts sometimes return a 200 HTML fallback instead of an asset.
  if(release==='broken' && name===(previous?'entry.js':'book.js')) body='<html>unavailable</html>';
  res.writeHead(200,{'Content-Type':types[extname(name)],'Cache-Control':'no-store'}).end(body);
});
async function update(page) {
  return page.evaluate(async()=>{
    const reg=await navigator.serviceWorker.ready;
    const result=new Promise(resolve=>{
      reg.addEventListener('updatefound',()=>{
        const worker=reg.installing;
        worker.onstatechange=()=>{
          if(['installed','redundant'].includes(worker.state)) resolve(worker.state);
        };
      },{once:true});
      setTimeout(()=>resolve('timeout'),12000);
    });
    await reg.update();
    return result;
  });
}
async function run(browser,url) {
  const context=await browser.newContext({viewport:{width:360,height:720},reducedMotion:'reduce'});
  const errors=[];
  context.on('page',p=>p.on('pageerror',err=>errors.push(err.message)));
  context.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(url)) errors.push(req.url());});
  context.setDefaultTimeout(8000);
  const p=await context.newPage();
  await p.goto(url);
  const oldVersion=await p.locator('html').getAttribute('data-version');
  // v1.3.0 rendered installation status inside the details section.
  const status=oldVersion?'#offline-status':'#install [role=status]';
  await p.waitForFunction(async()=>Boolean((await navigator.serviceWorker.getRegistration())?.active?.state==='activated'));
  assert.equal(await p.evaluate(async()=>(await navigator.serviceWorker.ready).scope),url);
  await p.reload();
  await p.waitForFunction(()=>navigator.serviceWorker.controller);
  await p.click('#appearance');
  await p.click('#install summary');
  await p.locator(status).filter({hasText:/已就绪/}).waitFor();
  await p.keyboard.press('Escape');
  await p.fill('#question','不进入离线缓存的私密问题');
  await p.click('[data-action=quick]');
  await p.locator('[data-action=save]').first().click();
  const cached=await p.evaluate(async()=>{
    const [key]=await caches.keys();
    const cache=await caches.open(key);
    await caches.open('guanyi-static:other-site:123');
    return {key,urls:(await cache.keys()).map(r=>r.url)};
  });
  assert.deepEqual(cached.urls.sort(),cacheItems(before,url));
  assert.ok(cached.key.includes(encodeURIComponent(url)));
  release='broken';
  assert.equal(await update(p),'redundant');
  assert.ok(await p.evaluate(async key=>caches.has(key),cached.key));
  if(previous){
    await p.reload();
    await p.waitForSelector('.toss');
    assert.equal(await p.locator('html').getAttribute('data-version'),oldVersion);
    await p.click('#appearance');
    await p.click('#install summary');
    await p.locator(status).filter({hasText:/已就绪/}).waitFor();
  }
  release='new';
  assert.equal(await update(p),'installed');
  assert.ok(await p.evaluate(async key=>caches.has(key),cached.key));
  await p.locator(status).filter({hasText:'新版本'}).waitFor({state:'attached'});
  await p.close();
  await context.setOffline(true);
  const second=await context.newPage();
  await second.goto(url+'#records');
  await second.waitForSelector('.record');
  assert.equal(await second.locator('.record').count(),1);
  await second.click('[data-action=open]');
  await second.waitForSelector('.pair');
  assert.equal(await second.locator('.asked').count(),0);
  assert.equal(await second.locator('html').getAttribute('data-version'),require('../package.json').version);
  await second.click('#walkthrough summary');
  await second.waitForSelector('.walk-body h3');
  const newKey='guanyi-static:'+encodeURIComponent(url)+':'+latest;
  const current=await second.evaluate(async k=>(await (await caches.open(k)).keys()).map(r=>r.url),newKey);
  assert.deepEqual(current.sort(),cacheItems(files,url));
  await second.goto(url+'index.html#book/1/image');
  await second.locator('.commentary #image.matched-passage').waitFor();
  assert.match(await second.innerText('#image'),/天行健/);
  await second.waitForFunction(async k=>!(await caches.keys()).includes(k),cached.key);
  const keys=await second.evaluate(()=>caches.keys());
  assert.ok(keys.includes('guanyi-static:other-site:123'));
  assert.deepEqual(keys.sort(),[newKey,'guanyi-static:other-site:123'].sort());
  await second.click('#cast-link');
  // Navigating from the directory URL to index.html loaded a fresh document.
  await second.waitForSelector('.toss');
  await second.click('[data-action=manual]');
  await second.click('[aria-controls=entry-names]');
  await second.fill('#pair-text','乾之姤');
  await second.click('#manual-form [type=submit]');
  await second.locator('.audit summary').filter({hasText:'9 7 7 7 7 7'}).waitFor();
  assert.deepEqual(errors,[]);
  await context.close();
}
(async()=>{
  await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok));
  try {
    const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined});
    try{
      await run(browser,'http://127.0.0.1:'+server.address().port+prefix);
      console.log('安装、更新失败保护、完整更新、缓存隔离和断网重开通过。');
    }finally{await browser.close();}
  }finally{server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
