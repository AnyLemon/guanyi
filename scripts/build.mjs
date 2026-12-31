import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import Yi from '../src/engine.js';

const path = name => new URL('../' + name, import.meta.url);
const load = name => readFileSync(path('data/' + name + '.json'), 'utf8');
const data = name => JSON.parse(load(name));
assert.equal(createHash('sha256').update(load('source')).digest('hex'),
  'c35912ec113c35a79aa93f5912f2dd7421516869c6518f157f2e3a1e10e8397a', '底本已变动，需重新校核订正表。');
const raw = data('source');
const focus = data('focus');
const texts = data('commentary-edits');
const notes = data('notes');
const meanings = data('meanings');
assert.equal(Object.keys(meanings).length,64);
const scenarios = data('scenarios');
assert.equal(Object.keys(scenarios).length,64);
const guides = data('lines');
const practice=data('practice');
assert.equal(Object.keys(practice).length,64);
const examples=new Set(), questions=new Set();
const corrections = data('corrections');
const special = {
  1: {label:'用九', image:'用九，天德不可为首也。', text:'见群龙无首，吉。', guide:'群龙各有本领，谁也不以首领自居。六爻皆变时，可再想想如何让大家都有发挥的余地。'},
  2: {label:'用六', image:'用六永贞，以大终也。', text:'利永贞。', guide:'在变化中仍能长久地守正。六爻皆变时，可再想想哪些原则值得一直坚持。'}
};
assert.equal(notes.length,64);
assert.equal(Object.keys(focus).length,64);
for (const [id, patch] of Object.entries(texts)) {
  assert.ok(raw[id-1] && String(raw[id-1].id)===id);
  for (const key of Object.keys(patch)) assert.ok(['tuan','image','lines'].includes(key));
  for (const pos of Object.keys(patch.lines ?? {})) assert.match(pos,/^[1-6]$/);
}
assert.equal(Object.keys(guides).length,64);
const textOK = str => typeof str === 'string' && str.trim().length > 0 && !/[<>�□]|undefined|象曰/.test(str);
const book = raw.map((g, i) => {
  const { id, name, fullName, guaXiang:bits, upperGua:upper, lowerGua:lower } = g;
  const note = notes[i];
  assert.equal(id,i+1);
  assert.equal(id,note.id);
  assert.equal(name,note.name);
  const meaning = meanings[name];
  assert.ok(Object.hasOwn(meanings,name) && textOK(meaning), name+'卦缺少卦辞大意');
  assert.equal(Yi.trigrams[bits.slice(0,3)], lower);
  assert.equal(Yi.trigrams[bits.slice(3)], upper);
  const judgment = corrections[id + '.0'] ?? g.guaCi;
  assert.ok([name, fullName, judgment, note.keyword, note.guide, note.question].every(textOK), '第' + id + '卦内容缺失');
  assert.equal(g.yaoCi.length,6);
  assert.equal(guides[id].length,6);
  const lines = g.yaoCi.map((item, j) => {
    const label = Yi.lineName(bits,j);
    assert.equal(item.position,label, name + label);
    const text = corrections[id + '.' + (j+1)] ?? item.content.split('象曰')[0].trim();
    const guide = guides[id][j];
    assert.ok(textOK(text) && textOK(guide), name+label+'爻辞不完整');
    const image = texts[id]?.lines?.[j+1] ?? item.content.split('象曰：')[1]?.trim();
    assert.ok(textOK(image), name+label+' 缺少小象');
    return {label, text, guide, image};
  });
  const tuan = (texts[id]?.tuan || g.tuanZhuan).split('象曰：')[0].replace(/\s/g,'');
  const image = (texts[id]?.image || g.xiangZhuan).replace(/\s/g,'');
  assert.ok([tuan,image,focus[name]].every(textOK),name+'卦传文或提示缺失');
  assert.ok(['work','love','relation','study','family','growth','team','choice'].every(k=>textOK(scenarios[id][k])));
  const readings=special[id]?[...lines,special[id]]:lines;
  assert.equal(Object.keys(practice[id]).length,readings.length,name+'卦的逐爻练习数量不符');
  for(const item of readings){
    const detail=practice[id][item.label];
    const where=name+'卦'+item.label;
    assert.ok(detail && textOK(detail.example) && detail.example.endsWith('。'),where+'缺少生活举例');
    assert.ok(textOK(detail.ask) && detail.ask.endsWith('？'),where+'缺少自省问题');
    assert.ok(!examples.has(detail.example) && !questions.has(detail.ask),where+'练习重复');
    examples.add(detail.example);
    questions.add(detail.ask);
    item.practice={example:detail.example,ask:detail.ask};
  }
  return {...note, focus:focus[name], tuan, image, palace:g.gongName, fullName, bits, upper, lower, judgment, meaning, lines, scenarios:scenarios[id], special: special[id]};
});
assert.equal(examples.size,386);
Yi.create(book);
mkdirSync(path('dist/'),{recursive:true});
copyFileSync(path('LICENSE'),path('dist/LICENSE.txt'));
copyFileSync(path('data/LICENSE-yijing-data.txt'),path('dist/LICENSE-yijing-data.txt'));
const site = JSON.parse(readFileSync(path('scripts/site.json'), 'utf8'));
const {version:release}=JSON.parse(readFileSync(path('package.json'),'utf8'));
assert.match(release,/^\d+\.\d+\.\d+$/);
for (const file of site.static) {
  if(file==='index.html'){
    const html=readFileSync(path('src/index.html'),'utf8');
    writeFileSync(path('dist/index.html'),html.replace('<html ',`<html data-version="${release}" `));
  } else copyFileSync(path('src/'+file),path('dist/'+file));
}
writeFileSync(path('dist/book.js'), '// Based on yijing-data © 2026 guan, MIT. See LICENSE-yijing-data.txt\n' +
  'globalThis.Book = [\n' + book.map(g => JSON.stringify(g)).join(',\n') + '\n];\n' +
  'globalThis.Vocabulary = ' + JSON.stringify(data('glossary')) + ';\n');
console.log('已生成 64 卦、384 条爻辞与导读、2 条乾坤附辞及 386 组生活举例与自省问题。');
// Keep one complete, immutable public site per worker. A partial deploy will
// fail integrity checks at install time, preserving the previous offline version.
const worker=readFileSync(path('src/sw.js'),'utf8');
const assets=[...site.static,...site.generated].filter(n=>n!=='sw.js').map(name=>
  [name,'sha256-'+createHash('sha256').update(readFileSync(path('dist/'+name))).digest('base64')]);
const version=createHash('sha256').update(worker).update(JSON.stringify(assets)).digest('hex').slice(0,24);
writeFileSync(path('dist/sw.js'),worker.replace('__GUANYI_VERSION__',version)
  .replace('__GUANYI_FILES__',()=>JSON.stringify(assets)));
