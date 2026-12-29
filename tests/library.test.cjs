'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
require('../dist/book.js');
const book = globalThis.Book;
const library = require('../src/library.js');
const {find,matchText} = library.create(book);
const ids = (query, options = {}) => find({query,...options}).map(g => g.id);

test('卦库导出、空查询、原序及对象身份', () => {
  assert.equal(library, globalThis.YiLibrary);
  assert.deepEqual(find(), book);
  assert.deepEqual(find({query:'　 \t'}), book);
  assert.equal(find({query:'乾'})[0], book[0]);
  assert.deepEqual(ids('没有这条经文'), []);
  assert.deepEqual(ids('。！？'), []);
});

test('按名查卦精确定位，涵盖简繁体、全名、卦符、常用异写', () => {
  const traditional = ('乾 坤 屯 蒙 需 訟 師 比 小畜 履 泰 否 同人 大有 謙 豫 隨 蠱 臨 觀 噬嗑 賁 剝 復 無妄 大畜 頤 大過 坎 離 '+
    '咸 恆 遯 大壯 晉 明夷 家人 睽 蹇 解 損 益 夬 姤 萃 升 困 井 革 鼎 震 艮 漸 歸妹 豐 旅 巽 兌 渙 節 中孚 小過 既濟 未濟').split(' ');
  for (const g of book) {
    for (const name of [g.name,g.fullName,g.name+'卦',traditional[g.id-1],String.fromCodePoint(0x4dbf + g.id)]) {
      assert.deepEqual(ids(name),[g.id],name);
    }
  }
  assert.deepEqual(ids('風澤中孚'), [61]);
  assert.deepEqual(ids('重乾'), [1]);
  assert.deepEqual(ids('習坎卦'), [29]);
  assert.deepEqual(ids('水火既濟卦'), [63]);
  assert.deepEqual(ids('天山遯'), [33]);
  assert.deepEqual(ids('地風昇'), [46]);
});

test('序数检索识别全角、中文和前导零，拒绝越界与错误格式', () => {
  for (const g of book) assert.deepEqual(ids('第' + String(g.id).padStart(3,'0') + '卦'),[g.id]);
  for (const [s,n] of [['第一卦',1],['１',1],['卦序０８',8],['第 ０ ３ 卦',3],['第十',10],
      ['十一',11],['第〇九卦',9],['廿四',24],['三十',30],['第六十四卦',64],['第六十三卦',63]]) {
    assert.deepEqual(ids(s),[n],s);
  }
  for (const s of ['０','-1','0.3','65','第六十五卦','第十十卦','第百卦']) assert.deepEqual(ids(s),[],s);
});

test('卦名读音、同音查找、键盘拼写与全名拼音', () => {
  const spellings = ('qian kun zhun meng xu song shi bi xiaoxu lv tai pi tongren dayou qian yu sui gu lin guan shihe bi bo fu wuwang daxu yi daguo kan li '+
    'xian heng dun dazhuang jin mingyi jiaren kui jian xie sun yi guai gou cui sheng kun jing ge ding zhen gen jian guimei feng lv xun dui huan jie zhongfu xiaoguo jiji weiji').split(' ');
  for (const g of book) {
    assert.ok(find({query:spellings[g.id-1]}).includes(g),g.name);
    assert.ok(find({query:library.pinyin(g.id)}).includes(g),g.name);
    assert.equal(library.pinyin(g.id).split(' ').length,g.name.length);
  }
  for (const [n,s] of [[3,'zhūn'],[8,'bì'],[9,'xiǎo xù'],[10,'lǚ'],[12,'pǐ'],[20,'guàn'],
      [21,'shì hé'],[22,'bì'],[40,'xiè'],[43,'guài'],[44,'gòu'],[52,'gèn'],[61,'zhōng fú']]) {
    assert.equal(library.pinyin(n),s);
  }
  assert.equal(library.pinyin(0),'');
  assert.equal(library.pinyin(65),'');
  for(const [s,expected] of [['qian',[1,15]],['qián',[1]],['qiān',[15]],['qian gua',[1,15]],
      ['kun',[2,47]],['bi',[8,22]],['jian',[39,53]],['yi',[27,42]],['jiě',[40]],['jie',[40,60]],
      ['lu',[10,56]],['lü',[10,56]],['lv',[10,56]],['ＬＶ',[10,56]],['XIAO XU',[9]],
      ['tiandipi',[12]],['qian wei tian',[1]],['shuihuojiji',[63]],['lei shui jie',[40]]]) {
    assert.deepEqual(ids(s),expected,s);
  }
});

test('卦辞、六爻、用九用六和关键词可查，忽略原文中的空格与标点', () => {
  for (const g of book) {
    for (const s of [g.keyword, g.judgment, ...g.lines.map(l=>l.text),g.special?.text].filter(Boolean)) {
      assert.ok(find({query:s}).includes(g),g.name+s);
    }
  }
  assert.deepEqual(ids('初九： 潜龙，勿用。'), [1]);
  assert.deepEqual(ids('潛龍勿用'), [1]);
  assert.deepEqual(ids('履霜 坚冰至'), [2]);
  assert.deepEqual(ids('用九见群龙无首'), [1]);
  assert.deepEqual(ids('用六：利永贞'), [2]);
  assert.deepEqual(ids('三人行则损一人'), [41]);
  assert.deepEqual(ids('进取'), [1]);
});

