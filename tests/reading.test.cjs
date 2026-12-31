'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { scenarios, passage, terms, summary } = require('../src/reading.js');
const Yi = require('../src/engine.js');
const source = require('../data/scenarios.json');
require('../dist/book.js');
const { Book, Vocabulary } = globalThis;
const { read } = Yi.create(Book);

function describe(code, topic) {
  const values = Yi.parse(code);
  return summary(read(values), values, topic).split('\n\n');
}

test('64 卦按本卦编号取出 512 条互不重复的情境提示，综合与未知情境显示自问句', () => {
  assert.deepEqual(scenarios, { general:'综合', work:'事业工作', love:'感情婚恋', relation:'人际关系', study:'学业考试', family:'家庭生活', growth:'个人成长', team:'合作创业', choice:'日常选择' });
  assert.equal(Book.length, 64);
  assert.equal(Object.keys(source).length, 64);
  const seen = new Set();
  for (const g of Book) {
    assert.deepEqual(g.scenarios, source[g.id], g.name);
    assert.equal(passage(g, 'general'), g.question);
    assert.equal(passage(g, 'unknown'), g.question);
    assert.equal(passage(g, 'constructor'), g.question);
    for (const topic of Object.keys(scenarios).slice(1)) {
      const text = passage(g, topic);
      const where = g.name + ' · ' + scenarios[topic];
      assert.equal(text, source[g.id][topic], where);
      assert.match(text, /\p{Script=Han}.*？/u, where);
      assert.doesNotMatch(text, /[<>�□]|undefined|待补|占位/, where);
      assert.notEqual(text, g.question, where);
      assert.ok(!seen.has(text), where);
      seen.add(text);
    }
  }
  assert.equal(seen.size, 512);
});

test('64 条卦辞大意独立于生活提示，按卦名对照并在摘录中保留', () => {
  const meanings = require('../data/meanings.json');
  assert.equal(Object.keys(meanings).length, 64);
  assert.equal(new Set(Object.values(meanings)).size, 64);
  for (const g of Book) {
    assert.equal(g.meaning, meanings[g.name]);
    assert.notEqual(g.meaning, g.guide);
    assert.ok(g.meaning.length >= 12);
    assert.doesNotMatch(g.meaning, /[<>�□]|undefined|待补|占位/);
  }
  assert.match(Book[34].meaning,/马匹.*三次.*接见/);
});

test('既济之震的摘要按初至上列出本卦三条动爻，情境沿用本卦', () => {
  const base = Book[62], next = Book[50];
  const parts = describe('789698', 'work');
  assert.deepEqual(parts.slice(0, 5), [
    '观易 · 水火既济 之 震为雷',
    '初爻至上爻　7 8 9 6 9 8',
    '本卦 · 第 63 卦　' + base.judgment, '卦辞大意　' + base.meaning, '生活提示　' + base.guide
  ]);
  const expected = ['九三', '六四', '九五'].flatMap((label, i) => [
    '动爻 · ' + label + '　' + base.lines[i + 2].text,
    '白话　' + base.lines[i + 2].guide
  ]);
  assert.deepEqual(parts.slice(5, -6), expected);
  assert.deepEqual(parts.slice(-6, -1), [
    '之卦 · 第 51 卦　' + next.judgment, '卦辞大意　' + next.meaning, '生活提示　' + next.guide,
    '取辞参考　三爻动，对读两卦卦辞（既济 · 卦辞、震 · 卦辞）',
    '事业工作　' + source[63].work
  ]);
});

test('乾之姤只取初九，切换情境只改变最后的阅读提示', () => {
  const general = describe('977777');
  assert.deepEqual(general.filter(p => p.startsWith('动爻')), ['动爻 · 初九　潜龙勿用。']);
  assert.equal(general.at(-2), '综合　' + Book[0].question);
  for (const topic of ['work', 'relation', 'choice']) {
    const current = describe('977777', topic);
    assert.equal(current.at(-2), scenarios[topic] + '　' + source[1][topic]);
    assert.deepEqual(current.slice(0, -2), general.slice(0, -2));
    assert.equal(current.at(-1), general.at(-1));
  }
  for (const key of ['unknown', 'constructor', '__proto__']) {
    assert.deepEqual(describe('977777', key), general);
  }
});

test('静卦不列动爻、之卦和乾坤附辞', () => {
  for (const g of Book) {
    const code = g.bits.replaceAll('1', '7').replaceAll('0', '8');
    const parts = describe(code);
    assert.equal(parts[0], '观易 · ' + g.fullName + '（静卦）');
    assert.equal(parts[2], '本卦 · 第 ' + g.id + ' 卦　' + g.judgment);
    assert.equal(parts[3], '卦辞大意　' + g.meaning);
    assert.equal(parts[4], '生活提示　' + g.guide);
    assert.equal(parts[5], '综合　' + g.question);
    assert.equal(parts.length, 7);
  }
});

test('仅乾坤六爻全动在六条动爻前另列用九或用六', () => {
  for (const [code, label, base] of [['999999','用九',Book[0]], ['666666','用六',Book[1]]]) {
    const parts = describe(code);
    assert.equal(parts[5], label + '　' + base.special.text);
    assert.equal(parts[6], '白话　' + base.special.guide);
    assert.deepEqual(parts.filter(p => p.startsWith('动爻')),
      base.lines.map(l => '动爻 · ' + l.label + '　' + l.text));
    assert.equal(parts.filter(p => /^用[九六]　/.test(p)).length, 1);
  }
  for (const code of ['696969', '999997', '666668']) {
    assert.ok(!describe(code).some(p => /^用[九六]　/.test(p)), code);
  }
});

test('按当前位置取最长词，跳过卦名，保留相邻词、重复词及原标点', () => {
  const vocab = { '': '忽略空键', 元:'短词', 元亨:'长词', 吉:'吉义', 贞吉:'贞吉义', 贞:'贞义' };
  assert.deepEqual(terms('元亨：元亨贞吉，元亨。贞，吉。', vocab), [
    {text:'元亨：'}, {text:'元亨', meaning:'长词'}, {text:'贞吉', meaning:'贞吉义'},
    {text:'，'}, {text:'元亨', meaning:'长词'}, {text:'。'},
    {text:'贞', meaning:'贞义'}, {text:'，'}, {text:'吉', meaning:'吉义'}, {text:'。'}
  ]);
  assert.deepEqual(terms('', vocab), []);
  assert.deepEqual(terms('潜龙勿用。', {}), [{text:'潜龙勿用。'}]);
});

test('否定和双重否定整词匹配，不误用肯定短句或单字解释', () => {
  const words = ['不利涉大川', '利涉大川', '不利有攸往', '利有攸往', '勿用有攸往',
    '无不利', '不利', '无攸利', '无咎', '无大咎', '无悔'];
  const tokens = terms(words.join('，') + '。', Vocabulary).filter(t => t.meaning);
  assert.deepEqual(tokens, words.map(text => ({text, meaning:Vocabulary[text]})));
});

test('逐字拼回全部 450 段经文，无缺漏或错序，释义与词典一致', () => {
  const corpus = Book.flatMap(g => [g.judgment, ...g.lines.map(l => l.text),
    ...(g.special ? [g.special.text] : [])]);
  assert.equal(corpus.length, 450);
  for (const text of corpus) {
    const tokens = terms(text, Vocabulary);
    assert.equal(tokens.map(t => t.text).join(''), text);
    for (const t of tokens.filter(t => t.meaning)) {
      assert.equal(t.meaning, Vocabulary[t.text], text);
    }
  }
});
