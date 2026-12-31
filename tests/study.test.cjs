'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('../dist/book.js');
const Yi=require('../src/engine.js');
const {read}=Yi.create(Book);
const {selection,priorities,frames,position}=require('../src/reading.js');

test('4096 种卦象的导读、取辞与逐步变爻使用相同的本卦和之卦',()=>{
  for(let n=0;n<4096;n++){
    const values=Array.from({length:6},(_,i)=>6+((n>>(2*i))&3));
    const code=values.join('');
    const result=read(values);
    const {base,next,moving,special}=result;
    const changes=[],fixed=[];
    values.forEach((v,i)=>(v===6||v===9?changes:fixed).push(i));
    const guide=priorities(result);
    const expected=[
      [[base,-1]],[[base,changes[0]]],[[base,changes[1]],[base,changes[0]]],
      [[base,-1],[next,-1]],[[next,fixed[0]],[next,fixed[1]]],[[next,fixed[0]]],
      special?[[base,6]]:[[next,-1]]
    ][changes.length];
    assert.deepEqual(guide.items.map(({g,index})=>[g.id,index]),expected.map(([g,i])=>[g.id,i]),code);
    const refs=selection(result);
    assert.equal(guide.title,refs[0]);
    guide.items.forEach(({g,line,index},i)=>{
      const expected=index===-1?g.judgment:index===6?g.special.text:g.lines[index].text;
      assert.equal(line?line.text:g.judgment,expected);
      assert.ok(refs[i+1].includes(expected));
    });
    const demo=frames(result);
    assert.equal(demo[0].bits,base.bits);
    assert.equal(demo[0].index,null);
    assert.equal(demo.at(-1).bits,(next||base).bits,code);
    assert.deepEqual(demo.slice(1).map(s=>s.index),changes);
    for(const [i,step] of demo.slice(1).entries()){
      const changed=[...step.bits].map((bit,j)=>bit===demo[i].bits[j]?-1:j).filter(j=>j!==-1);
      assert.deepEqual(changed,[step.index]);
    }
    assert.deepEqual(moving,changes);
    assert.equal(values.join(''),code);
  }
});

test('爻位从底部起算，二五居中，乾坤附辞没有第七个爻位',()=>{
  for(const g of Book){
    for(const [i,line]of g.lines.entries()){
      const text=position(g,i);
      assert.ok(text.startsWith(line.label));
      assert.ok(text.includes(i<3?'下卦'+g.lower:'上卦'+g.upper));
      assert.equal(text.includes('中位'),i===1||i===4);
      assert.ok(text.includes(g.bits[i]==='1'?'阳爻':'阴爻'));
    }
    if(g.special)assert.match(position(g,6),/附辞/);
  }
});

test('每条爻辞与附辞均有可查字词、对应小象、独立例子和自省问题',()=>{
  const {terms}=require('../src/reading.js');
  const table=require('../data/practice.json');
  const examples=new Set(), questions=new Set();
  for(const g of Book){
    const lines=g.special?[...g.lines,g.special]:g.lines;
    assert.deepEqual(new Set(Object.keys(table[g.id])),new Set(lines.map(l=>l.label)));
    for(const line of lines){
      assert.equal(line.image.length>0,true);
      assert.ok(terms(line.text,Vocabulary).some(t=>t.meaning));
      const {example,ask}=line.practice;
      assert.deepEqual(line.practice,table[g.id][line.label]);
      assert.ok(example.length>=18 && ask.length>=8,g.name+line.label+' '+example+ask);
      assert.doesNotMatch(example+ask,/[<>�□]|undefined|注定|必然|保证成功/);
      assert.ok(!line.guide.includes(example));
      examples.add(example);
      questions.add(ask);
    }
  }
  assert.equal(examples.size,386);
  assert.equal(questions.size,386);
});