test('上下卦双向查找，组合过滤不干扰同音字查找', () => {
  assert.equal(find({part:'上经'}).length,30);
  assert.equal(find({part:'下经'}).length,34);
  assert.deepEqual(find({part:'上经'}),book.slice(0,30));
  assert.deepEqual(find({part:'下经'}),book.slice(30));
  for (const g of book) {
    assert.deepEqual(ids('',{upper:g.upper,lower:g.lower}), [g.id]);
    assert.deepEqual(ids(g.upper+'上'+g.lower+'下'), [g.id]);
    assert.deepEqual(ids('上'+g.upper+'下'+g.lower), [g.id]);
    assert.deepEqual(ids(g.lower+'下'+g.upper+'上'), [g.id]);
    assert.equal(ids('上'+g.upper).length,8);
    assert.equal(ids('下'+g.lower).length,8);
  }
  assert.deepEqual(ids('',{upper:'兌',lower:'離'}),[49]);
  assert.deepEqual(ids('水火'),[63]);
  assert.deepEqual(ids('上坎下離',{part:'上经'}),[]);
  assert.deepEqual(ids('kun',{part:'上经'}),[2]);
  assert.deepEqual(ids('kun',{part:'下经',upper:'兑'}),[47]);
  assert.deepEqual(ids('qian',{upper:'坤',lower:'艮'}),[15]);
  assert.deepEqual(ids('乾',{part:'下经'}),[]);
});

test('爻名与卦序分开查找，保留明确的第几卦写法', () => {
  for (const label of ['初六','初九','六二','九二','六三','九三','六四','九四','六五','九五','上六','上九']) {
    const expected = book.filter(g => g.lines.some(l => l.label === label));
    assert.equal(expected.length,32);
    assert.deepEqual(find({query:label}), expected, label);
    for (const g of expected) assert.equal(matchText(g,label).label,label);
  }
  for (const q of ['62','六十二','第六二卦','卦序六二','六二卦']) assert.deepEqual(ids(q),[62]);
  assert.deepEqual(ids('乾卦六二'),[]);
  assert.deepEqual(ids('坤上九'),[]);
  assert.deepEqual(ids('第65卦初九'),[]);
  assert.deepEqual(ids('第一卦坤卦'),[]);
  assert.deepEqual(ids('乾卦九二',{part:'下经'}),[]);
});

test('全书 450 条经文按卦名、卦序与原句查询，都能定位对应段落', () => {
  let count = 0;
  for (const g of book) {
    const entries = [{label:'卦辞',text:g.judgment},...g.lines];
    if (g.special) entries.push(g.special);
    for (const [i,{label,text}] of entries.entries()) {
      const expected = {label,text,index:i-1};
      assert.deepEqual(matchText(g,text),expected);
      const queries = [g.name+label, g.name+'卦'+label, '第'+g.id+'卦'+label,
        g.fullName+' '+label+'：'+text];
      if (i >= 1 && i <= 6) queries.push(g.name+'卦第'+i+'爻');
      for (const query of queries) {
        assert.deepEqual(ids(query),[g.id],query);
        assert.deepEqual(matchText(g,query),expected,query);
      }
      count++;
    }
  }
  assert.equal(count,450);
});

test('繁体引文和常用字形返回底本原字，整句优先且不串卦', () => {
  for (const [q,id,label] of [
    ['乾卦：潛龍勿用',1,'初九'],['第１卦第二爻',1,'九二'],['乾九二爻辭',1,'九二'],
    ['龍戰於野，其血玄黃',2,'上六'],['履霜，堅冰至。',2,'初六'],
    ['密雲不雨，自我西郊。',9,'卦辞'],['同人于野',13,'卦辞'],
    ['巽在床下',57,'九二'],['鳴鶴在陰，其子和之',61,'九二'],['第64卦上爻',64,'上九']
  ]) {
    assert.ok(ids(q).includes(id),q);
    assert.equal(matchText(book[id-1],q).label,label,q);
  }
  assert.equal(matchText(book[56],'巽在床下').text,'巽在牀下，用史巫纷若，吉无咎。');
  assert.deepEqual(ids('密雲不雨'),[9,62]);
  assert.deepEqual(ids('同人于野'),[13]);
  assert.equal(ids('无咎')[0],40);
  for (const q of ['','乾卦','qian','天上天下','进取','第二卦','亢龙有悔的含义']) {
    assert.equal(matchText(book[0],q),null,q);
  }
  const hit = matchText(book[0],'初九');
  hit.text = '';
  assert.equal(matchText(book[0],'初九').text,'潜龙勿用。');
});
