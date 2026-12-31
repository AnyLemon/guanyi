'use strict';
// Interact with the released UI. Fixtures only, no access to the user's profile.
const pw=require(process.env.PW_MODULE||'playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
require('../dist/book.js');
const {read}=require('../src/engine.js').create(Book);
const file=process.argv[2]||'dist/index.html';
const url=pathToFileURL(resolve(__dirname,'..',file)).href;
const question='我的计划要怎么调整？';
const layouts=[{width:320,height:680},{width:390,height:844},{width:1280,height:900}];

async function run(name){
  const browser=await pw[name].launch({headless:true,executablePath:name==='chromium'?process.env.CHROME_BIN:undefined});
  try{
    const page=await browser.newPage({locale:'zh-CN',viewport:layouts[0],reducedMotion:'reduce'});
    const errors=[];
    page.setDefaultTimeout(8000);
    page.on('pageerror',err=>errors.push(err.message));
    await page.route(/^https?:/,r=>{errors.push('外部请求');return r.abort();});
    const el=selector=>page.locator(selector);
    const action=(key,value)=>el(`[data-action="${key}"]`+(value===undefined?'':`[data-value="${value}"]`)).first().click();
    const step=i=>page.click(`.step-index button[data-step="${i}"]`);
    const width=async label=>{
      const bad=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('dialog[open],.result,.walk-body,.brief-panel,.depth-note,.flow-line,.step-index')].filter(node=>node.clientWidth&&node.scrollWidth>node.clientWidth+1).map(node=>[node.className,node.scrollWidth,node.clientWidth]));
      assert.deepEqual(bad,[],label);
    };
    const screenshot=async label=>{
      if(process.env.GUANYI_SCREENSHOTS==='1')await page.screenshot({path:'test-results/'+label+'.png'});
    };
    async function enter(code){
      if(await el('.result').count()){
        await action('reset');
        await action('confirm-reset');
      }
      await page.fill('#question',question);
      await action('manual');
      await page.fill('#digits',code);
      await page.click('#manual-form [type=submit]');
      await el('.result').waitFor();
      await width(code);
    }
    const assertCast=async code=>{
      assert.equal(await el('.asked').textContent(),question);
      assert.ok((await el('.audit summary').textContent()).replaceAll(' ','').endsWith(code));
      assert.equal((await page.evaluate(()=>JSON.stringify({...localStorage}))).includes(question),false);
    };
    await page.goto(url);
    await enter('977777');
    assert.equal(await el('.result').getAttribute('data-depth'),'standard');
    await action('depth','brief');
    await el('.brief-panel').waitFor();
    assert.equal(await el('.reader-nav').isVisible(),false);
    assert.ok((await el('.brief-panel').innerText()).includes(Book[0].lines[0].guide));
    await width('简明');
    await action('expand-reading');
    await action('depth','study');
    assert.equal(await el('.commentary[open],.selection[open]').count(),2);
    await action('jump',0);
    const note=el('#line-0 .depth-note');
    assert.ok(await note.evaluate(d=>d.open));
    assert.equal(await note.locator('.small-image p').textContent(),Book[0].lines[0].image);
    assert.equal(await note.locator('.prompt p').textContent(),Book[0].lines[0].practice.ask);
    await page.click('#line-0 .star');
    assert.equal(await el('.star[data-value="1/0"][aria-pressed=true]').count(),2);
    await action('font');
    await width('研读大字');
    await action('font');
    await action('depth','standard');
    await page.click('#walkthrough summary');
    await el('.step-actions .primary').click();
    assert.equal(await el('.step-index [aria-current]').textContent(),'动爻');
    await el('.step-actions .primary').click();
    await el('.guided-ref .term').first().click();
    await el('dialog .headword').waitFor();
    await page.keyboard.press('Escape');
    await el('.guided-ref a').click();
    await el('.book #line-0.matched-passage').waitFor();
    await page.goBack();
    await el('#walkthrough[open]').waitFor();
    assert.equal(await el('.step-index [aria-current]').textContent(),'重点');
    await assertCast('977777');
    await page.click('.step-actions button:first-child');
    await action('trace-guide');
    await page.click('[data-trace=play]');
    await el('.frame-info').filter({hasText:/初九变初六.*天风姤/}).waitFor();
    await page.click('[data-trace=play]');
    assert.equal(await el('[data-trace=play]').innerText(),'暂停');
    await page.click('[data-trace=play]');
    assert.equal(await el('.flow-line.flipped').count(),0);
    await page.keyboard.press('Escape');
    await assertCast('977777');
    await page.setViewportSize(layouts[1]);
    await page.click('#walkthrough summary');
    await page.evaluate(()=>window.scrollTo(0,0));
    await screenshot('mobile-guide');
    await page.click('#walkthrough summary');
    await step(2);
    await screenshot('mobile-steps');
    await action('depth','study');
    await action('jump',0);
    assert.ok(await el('#line-0').evaluate(e=>e.getBoundingClientRect().top>=46));
    await screenshot('mobile-study');
    await action('depth','brief');
    await page.evaluate(()=>window.scrollTo(0,0));
    await screenshot('mobile-brief');
    await action('jump',0);
    assert.equal(await page.evaluate(()=>document.activeElement.id),'line-0');
    await action('save');
    await action('depth','study');
    await page.reload();
    await action('walk');
    await el('.result[data-depth=study]').waitFor();
    assert.equal(await el('.asked').count(),0);
    assert.match(await el('.depth-note .small-image p').first().textContent(),/阳在下也/);
    await action('depth','standard');
    await page.setViewportSize(layouts[0]);
    for(const code of ['777777','997777','789698','999977','999997','999999','666666','969696']){
      await enter(code);
      const {base,next,moving,special}=read([...code].map(Number));
      await page.click('#walkthrough summary');
      assert.equal(await el('.step-index button').count(),next?5:3);
      assert.equal(await el('.step-index [aria-current]').innerText(),'本卦');
      await step(next?2:1);
      if(next){
        const unchanged=base.lines.map((_,i)=>i).filter(i=>!moving.includes(i));
        const paths=[[],[],moving.slice().reverse().map(i=>[base,i]),[[base,-1],[next,-1]],
          unchanged.map(i=>[next,i]),unchanged.map(i=>[next,i]),[special?[base,6]:[next,-1]]][moving.length];
        assert.deepEqual(await el('.guided-ref a').evaluateAll(a=>a.map(link=>link.hash)),paths.map(([g,i])=>'#book/'+g.id+'/'+i));
        await action('demonstrate');
        await width('演示 '+code);
        const bits=()=>el('.flow-line').evaluateAll(els=>els.map(e=>e.dataset.bit).reverse().join(''));
        assert.equal(await bits(),base.bits);
        await page.click('[data-trace=next]');
        await page.click('[data-trace=prev]');
        assert.equal(await bits(),base.bits);
        await page.click('[data-frame="'+moving.length+'"]');
        assert.equal(await bits(),next.bits);
        assert.equal(await el('.flow-line.flipped').count(),moving.length);
        assert.equal(await el('.flow-line').count(),6);
        if(code==='789698')await screenshot('mobile-trace');
        await page.keyboard.press('Escape');
      }else{
        assert.equal(await el('[data-action=demonstrate]').count(),0);
        assert.match(await el('.walk-body').innerText(),/六爻都不变/);
      }
      await width(code+' 导读');
      const readNext=next&&(moving.length===3 || (moving.length===6&&!special));
      if(next){
        await step(3);
        assert.equal(await el('.walk-body .step-source').textContent(),readNext?next.image:next.judgment);
      }
      await step(next?4:2);
      const prompt=await el('.walk-body .step-source').textContent();
      if(moving.length===6)assert.equal(prompt,special?special.practice.ask:next.question);
      if(!moving.length||moving.length===3)assert.equal(prompt,base.question);
      await page.click('.step-actions .primary');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'thought');
      await assertCast(code);
    }
    await page.setViewportSize(layouts[2]);
    await enter('789698');
    await page.click('#walkthrough summary');
    await step(2);
    await screenshot('desktop-steps');
    await action('settings');
    await action('palette','dark');
    await action('script','hant');
    await page.keyboard.press('Escape');
    await action('depth','study');
    await action('jump',2);
    await screenshot('desktop-study');
    assert.match(await el('#line-2 .depth-note').innerText(),/生活舉例/);
    await assertCast('789698');
    await page.emulateMedia({media:'print'});
    assert.equal(await el('.asked').isVisible(),false);
    assert.equal(await el('#walkthrough').isVisible(),false);
    assert.equal(await el('.depth-switch').isVisible(),false);
    assert.equal(await el('#line-2 .depth-note .prompt').isVisible(),true);
    // Check all rendered lines at narrow width, including special texts, in
    // the large-font layout. Never use the book array as the rendered output.
    await page.emulateMedia({media:'screen'});
    await action('settings');
    await action('script','hans');
    await page.keyboard.press('Escape');
    await page.setViewportSize(layouts[0]);
    await action('font');
    const checked=await page.evaluate(async()=>{
      let count=0;
      for(const g of Book){
        await new Promise(resolve=>{
          window.addEventListener('hashchange',resolve,{once:true});
          location.hash='book/'+g.id+'/0';
        });
        const blocks=document.querySelectorAll('#lines .line-block');
        for(const [index,node] of blocks.entries()){
          const item=index===6?g.special:g.lines[index];
          node.querySelector('details').open=true;
          if(node.querySelector('.classics p').textContent!==item.text ||
             node.querySelector('.small-image p').textContent!==item.image ||
             !node.querySelector('.detail-body').textContent.includes(item.practice.example))
            throw Error(g.fullName+' '+item.label+' 对读位置错误');
          count++;
        }
        if(document.documentElement.scrollWidth>innerWidth+1)throw Error(g.fullName+' 窄屏溢出');
      }
      return count;
    });
    assert.equal(checked,386);
    assert.deepEqual(errors,[]);
    console.log(name+' · '+file+' 三种解读、全部动爻数、步骤返回、对读、逐爻演示、打印隐私通过');
  }finally{await browser.close();}
}
(async()=>{for(const name of (process.env.BROWSERS||'chromium').split(','))await run(name);})()
  .catch(e=>{console.error(e);process.exitCode=1;});
