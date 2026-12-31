'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const YiRecords = require('../src/records.js');

const key = 'guanyi.records.v1';
const first = { date: 1750000000000, code: '977777' };
const later = { date: 1750000000010, code: '789698' };
const other = { date: later.date, code: '999999' };
function store(text = null) {
  return {
    text, writes: 0,
    getItem(name) { assert.equal(name, key); return this.text; },
    setItem(name, next) { assert.equal(name, key); this.writes++; this.text = next; }
  };
}

test('卦记浏览器全局对象与 CommonJS 导出同一接口，旧数组可直接读取', () => {
  assert.equal(globalThis.YiRecords, YiRecords);
  const storage = store(JSON.stringify([first, later, other, later]));
  const records = YiRecords.create(storage);
  const rows = records.list();
  assert.deepEqual(rows.map(({date, code})=>({date, code})), [later, other, first]);
  assert.equal(new Set(rows.map(r=>r.id)).size, 3);
  assert.equal(storage.writes, 0);
  assert.equal(records.remove(rows[0].id), true);
  assert.equal(records.remove(rows[0].id), false);
  assert.equal(storage.writes, 1);
  assert.deepEqual(JSON.parse(storage.text), [other, first]);
});

test('保存同一卦时按独立记录处理，返回值和列表不能改动已有记录', t => {
  t.mock.method(Date, 'now', () => first.date);
  const storage = store();
  const records = YiRecords.create(storage);
  assert.deepEqual(records.list(), []);
  const a = records.save(first.code);
  const b = records.save(first.code);
  assert.notEqual(a.id, b.id);
  assert.deepEqual(records.list(), [b, a]);
  a.code='666666';
  records.list()[0].code='777777';
  assert.deepEqual(records.list().map(r => r.code), [first.code, first.code]);
  for (const row of JSON.parse(storage.text)) assert.deepEqual(Object.keys(row), ['date','code']);
});

test('备份与导入仅保留时间和爻值，不写入问题、批注、id 或其他字段', () => {
  const storage = store(JSON.stringify([{...first, question:'不应出现'}]));
  const records = YiRecords.create(storage);
  assert.deepEqual(JSON.parse(records.exportText()), [first]);
  assert.deepEqual(records.importText('\uFEFF'+JSON.stringify([{...later, id:'不安全', note:'批注', question:'问题'}])),
    {added:1, skipped:0});
  assert.deepEqual(JSON.parse(storage.text), [later, first]);
  assert.deepEqual(JSON.parse(records.exportText()), [later, first]);
  const target = YiRecords.create(store());
  target.importText(records.exportText());
  assert.deepEqual(target.list(), records.list());
});

test('同一份备份内及与本机间均去重，空数组和重复导入不会写入', () => {
  const storage = store(JSON.stringify([first]));
  const records = YiRecords.create(storage);
  const backup = JSON.stringify([first, other, later, other]);
  assert.deepEqual(records.importText(backup), {added:2,skipped:2});
  assert.deepEqual(records.importText(backup), {added:0,skipped:4});
  assert.deepEqual(records.importText('[]'), {added:0,skipped:0});
  assert.equal(storage.writes, 1);
  assert.deepEqual(JSON.parse(storage.text), [other, later, first]);
});

test('畸形 JSON、非法时间、缺失字段、超限等都整批拒绝，保留原始数据', () => {
  const storage = store(JSON.stringify([first]));
  const records = YiRecords.create(storage);
  const badRows = [null, {}, '977777', true, {code:'977777'}, {date:1},
    ...[0,-1,1.1,'1670000000000',8640000000000000].map(date=>({...first,date}))];
  for (const code of [undefined, '', '97777', '577777','9999999', '977777\n', '９７７７７７',null,977777,['777777']]) {
    assert.throws(()=>records.save(code), /爻值/);
    badRows.push({...first,code});
  }
  for (const bad of badRows) {
    assert.throws(()=>records.importText(JSON.stringify([later, bad])), /第 2 条/);
  }
  for (const text of [null, [], 'null', 'false', '{}', '', '[', ' '.repeat(2097153),JSON.stringify(Array(20001).fill(first))]) {
    assert.throws(()=>records.importText(text), /备份|导入/);
  }
  assert.equal(storage.writes, 0);
  assert.equal(storage.text, JSON.stringify([first]));
});

test('本机数据损坏时不静默过滤，也不因保存、导入、删除而丢失', () => {
  for (const text of ['', '{', 'null', '{}', '[{"date":1,"code":"123456"}]',JSON.stringify([first,null])]) {
    const storage = store(text);
    const records = YiRecords.create(storage);
    for (const attempt of [records.list,records.exportText,()=>records.save(later.code),
      ()=>records.remove(first.date+'-'+first.code),()=>records.importText(JSON.stringify([later]))]) {
      assert.throws(attempt, /本机卦记格式异常/);
    }
    assert.equal(storage.writes,0);
    assert.equal(storage.text,text);
  }
});

test('读取禁用、写入禁用、存储空间不足均有中文提示，失败后仍能读取原记录', () => {
  for (const blocked of [null,undefined,{getItem(){throw new Error('SecurityError');}}]) {
    const records = YiRecords.create(blocked);
    assert.throws(records.list,/存储权限/);
    assert.throws(()=>records.save(later.code),/存储权限/);
  }
  const storage = store(JSON.stringify([first]));
  const records = YiRecords.create(storage);
  storage.setItem = () => {throw new Error('SecurityError');};
  assert.throws(()=>records.save(later.code),/写入/);
  storage.setItem = () => {throw Object.assign(new Error(), {name:'QuotaExceededError'});};
  assert.throws(()=>records.importText(JSON.stringify([later])),/空间不足/);
  assert.throws(()=>records.remove(records.list()[0].id),/空间不足/);
  assert.deepEqual(JSON.parse(records.exportText()),[first]);
});

