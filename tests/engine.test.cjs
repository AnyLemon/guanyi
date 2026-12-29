'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Yi = require('../dist/engine.js');
require('../dist/book.js');
const { Book, Vocabulary } = globalThis;
const { read } = Yi.create(Book);

// 来自 docs/起卦规则与校验.md。独立于生产卦表，按下卦取行、上卦取列。
const matrix = [
  [ 1, 43, 14, 34,  9,  5, 26, 11],
  [10, 58, 38, 54, 61, 60, 41, 19],
  [13, 49, 30, 55, 37, 63, 22, 36],
  [25, 17, 21, 51, 42,  3, 27, 24],
  [44, 28, 50, 32, 57, 48, 18, 46],
  [ 6, 47, 64, 40, 59, 29,  4,  7],
  [33, 31, 56, 62, 53, 39, 52, 15],
  [12, 45, 35, 16, 20,  8, 23,  2],
];
const order = '乾 坤 屯 蒙 需 讼 师 比 小畜 履 泰 否 同人 大有 谦 豫 随 蛊 临 观 噬嗑 贲 剥 复 无妄 大畜 颐 大过 坎 离 咸 恒 遁 大壮 晋 明夷 家人 睽 蹇 解 损 益 夬 姤 萃 升 困 井 革 鼎 震 艮 渐 归妹 丰 旅 巽 兑 涣 节 中孚 小过 既济 未济'.split(' ');

test('64 卦的卦序、上下卦、全名和自下而上的阴阳编码与查表一致', () => {
  const trigrams = '乾兑离震巽坎艮坤';
  const elements = '天泽火雷风水山地';
  const code = i => (7 - i).toString(2).padStart(3, '0');
  assert.deepEqual(Book.map(g => g.name), order);
  matrix.forEach((row, lo) => row.forEach((id, hi) => {
    const g = Book[id - 1];
    assert.equal(g.id, id);
    assert.equal(g.lower, trigrams[lo], g.name);
    assert.equal(g.upper, trigrams[hi], g.name);
    assert.equal(g.bits, code(lo) + code(hi), g.name);
    assert.equal(Yi.trigrams[code(lo)], trigrams[lo]);
    assert.equal(g.fullName, lo === hi ? g.name + '为' + elements[hi] :
      elements[hi] + elements[lo] + g.name);
  }));
});

const vectors = [
  // 输入，卦序，动爻位置（从 1 起），之卦序，附辞
  ['777888', 11, '', null], ['888777', 12, '', null],
  ['788878', 3, '', null], ['878788', 40, '', null],
  ['988888', 24, '1', 2], ['777779', 1, '6', 43],
  ['898767', 64, '25', 12], ['789698', 63, '345', 51],
  ['996677', 61, '1234', 33], ['966967', 21, '12345', 57],
  ['696969', 64, '123456', 63],
  ['999999', 1, '123456', 2, '用九'], ['666666', 2, '123456', 1, '用六'],
];
for (const [input, id, positions, nextId, label] of vectors) {
  test('验收 ' + input + ' · ' + order[id - 1] + (nextId ? '之' + order[nextId - 1] : '静卦'), () => {
    const { base, moving, next, special } = read(Yi.parse(input));
    assert.equal(base.id, id);
    assert.equal(moving.map(i => i + 1).join(''), positions);
    assert.equal(next && next.id, nextId);
    assert.equal(special?.label, label);
    if (input === '789698') {
      assert.deepEqual(moving.map(i => base.lines[i].label), ['九三', '六四', '九五']);
    }
  });
}

test('穷举 4096 种记录，每一对本卦和变后图形恰对应一条记录', () => {
  // 反向构造输入：两图对应位的组合 00、01、10、11 分别为 8、6、9、7。
  const totals = { '00': 8, '01': 6, '10': 9, '11': 7 };
  const inputs = new Set();
  const counts = Array(7).fill(0);
  for (const before of Book) for (const after of Book) {
    const values = [...before.bits].map((b, i) => totals[b + after.bits[i]]);
    const key = values.join('');
    inputs.add(key);
    const changed = [0, 1, 2, 3, 4, 5].filter(i => before.bits[i] !== after.bits[i]);
    const result = read(Object.freeze(values));
    assert.equal(result.base.id, before.id, key);
    assert.deepEqual(result.moving, changed, key);
    assert.equal(result.next && result.next.id, before === after ? null : after.id, key);
    const expected = key === '999999' ? '用九' : key === '666666' ? '用六' : null;
    assert.equal(result.special && result.special.label, expected, key);
    counts[result.moving.length]++;
  }
  assert.equal(inputs.size, 4096);
  assert.deepEqual(counts, [64, 384, 960, 1280, 960, 384, 64]);
});

test('三钱八种组合逐一计分，6 至 9 的种类数为 1、3、3、1', () => {
  const coins = ['222', '223', '232', '322', '233', '323', '332', '333'];
  assert.deepEqual(coins.map(c => Yi.total([...c].map(Number))), [6, 7, 7, 7, 8, 8, 8, 9]);
  assert.deepEqual(Yi.names, ['老阴', '少阳', '少阴', '老阳']);
  assert.deepEqual(Yi.positions, ['初爻', '二爻', '三爻', '四爻', '五爻', '上爻']);
  assert.doesNotThrow(() => Yi.total(Yi.toss()));
});

