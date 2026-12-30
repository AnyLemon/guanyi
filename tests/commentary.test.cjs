'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../src/library.js');
const edits = require('../data/commentary-edits.json');
require('../dist/book.js');
const {Book} = globalThis;
const {find,matchText} = L.create(Book);

test('514 段传文按原句、卦名及传文位置精确定位，不影响经文索引',()=>{
  let count=0;
  for (const g of Book) {
    const items=L.commentaries(g);
    assert.equal(items.length,g.id<=2?9:8);
    for(const item of items) {
      const title=g.name+'卦'+item.label;
      for(const entry of [title,item.text,title+item.text]) {
        assert.deepEqual(matchText(g,entry),item,entry);
      }
      assert.deepEqual(find({query:title}),[g],title);
      count++;
    }
  }
  assert.equal(count,514);
  assert.equal(matchText(Book[0],'天行健').index,'image');
  assert.equal(matchText(Book[0],'乾卦彖傳').index,'tuan');
  assert.equal(matchText(Book[0],'自強不息').index,'image');
  assert.equal(matchText(Book[0],'乾小象初九').index,'xiang-0');
  assert.equal(matchText(Book[0],'潜龙勿用').index,0);
  assert.equal(matchText(Book[0],'大象传厚德载物'),null);
  assert.equal(matchText(Book[1],'坤卦小象用六').index,'xiang-6');
});

test('底本与传文订正独立，易混字和乾坤附辞有固定用例',()=>{
  for(const [n,patch] of Object.entries(edits)){
    const g=Book[n-1];
    for(const key of ['tuan','image']) if(patch[key]) assert.equal(g[key],patch[key]);
    for(const [i,s] of Object.entries(patch.lines||{})) assert.equal(g.lines[i-1].image,s);
  }
  assert.match(Book[0].tuan,/大明终始/);
  assert.match(Book[0].special.image,/天德不可为首/);
  assert.match(Book[1].special.image,/以大终/);
  assert.match(Book[3].tuan,/初筮告/);
  assert.match(Book[6].lines[4].image,/弟子舆尸/);
  assert.match(Book[16].image,/向晦/);
  assert.match(Book[25].lines[1].image,/说輹/);
  assert.match(Book[50].lines[0].image,/虩虩/);
});

test('964 段经传的展示字形和索引一致，简繁两种引文可定位至同一处',()=>{
  const {simple,traditional}=require('../src/characters.js');
  let count=0;
  for(const g of Book){
    const originals=[{index:-1,text:g.judgment},
      ...[...g.lines,...(g.special?[g.special]:[])].map((line,index)=>({index,text:line.text})),
      ...L.commentaries(g)];
    for(const {index,text} of originals){
      const displayed=traditional(text);
      assert.equal(traditional(displayed),displayed,text);
      assert.equal(simple(displayed),simple(text),text);
      assert.equal(matchText(g,displayed)?.index,index,text);
      count++;
    }
  }
  assert.equal(count,964);
  assert.equal(traditional('后以财成，干父之蛊，鸿渐于干，贲其须，震惊百里，凶。'),
    '后以財成，幹父之蠱，鴻漸於干，賁其鬚，震驚百里，凶。');
  assert.equal(traditional('系于苞桑，关系，系统，干肉，舍车，旅舍'),'繫於苞桑，關係，系統，乾肉，捨車，旅舍');
});
