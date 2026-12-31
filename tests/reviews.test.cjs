'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Notes=require('../src/notebook.js');
const Records=require('../src/records.js');
const {simple}=require('../src/characters.js');

function setup(){
  const data=new Map();
  const storage={
    getItem:k=>data.get(k)??null,
    setItem:(k,v)=>data.set(k,v),
    removeItem:k=>data.delete(k)
  };
  const journal=Records.create(storage);
  return {storage,journal,notebook:Notes.create(storage,journal)};
}
const make=(date='',review='')=>({idea:'想一想',tags:'',date,review});

test('复盘快捷日期按本地日历跨月、跨年和闰日计算，不改动传入的时间',()=>{
  const cases=[
    [new Date(2026,11,31,23,59),0,'2026-12-31'],
    [new Date(2026,11,31,23,59),7,'2027-01-07'],
    [new Date(2024,0,30,14,20),30,'2024-02-29'],
    [new Date(2025,0,30,14,20),30,'2025-03-01'],
    [new Date(2026,2,7,23,59),7,'2026-03-14'],
    [new Date(2026,9,31,0,1),7,'2026-11-07']
  ];
  for(const [date,days,expected] of cases){
    const original=date.getTime();
    assert.equal(Notes.afterDays(days,date),expected);
    assert.equal(date.getTime(),original);
  }
});

test('计划日期到达即待复盘，空白进展不算完成，有进展则优先归为已复盘',()=>{
  const today='2026-12-31';
  assert.equal(Notes.state(Notes.decode(null),today),'empty');
  assert.equal(Notes.state(make(),today),'noted');
  assert.equal(Notes.state(make(today),today),'due');
  assert.equal(Notes.state(make('2026-12-01',' \n '),today),'due');
  assert.equal(Notes.state(make('2027-01-01'),today),'scheduled');
  assert.equal(Notes.state(make('2027-01-01','改了做法'),today),'done');
});

test('同码多条卦记按记录区分，待复盘先按到期日排序再分页，简繁笔记检索不泄露正文',()=>{
  const {journal,notebook,storage}=setup();
  const rows=Array.from({length:7},(_,i)=>({date:1750000000000+i,code:'977777'}));
  journal.importText(JSON.stringify(rows));
  const ids=rows.map(r=>r.date+'-'+r.code);
  for(const [i,n] of [make('2026-01-01'),make('2026-12-31'),make('2026-01-15'),make('2027-01-01'),
    {...make('2026-12-31','準備 聯繫好友'),tags:'阅读'}].entries())notebook.save(ids[i],n,null);
  storage.setItem(Notes.notePrefix+ids[5],'bad');
  const index=Notes.reviews(journal.list(),notebook.note,'2026-12-31',s=>Records.normalize(simple(s)));
  assert.equal(index.get(ids[5]).state,'invalid');
  assert.equal(index.due,3);
  const due=journal.page('',2,id=>index.filter(id,'due'),index.matches,index.earliest);
  assert.deepEqual(due.rows.map(r=>r.id),[ids[0],ids[2]]);
  assert.equal(due.matched,3);
  assert.deepEqual(journal.list().map(r=>r.id),[...ids].reverse());
  assert.equal(journal.page('',16,id=>index.filter(id,'noted')).matched,5);
  for(const word of ['联系好友','阅读']){
    const filtered=journal.page(word,16,id=>index.filter(id,'done'),index.matches);
    assert.deepEqual(filtered.rows.map(r=>r.id),[ids[4]]);
    assert.doesNotMatch(JSON.stringify(filtered),/閱讀|阅读|聯繫/);
  }
  assert.equal(journal.page('好友',16,id=>index.filter(id,'due'),index.matches).matched,0);
});

test('删除笔记失败或另一页在删除期间写入，恢复关联卦记并保留其他记录',()=>{
  for(const reason of ['denied','modified']){
    const {journal,notebook,storage}=setup();
    const {id}=journal.save('789698');
    notebook.save(id,make(),null);
    const raw=notebook.raw(id);
    const other={date:1700000000000,code:'777777'};
    const changed=JSON.stringify(make('2027-01-01','另一页刚写的内容'));
    if(reason==='denied'){
      storage.removeItem=()=>{throw Error('denied');};
    }else{
      const write=storage.setItem;
      let first=true;
      storage.setItem=(key,value)=>{
        write(key,value);
        if(first && key===Records.key){
          first=false;
          write(Records.key,JSON.stringify([other]));
          write(Notes.notePrefix+id,changed);
        }
      };
    }
    assert.throws(()=>notebook.remove(id,raw),/已恢复卦记/);
    assert.equal(journal.hasId(id),true);
    if(reason==='modified')assert.equal(journal.has(other.code),true);
    assert.equal(notebook.raw(id),reason==='denied'?raw:changed);
  }
});
