'use strict';
// Browser checks use isolated storage and synthetic notes only.
const assert=require('node:assert/strict');
const pw=require(process.env.PW_MODULE || 'playwright');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const archive=require('../src/archive.js');
const {version}=require('../package.json');
const file=pathToFileURL(resolve(__dirname,'..',process.argv[2]||'观易-离线体验.html')).href;
const pass='只供自动化回归测试使用的临时口令';
const rows=[{date:1740000000000,code:'977777'},{date:1750000000000,code:'666666'}];
const field=i=>'guanyi.reflection.'+rows[i].date+'-'+rows[i].code;
const draft={idea:'备份原文<em>未改</em>',tags:'工作',date:'2027-10-21',review:'这是第一条'};
const local={...draft,idea:'本机较新版本'};
const data={version:1,records:rows.map((r,i)=>({...r,note:i?{...draft,idea:'A'.repeat(1500),review:'第二条'}:draft})),favorites:['1/0']};
async function test(name,buffer){
  const browser=await pw[name].launch({headless:true,executablePath:name==='chromium'?process.env.CHROME_BIN:undefined});
  try{
    const page=await browser.newPage({viewport:{width:320,height:640},acceptDownloads:true,reducedMotion:'reduce',locale:'zh-CN'});
    page.setDefaultTimeout(9000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route(/^https?:/,r=>{errors.push('Attempted network request');return r.abort();});
    const el=selector=>page.locator(selector);
    const click=action=>el('[data-action="'+action+'"]').first().click();
    const state=()=>page.evaluate(()=>({...localStorage}));
    const width=async()=>{
      const ok=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('dialog[open],.compare-notes,.note-columns')].every(node=>node.scrollWidth<=node.clientWidth+1));
      assert.ok(ok,'No horizontal overflow at 320px');
    };
    const screenshot=async name=>{
      if(process.env.GUANYI_SCREENSHOTS)await page.screenshot({path:'test-results/'+name+'.png'});
    };
    const enter=async()=>{
      await page.setInputFiles('#archive input[type=file]',{name:'sample.gybackup',mimeType:'application/octet-stream',buffer});
      await page.fill('#archive [type=password]',pass);
      await page.click('#archive .primary');
      await el('#archive .file-report').waitFor();
    };
    await page.goto(file);
    await click('settings');
    assert.ok((await page.innerText('.app-info b')).includes('v'+version));
    assert.match(await page.innerText('#offline-status'),/断网/);
    await screenshot('backup-settings');
    await click('backups');
    await el('.private-backup[open]').waitFor();
    await click('inspect');
    await enter();
    assert.match(await page.textContent('.file-report'),/卦记 2 条、笔记 2 条、收藏 1 条/);
    assert.match(await page.textContent('#archive-status'),/未更改/);
    assert.equal(await el('#archive input[type=password]').inputValue(),'');
    assert.deepEqual(await state(),{});
    await page.click('#archive .dialog-actions button:first-child');
    await el('#archive input[type=file]').waitFor();
    await page.keyboard.press('Escape');
    await page.evaluate(d=>{for(const [k,v] of Object.entries(d))localStorage.setItem(k,v);},{
      'guanyi.records.v1':JSON.stringify(rows),'guanyi.theme':'dark',
      [field(0)]:JSON.stringify(local),[field(1)]:JSON.stringify(local)
    });
    await page.reload();
    const before=await state();
    await click('unseal');
    await enter();
    assert.deepEqual(await state(),before);
    assert.equal(await el('.note-columns em').count(),0);
    assert.ok((await page.textContent('.note-columns')).includes(draft.idea));
    await width();
    await page.click('.conflict-nav button:last-child');
    await width();
    assert.ok((await page.textContent('.note-columns')).includes('第二条'));
    await page.click('.conflict-nav button:first-child');
    await page.setViewportSize({width:900,height:850});
    await screenshot('backup-compare');
    const [item]=await Promise.all([page.waitForEvent('download'),page.click('.compare-notes .sub')]);
    assert.match(item.suggestedFilename(),/副本.*\.md$/);
    const chunks=[];
    for await(const chunk of await item.createReadStream())chunks.push(chunk);
    const md=Buffer.concat(chunks).toString('utf8');
    assert.ok(md.includes('备份原文')&&!md.includes(local.idea)&&!md.includes('<em>'));
    assert.deepEqual(await state(),before);
    await page.evaluate(([key,note])=>localStorage.setItem(key,JSON.stringify(note)),[field(0),{...local,tags:'新标签'}]);
    const edited=await state();
    await page.click('#archive .primary');
    await el('#archive-status').filter({hasText:'重新预览'}).waitFor();
    assert.deepEqual(await state(),edited);
    await enter();
    await page.click('#archive .primary');
    await el('.favorites a').first().waitFor({state:'attached'});
    assert.deepEqual(await state(),{...edited,'guanyi.star.1/0':'1'});
    if(!await el('.private-backup').evaluate(p=>p.open))await el('.private-backup summary').click();
    await click('seal');
    for(const key of ['password','repeat'])await page.fill('#archive [name='+key+']',pass);
    await Promise.all([page.waitForEvent('download'),page.click('#archive .primary')]);
    await el('[data-receipt]').filter({hasText:'上次生成'}).waitFor();
    await click('note');
    await page.fill('[name=idea]','新增想法');
    await page.click('#reflection-form .primary');
    await el('[data-receipt]').filter({hasText:'建议重新导出'}).waitFor();
    const current=await state();
    const [chooser]=await Promise.all([page.waitForEvent('filechooser'),click('import')]);
    await chooser.setFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from('[{"code":"777777","date":1700000000000}]')});
    await el('#apply-json').waitFor();
    await page.keyboard.press('Escape');
    assert.deepEqual(await state(),current);
    assert.deepEqual(errors,[]);
    console.log(name+' · 版本与备份状态、仅检查、冲突副本、重新预览、取消导入通过');
  }finally{await browser.close();}
}
(async()=>{
  const buffer=Buffer.from(await archive.seal(data,pass));
  for(const name of (process.env.BROWSERS||'chromium').split(','))await test(name,buffer);
})().catch(e=>{console.error(e);process.exitCode=1;});