test('分页按时间排列，支持本卦、之卦及全角分隔数字，搜索结果与缓存隔离', () => {
  const storage = store(JSON.stringify([first, later, first, other]));
  const names = {
    '977777': ['乾为天','天风姤'],
    '789698': ['水火既济','震为雷'],
    '999999': ['乾为天','坤为地']
  };
  const records = YiRecords.create(storage, code => names[code]);
  assert.equal(YiRecords.key, key);
  assert.deepEqual(records.page(), {rows: records.list(), total:3, matched:3});
  const page = records.page('乾卦', 1);
  assert.equal(page.total, 3);
  assert.equal(page.matched, 2);
  assert.deepEqual(page.rows, [records.list()[1]]);
  page.rows[0].code = '666666';
  assert.deepEqual(records.page('乾', 2).rows, records.list().slice(1));
  assert.deepEqual(records.page('姤').rows, [records.list()[2]]);
  assert.deepEqual(records.page('９，７、７ ７ ７ ７').rows, [records.list()[2]]);
  assert.deepEqual(records.page('坎'), {rows:[], total:3, matched:0});
  assert.deepEqual(records.page('', 0), {rows:[], total:3, matched:3});
  assert.equal(storage.writes, 0);
});

test('两万条卦记按六位数字复用解析，完整导出能再导入，满额时不会截断', () => {
  const input = Array.from({length:20000}, (_, i) => ({
    date:first.date+i, code:i%2 ? '777777' : '888888'
  }));
  let calls = 0;
  const storage = store(JSON.stringify(input));
  const records = YiRecords.create(storage, code => {
    calls++;
    return [code === '777777' ? '乾为天' : '坤为地', undefined];
  });
  assert.equal(records.page('777', 16).matched, 10000);
  assert.equal(records.page('', 16).rows.length, 16);
  assert.equal(calls, 0);
  assert.equal(records.page('天', 16).matched, 10000);
  assert.equal(records.page('天', 32).rows.length, 32);
  assert.equal(records.page('地', 16).matched, 10000);
  assert.equal(calls, 2);
  assert.throws(() => records.save(first.code), /存满/);
  assert.throws(() => records.importText(JSON.stringify([first])), /超过/);
  assert.equal(storage.writes, 0);
  assert.equal(records.list().length, 20000);
  const backup = records.exportText();
  assert.ok(Buffer.byteLength(backup) <= 2097152);
  const target = YiRecords.create(store());
  assert.deepEqual(target.importText(backup), {added:20000, skipped:0});
  assert.equal(target.exportText(), backup);
});

test('同一存储的其他页面增删、清空、损坏或拒绝读取时不返回陈旧缓存', () => {
  const storage = store(JSON.stringify([first]));
  const a = YiRecords.create(storage);
  const b = YiRecords.create(storage);
  const id = a.page().rows[0].id;
  assert.equal(a.hasId(id), true);
  const added = b.save(first.code);
  assert.equal(a.page().matched, 2);
  assert.equal(b.remove(id), true);
  assert.equal(a.hasId(id), false);
  assert.equal(a.has(first.code), true);
  assert.deepEqual(a.page().rows, [added]);
  storage.text = null;
  assert.equal(a.has(first.code), false);
  assert.equal(a.page().matched, 0);
  storage.text = 'not json';
  assert.throws(() => a.page(), /格式异常/);
  storage.text = JSON.stringify([later]);
  assert.deepEqual(JSON.parse(a.exportText()), [later]);
  storage.getItem = () => { throw new Error('SecurityError'); };
  assert.throws(() => a.page(), /存储权限/);
});

test('检查合并期间出现的其他页面改动，拒绝覆盖，重试时读取新版本', () => {
  const storage = store(JSON.stringify([first]));
  const records = YiRecords.create(storage);
  let calls = 0;
  storage.getItem = function () {
    if (++calls === 2) this.text = JSON.stringify([later]);
    return this.text;
  };
  assert.throws(() => records.importText(JSON.stringify([other])), /其他页面/);
  assert.equal(storage.writes, 0);
  assert.deepEqual(JSON.parse(records.exportText()), [later]);
  assert.deepEqual(records.importText(JSON.stringify([other])), {added:1, skipped:0});
  assert.deepEqual(JSON.parse(records.exportText()), [later, other]);
});

test('设备时间无效和 UTF-8 字节数超限均不会破坏原记录', t => {
  const storage = store(JSON.stringify([first]));
  const records = YiRecords.create(storage);
  t.mock.method(Date, 'now', () => 0);
  assert.throws(() => records.save('666666'), /时间/);
  const large = JSON.stringify([{...later, note:'字'.repeat(700000)}]);
  assert.ok(large.length < 2097152);
  assert.throws(() => records.importText(large), /过大/);
  assert.equal(storage.writes, 0);
  assert.deepEqual(JSON.parse(records.exportText()), [first]);
});

test('普通 JSON 只在确认后写入，预览期间本机发生改动则要求重选',()=>{
  const storage=store(JSON.stringify([first]));
  const records=YiRecords.create(storage);
  const plan=records.planImport(JSON.stringify([later,first,later]));
  assert.equal(plan.oldest,first.date);
  assert.equal(plan.newest,later.date);
  assert.deepEqual([plan.total,plan.added,plan.skipped],[3,1,2]);
  assert.equal(storage.writes,0);
  storage.text=JSON.stringify([other]);
  assert.throws(()=>plan.commit(),/其他页面/);
  assert.equal(storage.writes,0);
  assert.deepEqual(JSON.parse(records.exportText()),[other]);
});