test('手录允许全角数字、空白和常用分隔符，拒绝长度或取值错误', () => {
  assert.deepEqual(Yi.parse('７，8、９, 6\n９ ８'), [7, 8, 9, 6, 9, 8]);
  for (const text of ['', '77777', '7777777', '777775', '777７7０', '7x77777', '789.698', null]) {
    assert.throws(() => Yi.parse(text), /六个数字/);
  }
  for (const values of [null, '777777', [], Array(6), [7,7,7,7,7], [7,7,7,7,7,7,7],
    ...[5, 10, 6.5, '7', NaN, null].map(v => [v,7,8,9,6,7])]) {
    assert.throws(() => read(values), /爻值无效/);
  }
  for (const coins of [null, '222', [2,2], [2,2,3,3], Array(3), [2,3,'2'], [2,2,4], [2,3,2.5]]) {
    assert.throws(() => Yi.total(coins), /三枚铜钱/);
  }
  assert.throws(() => Yi.create(Book.slice(1)), /卦表/);
  assert.throws(() => Yi.create([Book[1], ...Book.slice(1)]), /卦表/);
});

function readable(text, location) {
  assert.equal(typeof text, 'string', location);
  assert.match(text, /\p{Script=Han}/u, location);
  assert.doesNotMatch(text, /[<>�□〔〕]|undefined|象曰|待补|占位/, location);
}

test('64 组卦辞、导读和问题，384 组爻名、爻辞和独立白话提示', () => {
  const guides = new Set();
  const notes = require('../data/notes.json');
  const lineNotes = require('../data/lines.json');
  for (const g of Book) {
    assert.ok(g.judgment.startsWith(g.name + '：'), g.name);
    readable(g.judgment, g.name);
    for (const field of ['guide', 'question', 'keyword']) {
      readable(g[field], g.name);
      assert.equal(g[field], notes[g.id - 1][field]);
    }
    assert.match(g.question, /？$/);
    assert.equal(g.lines.length, 6, g.name);
    g.lines.forEach(({ label, text, guide }, i) => {
      const expected = (g.bits[i] === '1' ? ['初九','九二','九三','九四','九五','上九'] :
        ['初六','六二','六三','六四','六五','上六'])[i];
      assert.equal(label, expected, g.name);
      assert.equal(Yi.lineName(g.bits, i), expected, g.name);
      readable(text, g.name + label);
      readable(guide, g.name + label);
      assert.equal(guide, lineNotes[g.id][i], g.name + label);
      guides.add(guide);
    });
  }
  assert.equal(guides.size, 384);
});

test('用九、用六是独立附辞，检查附辞原文与导读', () => {
  assert.deepEqual(Book.filter(g => g.special).map(g => g.id), [1, 2]);
  for (const [input, label, text] of [['999999','用九','见群龙无首，吉。'], ['666666','用六','利永贞。']]) {
    const { special } = read(Yi.parse(input));
    assert.equal(special.label, label);
    assert.equal(special.text, text);
    readable(special.guide, label);
  }
});

test('订正表逐条生效，不再出现底本中的常见错字和缺字标记', () => {
  const fixes = require('../data/corrections.json');
  assert.equal(Object.keys(fixes).length,38);
  for (const [key, text] of Object.entries(fixes)) {
    const [id, index] = key.split('.').map(Number);
    const g = Book[id - 1];
    assert.equal(index ? g.lines[index - 1].text : g.judgment, text, key);
  }
  assert.equal(Book[0].lines[1].text, '见龙在田，利见大人。');
  assert.equal(Book[1].lines[5].text, '龙战于野，其血玄黄。');
  assert.match(Book[3].judgment, /初筮告/);
  assert.match(Book[28].lines[2].text, /入于坎窞/);
  assert.match(Book[47].lines[2].text, /井渫不食/);
  assert.match(Book[53].lines[5].text, /士刲羊无血/);
});

test('64 条卦辞、384 条爻辞及 2 条附辞均有字词可点，每个词条都能匹配', () => {
  const { terms } = require('../src/reading.js');
  assert.deepEqual(Vocabulary, require('../data/glossary.json'));
  const corpus = Book.flatMap(g => [g.judgment, ...g.lines.map(l => l.text),
    ...(g.special ? [g.special.text] : [])]);
  assert.equal(corpus.length, 450);
  const words = Object.keys(Vocabulary);
  assert.ok(words.length >= 120);
  // 按页面的最长词匹配规则检查，防止短词只出现在卦名里或被长词完全遮住。
  const matched = new Set();
  for (const text of corpus) {
    const links = terms(text, Vocabulary).filter(token => token.meaning);
    assert.ok(links.length, '缺少可点字词：' + text);
    for (const token of links) matched.add(token.text);
  }
  for (const term of words) {
    readable(Vocabulary[term], term);
    assert.ok(matched.has(term), '未在经文中展示：' + term);
  }
  for (const term of ['不利有攸往', '不利涉大川', '勿用有攸往', '无不利', '勿用', '蕃庶', '说輹', '衣袽']) {
    assert.ok(Object.hasOwn(Vocabulary, term), term);
  }
});
