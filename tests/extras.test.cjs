const test = require('node:test');
const assert = require('node:assert/strict');
const {read} = (() => {
  require('../dist/book.js');
  return require('../src/engine.js').create(globalThis.Book);
})();
const {selection,relatives} = require('../src/reading.js');
const source = require('../data/source.json');

test('传文完整，互错综与底本卦序一致',()=>{
  for(const g of Book){
    const raw=source[g.id-1];
    assert.deepEqual(relatives(g,Book).map(h=>h.id),[raw.huGua,raw.cuoGua,raw.zongGua]);
    assert.ok(g.tuan && g.image && g.focus && g.lines.every(l=>l.image));
    assert.doesNotMatch(g.tuan,/象曰/);
    assert.match(g.palace,/^[乾兑离震巽坎艮坤]宫$/);
  }
});

test('全部 4096 组爻值取辞，覆盖乾坤用九用六及四五爻变',()=>{
  for(let i=0;i<4096;i++){
    const r=read(Array.from({length:6},(_,j)=>6+((i>>(2*j))&3)));
    const parts=selection(r);
    const n=r.moving.length;
    assert.equal(parts.length,[2,2,3,3,3,2,2][n]);
    assert.ok(parts.every(p=>p && !p.includes('undefined')));
    if(n===6)assert.equal(parts[1],r.special?.text||r.next.judgment);
    if(n===4||n===5)assert.ok(parts[1].includes(r.next.lines.find((_,j)=>!r.moving.includes(j)).text));
  }
});

test('发布的每个脚本都可以解析',()=>{
  const fs=require('node:fs');
  for(const name of fs.readdirSync('dist').filter(n=>n.endsWith('.js'))){
    new (require('node:vm').Script)(fs.readFileSync('dist/'+name,'utf8'),{filename:name});
  }
});
