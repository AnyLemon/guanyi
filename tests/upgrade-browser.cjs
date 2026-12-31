'use strict';
// Optional end-to-end upgrade test against a locally supplied 1.3.x / 1.4.x HTML file.
// A temporary copy replaces itself at a stable path. Neither input is modified.
const pw=require(process.env.PW_MODULE||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {resolve,join}=require('node:path');
const {pathToFileURL}=require('node:url');
const {version}=require('../package.json');
if(!process.argv[2])throw Error('请提供一份本地的 1.3.x / 1.4.x 离线 HTML 文件路径。');
const previous=resolve(process.argv[2]);
const updated=resolve(process.argv[3]||'观易-离线体验.html');
const pass='仅用于离线升级演练的临时口令';
const text='私人记录<测试> 🧭 保留简体';
const filter=data=>Object.fromEntries(Object.entries(data).filter(([k])=>/^guanyi\.(records\.|reflection\.|star\.)/.test(k)));

async function verify(engine,dir){
  const browser=await pw[engine].launch({headless:true,executablePath:engine==='chromium'?process.env.CHROME_BIN:undefined});
  const testFile=join(dir,'观易-临时升级.html');
  const url=pathToFileURL(testFile).href;
  const errors=[];
  try {
    const open=async()=>{
      const p=await browser.newPage({acceptDownloads:true,reducedMotion:'reduce',locale:'zh-CN'});
      p.on('pageerror',e=>errors.push(e.message));
      await p.route(/^https?:/,r=>{errors.push('外部请求');return r.abort();});
      p.setDefaultTimeout(8000);
      return p;
    };
    fs.copyFileSync(previous,testFile);
    const old=await open();
    const action=(p,key)=>p.locator('[data-action="'+key+'"]').first().click();
    const state=async p=>filter(await p.evaluate(()=>({...localStorage})));
    await old.goto(url+'#book/1/0');
    await old.click('#line-0 .star');
    await old.click('#cast-link');
    await action(old,'walk');
    await action(old,'save');
    await old.click('a.records');
    await action(old,'note');
    await old.fill('[name=idea]',text);
    await old.fill('[name=review]','一次复盘');
    await old.fill('[name=date]','2027-01-01');
    await old.fill('[name=tags]','工作，阅读');
    await old.click('#reflection-form .primary');
    const expected=await state(old);
    assert.equal(Object.keys(expected).length,3);
    await old.click('.private-backup summary');
    await action(old,'seal');
    for(const field of ['password','repeat'])await old.fill('#archive [name='+field+']',pass);
    const [download]=await Promise.all([old.waitForEvent('download'),old.click('#archive .primary')]);
    const chunks=[];
    for await(const chunk of await download.createReadStream())chunks.push(chunk);
    const buffer=Buffer.concat(chunks);
    assert.ok(buffer.length>100&&!buffer.includes(text));
    // Same browser and same local file path.
    fs.copyFileSync(updated,testFile);
    await old.reload();
    await old.waitForSelector('.record');
    assert.equal(await old.locator('html').getAttribute('data-version'),version);
    assert.deepEqual(await state(old),expected);
    await action(old,'note');
    assert.equal(await old.inputValue('[name=idea]'),text);
    await old.keyboard.press('Escape');
    await action(old,'open');
    await old.waitForSelector('.result .depth-switch');
    await action(old,'depth');
    assert.deepEqual(await state(old),expected);
    // Fresh isolated browser context. Only the old encrypted file is available.
    const fresh=await open();
    await fresh.goto(url+'#records');
    assert.deepEqual(await state(fresh),{});
    await fresh.click('.private-backup summary');
    await action(fresh,'unseal');
    await fresh.setInputFiles('#archive [name=backup]',{name:'old.gybackup',mimeType:'application/octet-stream',buffer});
    await fresh.fill('#archive [name=password]',pass);
    await fresh.click('#archive .primary');
    await fresh.locator('#archive-status').filter({hasText:'笔记 1 条、收藏 1 条'}).waitFor();
    assert.deepEqual(await state(fresh),{});
    await fresh.click('#archive .primary');
    await fresh.waitForSelector('.record');
    assert.deepEqual(await state(fresh),expected);
    assert.deepEqual(errors,[]);
    console.log(engine+' · 同路径替换及新浏览器恢复旧版加密文件，原始卦记、复盘与收藏完全一致');
  }finally{await browser.close();}
}

(async()=>{
  const root=resolve(__dirname,'../test-results');
  fs.mkdirSync(root,{recursive:true});
  const dir=fs.mkdtempSync(join(root,'upgrade-'));
  try{
    for(const engine of (process.env.BROWSERS||'chromium').split(','))await verify(engine,dir);
  }finally{
    const copy=join(dir,'观易-临时升级.html');
    // Windows may still be releasing the browser's file handle.
    for(let attempt=0;;attempt++){
      try{
        if(fs.existsSync(copy))fs.unlinkSync(copy);
        fs.rmdirSync(dir);
        break;
      }catch(e){
        if(attempt===5||!['EBUSY','ENOTEMPTY','EPERM','EACCES'].includes(e.code))throw e;
        await new Promise(resolve=>setTimeout(resolve,150*(attempt+1)));
      }
    }
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
