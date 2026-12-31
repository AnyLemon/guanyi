'use strict';
// Exercise the actual static site and the standalone HTML in isolated profiles.
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const pw=require(process.env.PW_MODULE||'playwright');
const file=process.argv[2]||'dist/index.html';
const url=pathToFileURL(resolve(__dirname,'..',file)).href;
const privateQuestion='这个问题不能保存或导出';
const privateText='\n原样保留这一行 <测试> 🧭\n还有第二行';
require('../dist/book.js');
const read=require('../src/engine.js').create(Book).read;
const Notes=require('../src/notebook.js');

async function verify(engine){
  const browser=await pw[engine].launch({headless:true,executablePath:engine==='chromium'?process.env.CHROME_BIN:undefined});
  const issues=[];
  try{
    async function open(deny=false){
      const p=await browser.newPage({locale:'zh-CN',viewport:{width:390,height:844},reducedMotion:'reduce'});
      p.setDefaultTimeout(9000);
      p.on('pageerror',err=>issues.push(err.message));
      await p.route(/^https?:/,r=>{issues.push('外部请求');return r.abort();});
      if(deny)await p.addInitScript(()=>{
        Object.defineProperty(window,'sessionStorage',{get(){throw Error('denied');}});
      });
      await p.goto(url);
      return p;
    }
    const page=await open();
    const el=s=>page.locator(s);
    const act=(k,v)=>el('[data-action="'+k+'"]'+(v===undefined?'':'[data-value="'+v+'"]')).first().click();
    const screen=async name=>{
      const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll(
        'dialog[open],.record,.history,.result,.result-tools,.entry-tabs,.pair-fields,.slots,.date-options,.note-filters,.keep-progress,.record-action'
      )].filter(n=>n.clientWidth && n.scrollWidth>n.clientWidth+1).map(n=>[n.className,n.clientWidth,n.scrollWidth]));
      assert.deepEqual(overflow,[],name);
      if(name==='compact-digits'||name==='compact-pair'||name==='compact-editor'){
        const fits=await el('dialog[open] .primary').evaluate(btn=>{
          const rect=btn.getBoundingClientRect();
          return rect.top>=0 && rect.bottom<=btn.closest('dialog').getBoundingClientRect().bottom;
        });
        assert.equal(fits,true,name+' 操作按钮应在首屏内');
      }
      if(process.env.GUANYI_SCREENSHOTS==='1'){
        await page.mouse.move(0,0);
        await page.waitForFunction(()=>getComputedStyle(document.querySelector('#notice')).opacity==='0');
        await page.screenshot({path:'test-results/'+name+'.png'});
      }
    };
    const stored=()=>page.evaluate(()=>Object.values(sessionStorage));
    const local=()=>page.evaluate(()=>({...localStorage}));
    const names=()=>page.click('[aria-controls=entry-names]');
    const submit=()=>page.click('#manual-form [type=submit]');
    const state=async code=>{
      await el('.result').waitFor();
      assert.match((await el('.audit summary').textContent()).replaceAll(' ',''),new RegExp(code+'$'));
      assert.equal((await el('.asked').count()),0);
    };
    const reset=async()=>{await act('reset');await act('confirm-reset');await el('.toss').waitFor();};
    await page.fill('#question',privateQuestion);
    await act('toss');
    await el('.stage.done').waitFor();
    assert.deepEqual(await stored(),[]);
    assert.deepEqual(await local(),{});
    await page.check('.cast [data-keep]');
    await act('toss');
    await el('.stage.done').nth(1).waitFor();
    const faces=await el('.coins').getAttribute('aria-label');
    const trace=await el('.trace').innerText();
    const [rolling]=await stored();
    assert.match(rolling,/^roll:[6-9]{2}:[23]{3}$/);
    await page.reload();
    await el('.stage.done').nth(1).waitFor();
    assert.equal(await el('.coins').getAttribute('aria-label'),faces);
    assert.equal(await el('.trace').innerText(),trace);
    await act('quick');
    await el('.pair').waitFor();
    const [complete]=await stored();
    assert.match(complete,/^roll:[6-9]{6}$/);
    assert.ok(complete.split(':')[1].startsWith(rolling.split(':')[1]));
    await page.reload();
    await state(complete.split(':')[1]);
    await reset();
    assert.deepEqual(await stored(),['on']);
    await page.fill('#question',privateQuestion);
    await act('manual');
    await page.fill('#digits','９，７ ７');
    await page.keyboard.press('Escape');
    await el('.saved-entry').waitFor();
    assert.deepEqual(await stored(),['draft:977']);
    await page.reload();
    await el('.saved-entry').waitFor();
    assert.ok(!(await el('body').innerText()).includes(privateQuestion));
    await act('discard-entry');await act('close');
    await act('manual');
    assert.equal(await el('#digits').inputValue(),'977');
    await act('digit',7);
    await names();
    await page.fill('#pair-text','乾之');
    await submit();
    assert.match(await el('#error').innerText(),/确认/);
    await page.fill('#pair-text','乾之姤');
    await screen('mobile-pair');
    await page.click('[aria-controls=entry-digits]');
    assert.equal(await el('#digits').inputValue(),'9777');
    await names();
    await page.fill('#pair-text','乾為天 變為 風地觀');
    assert.equal(await el('#pair-next').inputValue(),'20');
    assert.match(await el('#pair-preview').textContent(),/九四/);
    await submit();
    await state('999977');
    assert.deepEqual(await stored(),['pair:999977']);
    await page.reload();
    await state('999977');
    await act('selected-lines');
    assert.equal(await el('#selected-lines .line-block').count(),2);
    await screen('mobile-focus');
    async function checkSelected(digits){
      const reading=read([...digits].map(Number));
      const fixed=reading.next.lines.filter((_,i)=>!reading.moving.includes(i));
      await act('copy');
      const excerpt=await el('#excerpt').inputValue();
      await act('close');
      assert.ok(!excerpt.includes(privateQuestion) && !excerpt.includes(privateText.trim()));
      await page.evaluate(()=>{
        const original=CanvasRenderingContext2D.prototype.fillText;
        window.written=[];
        CanvasRenderingContext2D.prototype.fillText=function(...args){
          window.written.push(args[0]);return original.apply(this,args);
        };
        window.restoreText=()=>{CanvasRenderingContext2D.prototype.fillText=original;};
      });
      await act('poster');
      await el('#poster').waitFor();
      const poster=await page.evaluate(()=>{window.restoreText();return window.written.join('');});
      await page.keyboard.press('Escape');
      assert.ok(!poster.includes(privateQuestion) && !poster.includes(privateText.trim()));
      await page.emulateMedia({media:'print'});
      assert.equal(await el('#selected-lines').isVisible(),true);
      assert.equal(await el('.asked').isVisible(),false);
      const content=await el('#selected-lines').innerText();
      for(const item of fixed){
        for(const output of [content,excerpt,poster]){
          assert.ok(output.includes(item.text),digits+' '+item.text);
          assert.ok(output.includes(item.guide),digits+' '+item.guide);
        }
      }
      await page.emulateMedia({media:'screen'});
    }
    await checkSelected('999977');
    await act('font');
    await act('save');
    assert.deepEqual(await stored(),['on']);
    await act('note');
    await page.fill('[name=idea]',privateText);
    await page.fill('[name=tags]','读书、学习');
    await page.click('[data-days="7"]');
    assert.equal(await el('[name=date]').inputValue(),Notes.afterDays(7));
    await page.click('[data-days="30"]');
    assert.equal(await el('[name=date]').inputValue(),Notes.afterDays(30));
    await page.click('[data-days=""]');
    assert.equal(await el('[name=date]').inputValue(),'');
    await page.click('[data-days="0"]');
    await page.click('#reflection-form .primary');
    assert.match(await el('.record-action').first().innerText(),/看笔记/);
    await el('.end-actions [data-action=note]').click();
    assert.equal(await el('[name=idea]').inputValue(),privateText);
    await page.keyboard.press('Escape');
    await page.reload();
    await el('.toss').waitFor();
    assert.equal(await el('.saved-entry').count(),0);
    await page.fill('#question',privateQuestion);
    await act('manual');
    await names();
    await page.selectOption('#pair-base','1');
    await page.selectOption('#pair-next','same');
    assert.match(await el('#pair-preview').innerText(),/静卦/);
    await page.selectOption('#pair-next','23');
    assert.match(await el('#pair-preview').innerText(),/山地剥/);
    await submit();
    await el('.result').waitFor();
    assert.equal(await el('.asked').innerText(),privateQuestion);
    assert.equal(await el('main.large').count(),1);
    await act('font');
    await checkSelected('999997');
    await act('save');
    await act('note');
    await page.fill('[name=idea]','第二条');
    await page.fill('[name=date]','2023-04-25');
    await page.click('#reflection-form .primary');
    await page.click('.records');
    await act('note-filter','due');
    await screen('mobile-due');
    assert.equal(await el('.record').count(),2);
    assert.equal(await el('.record [data-action=open]').first().getAttribute('data-value'),'999997');
    await page.fill('#history-search','這一行');
    assert.equal(await el('.record').count(),1);
    assert.ok(!(await el('#history-list').innerText()).includes('原样保留'));
    await act('note');
    await page.fill('[name=review]','下一次换一种方式。');
    await page.click('#reflection-form .primary');
    assert.equal(await el('.record').count(),0);
    await act('note-filter','done');
    await page.fill('#history-search','換 一種');
    assert.equal(await el('.record').count(),1);
    await act('note');
    assert.equal(await el('[name=idea]').inputValue(),privateText);
    await page.keyboard.press('Escape');
    const data=await local();
    assert.equal(JSON.parse(data['guanyi.records.v1']).length,2);
    assert.ok(!JSON.stringify(data).includes(privateQuestion));
    assert.deepEqual(await stored(),['on']);
    await page.setViewportSize({width:320,height:640});
    await screen('compact-review');
    await act('note');await screen('compact-editor');await page.keyboard.press('Escape');
    await page.click('#cast-link');
    await reset();
    await act('manual');
    await act('digit',7);
    await screen('compact-digits');
    await names();
    await act('sample');
    await screen('compact-pair');
    await page.keyboard.press('Escape');
    await el('.saved-entry').waitFor();
    await act('discard-entry');await act('clear-entry');
    await el('.toss').waitFor();
    await act('settings');
    await page.uncheck('dialog [data-keep]');
    await page.keyboard.press('Escape');
    assert.deepEqual(await stored(),[]);
    await act('manual');
    await page.fill('#digits','789698');
    await submit();
    await state('789698');
    assert.deepEqual(await stored(),[]);
    await page.reload();await el('.toss').waitFor();

    // Keep the exact record, not just a shared set of six numbers, on return.
    await page.evaluate(()=>{
      const rows=Array.from({length:44},(_,i)=>({code:'977777',date:1735689600000+i}));
      localStorage.setItem('guanyi.records.v1',JSON.stringify(rows));
    });
    await page.click('.records');
    await act('more');
    const target=el('[data-action=open]').nth(25);
    await target.evaluate(b=>b.scrollIntoView({block:'center'}));
    const pos=await target.evaluate(b=>[b.dataset.id,b.getBoundingClientRect().top]);
    await target.click();
    await state('977777');
    await page.click('#base .star');
    await page.click('#next .star');
    await page.goBack();
    await el('.history').waitFor();
    const back=await page.evaluate(()=>[document.activeElement.dataset.id,document.activeElement.getBoundingClientRect().top]);
    assert.equal(back[0],pos[0]);
    assert.ok(Math.abs(back[1]-pos[1])<3);
    assert.equal(await el('.favorites a').count(),2);
    // Users who deny session storage can still enter and read a result.
    const denied=await open(true);
    await denied.click('[data-action=manual]');
    await denied.fill('#digits','777777');
    await denied.click('dialog [data-keep]');
    assert.equal(await denied.isChecked('dialog [data-keep]'),false);
    assert.match(await denied.locator('dialog .keep-progress [role=status]').innerText(),/无法暂存/);
    await denied.click('#manual-form [type=submit]');
    await denied.waitForSelector('.result');
    assert.match(await denied.locator('.summary').innerText(),/静卦/);
    assert.deepEqual(issues,[]);
    console.log(engine+' · '+file+' 按卦名、暂存、导出重点、复盘日期与私密检索通过');
  }finally{await browser.close();}
}

(async()=>{
  for(const name of (process.env.BROWSERS||'chromium').split(','))await verify(name);
})().catch(err=>{console.error(err);process.exitCode=1;});
