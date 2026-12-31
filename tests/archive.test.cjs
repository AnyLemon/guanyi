'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Records=require('../src/records.js');
const Notes=require('../src/notebook.js');
const Archive=require('../src/archive.js');
require('../dist/book.js');
const {Book}=globalThis;
const record={code:'977777',date:1756034300000};
const id=record.date+'-'+record.code;
const key=Notes.notePrefix+id;
const draft={idea:'先和同事谈谈',review:'达成共识',tags:'工作',date:'2028-02-29'};
const data={version:1,records:[{...record,note:draft}],favorites:['1/6','1/-1','3/5']};
function setup(){
  const kv=new Map();
  const store={
    getItem:k=>kv.get(k)??null,
    setItem:(k,v)=>kv.set(k,v),
    removeItem:k=>kv.delete(k)
  };
  const journal=Records.create(store);
  const archive=Archive.create(store,journal,Book);
  return {journal,notebook:Notes.create(store,journal),archive,kv,store};
}

test('加密文件往返，重复导出使用不同随机值，拒绝错误口令、异常文件与篡改',async()=>{
  const pass='这是一个仅用于回归测试的口令';
  const a=await Archive.seal(data,pass), b=await Archive.seal(data,pass);
  assert.notDeepEqual(a,b);
  assert.ok(!Buffer.from(a).includes(draft.idea));
  assert.deepEqual(await Archive.unseal(a,pass),data);
  await assert.rejects(Archive.seal(data,'太短'),/至少/);
  await assert.rejects(Archive.unseal(a,pass+'！'),/损坏/);
  await assert.rejects(Archive.unseal(a.slice(1),pass),/不完整/);
  await assert.rejects(Archive.unseal(new Uint8Array(Archive.limit+1),pass),/16 MB/);
  a[a.length-1]^=1;
  await assert.rejects(Archive.unseal(a,pass),/损坏/);
});

test('复盘冲突时不覆盖新内容，已删除的卦记不写入孤立笔记',()=>{
  const {notebook,kv,journal}=setup();
  journal.importText(JSON.stringify([record]));
  notebook.save(id,draft,null);
  assert.throws(()=>notebook.save(id,{...draft,idea:'旧页面'},null),/其他页面/);
  assert.throws(()=>notebook.remove(id,null),/取消删除/);
  assert.ok(journal.hasId(id));
  assert.deepEqual(notebook.note(id),draft);
  kv.set(key,'bad');
  assert.throws(()=>notebook.save(id,draft,'bad'),/格式异常/);
  assert.equal(kv.get(key),'bad');
  assert.ok(notebook.remove(id,'bad'));
  assert.throws(()=>notebook.save(id,draft,null),/已被删除/);
  assert.ok(!kv.has(key));
});

test('合并时只补缺失的卦记、笔记和收藏，保护本机内容与其他应用数据',()=>{
  const {archive,kv,journal}=setup();
  kv.set('unrelated','unrelated');
  kv.set('guanyi.theme','dark');
  const preview=archive.preview(data);
  assert.deepEqual(preview.counts,{added:1,notesAdded:1,conflicts:0,starsAdded:3});
  assert.equal(kv.size,2);
  archive.restore(data,preview);
  assert.deepEqual(archive.collect(),{...data,favorites:['1/-1','1/6','3/5']});
  assert.deepEqual(JSON.parse(journal.exportText()),[record]);
  assert.equal(kv.get('unrelated'),'unrelated');
  const copy=new Map(kv);
  assert.deepEqual(archive.restore(data,archive.preview(data)),{added:0,notesAdded:0,conflicts:0,starsAdded:0});
  const changed={...data,records:[{...record,note:{...draft,review:'另一版本'}}]};
  assert.equal(archive.restore(changed,archive.preview(changed)).conflicts,1);
  assert.deepEqual(kv,copy);
  kv.delete(key);
  kv.delete('guanyi.star.1/6');
  assert.throws(()=>archive.restore(data,preview),/重新预览/);
  assert.deepEqual(archive.restore(data,archive.preview(data)),{added:0,notesAdded:1,conflicts:0,starsAdded:1});
  assert.deepEqual(kv,copy);
});

test('备份字段白名单、收藏范围及日期校验，异常文件不落盘',()=>{
  const {archive,kv}=setup();
  for(const obj of [
    null,{}, {...data,version:2}, {...data,question:'未知字段'}, {...data,records:[{...record,extra:true}]}, {...data,records:[record,record]},
    {...data,favorites:['9/6']},{...data,favorites:['1/9']},
    {...data,records:[{...record,date:-1}]},{...data,records:[{...record,code:'123456'}]},
    ...[{date:'2027-02-29'},{tags:'a'.repeat(61)},{review:{}},{question:'不应有此字段'}]
      .map(change=>({...data,records:[{...record,note:{...draft,...change}}]}))
  ]) assert.throws(()=>archive.preview(obj));
  assert.equal(kv.size,0);
});

test('导入中途无空间时回退本次写入，旧卦记和收藏保留',()=>{
  for(const stop of [1,2,4]){
    const {archive,kv,store,journal}=setup();
    journal.importText(JSON.stringify([{...record,date:123}]));
    kv.set('guanyi.star.6/1','1');
    const original=new Map(kv);
    let n=0;
    store.setItem=(k,v)=>{
      if(++n===stop) throw new DOMException('storage','QuotaExceededError');
      kv.set(k,v);
    };
    assert.throws(()=>archive.restore(data,archive.preview(data)),/空间不足/);
    assert.deepEqual(kv,original);
  }
});

test('只检查文件不依赖本机卦记，按实际时间范围统计有效笔记和收藏',()=>{
  const {archive,store}=setup();
  store.getItem=()=>{throw Error('禁止读取');};
  const oldest=record.date-10*86400000;
  assert.deepEqual(archive.inspect({...data,records:[data.records[0],{...record,date:oldest}]}),
    {records:2,notes:1,favorites:3,oldest,newest:record.date});
  assert.deepEqual(archive.inspect({...data,records:[]}),{records:0,notes:0,favorites:3,oldest:null,newest:null});
  assert.throws(()=>archive.inspect({...data,favorites:['1/-1','1/-1']}),/不完整/);
  assert.throws(()=>archive.preview(data),/存储权限/);
});

test('合并前再次核对具体冲突内容，同样的计数不能代替已确认的内容',()=>{
  const {archive,store,journal,notebook,kv}=setup();
  journal.importText(JSON.stringify([record]));
  const local={...draft,review:'本机版本'};
  notebook.save(id,local,null);
  const summary=archive.preview(data);
  assert.deepEqual(summary.differences,[{id,local,backup:draft}]);
  notebook.save(id,{...local,review:'又有新进展'},store.getItem(key));
  assert.deepEqual(archive.preview(data).counts,summary.counts);
  const before=new Map(kv);
  assert.throws(()=>archive.restore(data,summary),/重新预览/);
  assert.deepEqual(kv,before);
  const plan=archive.preview(data);
  assert.equal(archive.restore(data,plan).starsAdded,3);
  assert.equal(notebook.note(id).review,'又有新进展');
});

test('备份里的明文笔记副本保留用户的原始字形，标记符号按文字导出',()=>{
  const text=Notes.markdown('乾为天','977777',{...draft,idea:'简繁並列\n[tag]<b> & *'});
  assert.ok(text.includes('简繁並列'));
  assert.ok(text.includes('\\[tag\\]\\<b\\> \\& \\*'));
  assert.ok(!text.includes('<b>'));
});
