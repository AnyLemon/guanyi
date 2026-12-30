'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');

async function setup(t,mock){
  const {createPreview}=await import('../scripts/preview.mjs');
  const {createTutor}=await import('../scripts/local-model.mjs');
  const model='demo-local:1';
  const server=mock?createPreview(createTutor(model,mock),model):createPreview();
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  const post=(body,origin=base)=>fetch(base+'/study/read',{
    method:'POST',headers:{origin,'content-type':'text/plain'},body
  });
  return {post,base};
}

test('默认预览与离线版均不提供本地模型入口',async t=>{
  const {base,post}=await setup(t);
  assert.equal((await fetch(base+'/study/')).status,404);
  assert.equal((await post('977777')).status,405);
  for(const path of ['/','/dist/']){
    const page=await (await fetch(base+path)).text();
    assert.doesNotMatch(page,/local-reader\.js|127\.0\.0\.1:11434/);
  }
});

test('本机接口只处理本页请求的六位爻值，模型只收到从底本取出的内容',async t=>{
  const calls=[];
  const {post,base}=await setup(t,async(url,options)=>{
    calls.push({url,body:JSON.parse(options.body),redirect:options.redirect});
    return Response.json(url.endsWith('/show')?{model_info:{'general.architecture':'demo'}}:{message:{content:'测试回答'}});
  });
  assert.equal((await post('977777','https://example.invalid')).status,403);
  assert.equal((await post('任意用户文本')).status,400);
  assert.equal((await post('123456')).status,400);
  assert.deepEqual(calls,[]);
  const page=await (await fetch(base+'/study/')).text();
  assert.match(page,/local-reader\.js/);
  assert.doesNotMatch(page,/install\.js/);
  assert.equal(await (await post('977777')).text(),'测试回答');
  assert.deepEqual(calls.map(x=>x.url),['http://127.0.0.1:11434/api/show','http://127.0.0.1:11434/api/chat']);
  const {messages,stream,model}=calls[1].body;
  assert.equal(calls[1].redirect,'error');
  assert.equal(model,'demo-local:1');
  assert.equal(stream,false);
  assert.match(messages[1].content,/乾为天.*[\s\S]*潜龙勿用[\s\S]*天风姤/);
  assert.doesNotMatch(messages[1].content,/977777|任意用户文本/);
});

test('不使用云端模型、不跟随重定向，服务异常不暴露内部信息',async t=>{
  const {validModel,lesson}=await import('../scripts/local-model.mjs');
  assert.equal(validModel('my-model:8b'),true);
  for(const name of [undefined,'','example:cloud','example-cloud','http://endpoint']) assert.ok(!validModel(name));
  assert.match(lesson('999999'),/用九/);
  assert.doesNotMatch(lesson('777777'),/之卦/);
  const calls=[];
  const {post}=await setup(t,async url=>{
    calls.push(url);
    if(calls.length===2) throw Error('本机内部信息');
    return Response.json({remote_model:'remote',model_info:{'general.architecture':'demo'}});
  });
  assert.equal((await post('977777')).status,422);
  const response=await post('977777');
  assert.equal(response.status,503);
  assert.doesNotMatch(await response.text(),/内部信息/);
  assert.ok(calls.every(url=>url.endsWith('/show')));
});
