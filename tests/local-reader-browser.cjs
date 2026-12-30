'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PW_MODULE||'playwright');
(async()=>{
  const {createPreview}=await import('../scripts/preview.mjs');
  const {createTutor}=await import('../scripts/local-model.mjs');
  const model='local-test';
  const marker='用户私密的示例问题';
  const calls=[];
  let cancel;
  const cancelled=new Promise(resolve=>{cancel=resolve;});
  const tutor=createTutor(model,async(url,options)=>{
    if(url.endsWith('/show'))return Response.json({model_info:{'general.architecture':'test'}});
    calls.push(options.body);
    if(calls.length===2) await new Promise((resolve,reject)=>{
      options.signal.addEventListener('abort',()=>{cancel();reject(Error('cancel'));},{once:true});
    });
    return Response.json({message:{content:'模型示例 <b>只作为文本展示</b>'}});
  });
  const server=createPreview(tutor,model);
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
  const addr='http://127.0.0.1:'+server.address().port+'/study/';
  try {
    const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined});
    try{
      const page=await browser.newPage({viewport:{width:320,height:680},reducedMotion:'reduce'});
      const errors=[],sent=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.on('request',r=>{
        if(!r.url().startsWith(addr))errors.push(r.url());
        if(r.method()==='POST')sent.push(r.postData());
      });
      page.setDefaultTimeout(5000);
      await page.goto(addr);
      await page.fill('#question',marker);
      await page.click('[data-action=manual]');
      await page.fill('#digits','977777');
      await page.click('#manual-form [type=submit]');
      await page.click('.tutor summary');
      assert.deepEqual(sent,[]);
      await page.click('.tutor button');
      await page.locator('.answer').filter({hasText:'模型示例'}).waitFor();
      assert.equal(await page.locator('.answer b').count(),0);
      assert.deepEqual(sent,['977777']);
      assert.ok(!calls[0].includes(marker));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.click('.tutor button');
      for(let i=0;calls.length<2 && i<100;i++)await new Promise(resolve=>setTimeout(resolve,15));
      assert.equal(calls.length,2);
      await page.click('.tutor button');
      await page.locator('.tutor [role=status]').filter({hasText:'停止'}).waitFor();
      const stopped=await Promise.race([cancelled.then(()=>true),new Promise(resolve=>setTimeout(()=>resolve(false),2500))]);
      assert.ok(stopped);
      assert.deepEqual(errors,[]);
      assert.equal(await page.evaluate(()=>localStorage.length),0);
      console.log('本机研读通过模拟生成、请求隐私、文本展示和取消检查。');
    }finally{await browser.close();}
  }finally{server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
