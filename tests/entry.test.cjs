'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Yi=require('../src/engine.js');
const {traditional}=require('../src/characters.js');
const progress=require('../src/progress.js');
require('../dist/book.js');
const {pair}=require('../src/library.js').create(Book);
const {read,fromPair}=Yi.create(Book);

test('按卦名、卦序反查覆盖 64 × 64 组合，动爻顺序与 4096 种爻值一一对应',()=>{
  const codes=new Set();
  for(const a of Book)for(const b of Book){
    const ids=[a.id,b.id];
    assert.deepEqual(pair(a.name+'之'+b.name),ids);
    assert.deepEqual(pair(traditional(a.fullName+'變為'+b.fullName)),ids);
    assert.deepEqual(pair('第'+a.id+'卦 → '+b.id),ids);
    const values=fromPair(...ids);
    codes.add(values.join(''));
    const r=read(values);
    assert.equal(r.base,a);
    assert.equal(r.next,a===b?null:b);
    assert.deepEqual(r.moving,[0,1,2,3,4,5].filter(i=>a.bits[i]!==b.bits[i]));
  }
  assert.equal(codes.size,4096);
  for(const [q,code] of [['乾卦之姤卦','977777'],['１ → ２','999999'],['坤→静卦','888888'],
      ['水火既濟 變 震為雷','789698'],['第六十三卦 -> 五十一','789698']]){
    assert.equal(fromPair(...pair(q)).join(''),code);
  }
});

test('反查要求唯一、完整的两卦，不能把模糊搜索、无之卦或爻名当作有效输入',()=>{
  for(const q of [null,{},'','乾','乾之','之姤','之','乾之姤之坤','1→65','-1→2','0→0',
    '潜龙勿用之震','六二之初六','乾→姤卦初六','qian→kun','1.0→3','静卦→坤','乾'.repeat(90)+'之坤'])
    assert.equal(pair(q),null,String(q));
  for(const bad of [0,-1,65,null,undefined,1.1,'1',true]) {
    assert.throws(()=>fromPair(1,bad),/本卦/);
    assert.throws(()=>fromPair(bad,1),/之卦/);
  }
});

function store(){
  const data=new Map();
  return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
}
test('暂存默认关闭，隔离站点目录，刷新后只恢复有效爻值和未完一掷的钱面',()=>{
  const s=store();
  const p=progress.create(s,'/a/');
  const next=()=>progress.create(s,'/a/index.html');
  const first={kind:'roll',code:'7',coins:[3,2,2]};
  p.update(first);
  assert.equal(s.data.size,0);
  p.set(true,{...first,question:'不写入的提问',note:'笔记',date:17});
  assert.deepEqual([...s.data.values()],['roll:7:322']);
  assert.deepEqual(next().read(),first);
  assert.equal(progress.create(s,'/b/').enabled(),false);
  for(const kind of ['roll','draft','draw','pair','manual']){
    const row={kind,code:'789698',coins:[]};
    p.update(row);
    assert.deepEqual(next().read(),row);
  }
  p.update({kind:'draft',code:'678'});
  assert.equal(next().read().code,'678');
  p.update(null);
  assert.equal(next().enabled(),true);
  assert.equal(next().read(),null);
  p.set(false);
  assert.equal(s.data.size,0);
});

test('拒绝暂存非法数字、错误钱面、陌生字段和不完整结果，读取损坏内容时回到起卦',()=>{
  for(const text of ['roll:','roll:5:223','roll:78:222','roll:8','roll:8:334','draft:012','manual:6',
    'pair:678','draw:6789','draw:777777:222','<img src=x>','unknown:677777','roll:7777777','roll:777777:223']){
    const s=store(), p=progress.create(s,'/test');
    p.set(true);
    s.data.set([...s.data.keys()][0],text);
    const fresh=progress.create(s,'/test');
    assert.equal(fresh.read(),null,text);
    assert.equal(fresh.enabled(),false,text);
  }
  const p=progress.create(store(),'/test');
  for(const invalid of [{kind:'manual',code:'7'},{kind:'draft',code:'9:777'},{kind:'draft',code:9},
    {kind:'roll',code:'9',coins:[3,3,2]},{kind:'pair',code:'666666',coins:[3]}])
    assert.throws(()=>p.set(true,invalid),/暂存/);
});

test('标签页存储不可用时仍能起卦，写入失败清除早先的进度并给出提示',()=>{
  const blocked=progress.create(null,'/test');
  assert.equal(blocked.enabled(),false);
  assert.doesNotThrow(()=>blocked.update({kind:'manual',code:'977777'}));
  assert.throws(()=>blocked.set(true),/无法暂存/);
  const s=store(), p=progress.create(s,'/test');
  p.set(true,{kind:'draft',code:'9'});
  s.setItem=()=>{throw Error('denied')};
  assert.throws(()=>p.update({kind:'draft',code:'97'}),/暂存/);
  assert.equal(p.enabled(),false);
  assert.equal(s.data.size,0);
});
