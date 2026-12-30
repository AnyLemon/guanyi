'use strict';

const { readFileSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');

const path = name => resolve(__dirname, '..', name);
require(path('dist/book.js'));
const {traditional}=require('../src/characters.js');
const {commentaries}=require('../src/library.js');
const source = JSON.parse(readFileSync(path('data/source.json'), 'utf8'));
const license = ['LICENSE.txt','LICENSE-yijing-data.txt'].map(name=>readFileSync(path('dist/'+name), 'utf8')).join('\n\n');
const escape = text => String(text).replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;');

// Align the two strings so additions, deletions and punctuation changes stay visible.
function compare(before, after) {
  const a = Array.from(before), b = Array.from(after);
  const lengths = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lengths[i][j] = a[i] === b[j] ? lengths[i+1][j+1] + 1
        : Math.max(lengths[i+1][j], lengths[i][j+1]);
    }
  }
  let old = '', current = '', i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (a[i] === b[j]) {
      old += escape(a[i++]);
      current += escape(b[j++]);
    } else if (j === b.length || (i < a.length && lengths[i+1][j] >= lengths[i][j+1])) {
      old += `<del>${escape(a[i++])}</del>`;
    } else {
      current += `<ins>${escape(b[j++])}</ins>`;
    }
  }
  return [old.replaceAll('</del><del>', ''), current.replaceAll('</ins><ins>', '')];
}

const rows = [];
let revisions = 0;
function entry(g, position, before, { label, text, guide }) {
  const key = `${g.id}.${position}`;
  assert.ok(label && text && guide && (position === 7 || position==='xiang-6' ? before === null : before), key);
  const added = before === null;
  const changed = before !== text;
  if (changed && !added) revisions++;
  const [old, current] = changed && !added ? compare(before, text) : ['', escape(text)];
  const version = createHash('sha256').update(JSON.stringify([before,text,guide,g.question])).digest('hex').slice(0,16);
  rows.push({key, id:g.id, name:g.name, fullName:g.fullName, keyword:g.keyword, question:g.question,
    category:typeof position==='number'?'original':'commentary',label, before, text, traditional:traditional(text), guide, version});
  const title = escape(`${g.name}卦${label}`);
  return `<article data-key="${key}">
    <h3>${escape(label)}${changed ? `<small>${added ? '补录' : '有改动'}</small>` : ''}</h3>
    <div class="verse">${old ? `<div class="before"><i>底本</i>${old}</div>` : ''}
      <div>${old ? '<i>订正</i>' : ''}${current}</div><div class="hant" lang="zh-Hant" hidden><i>繁体</i>${escape(traditional(text))}</div></div>
    <div class="guide">${escape(guide)}</div>
    <div class="review">
      <select aria-label="${title}校对状态"><option value="open">未校对</option><option value="pass">已核对</option><option value="flag">待复查</option></select>
      <details><summary>写批注</summary><textarea rows="3" maxlength="600" aria-label="${title}批注" placeholder="疑点、依据或改法"></textarea></details>
    </div>
  </article>`;
}

const book = globalThis.Book;
assert.equal(book.length,64);
const sections = book.map((g,i) => {
  const src = source[i];
  assert.equal(src.id,g.id);
  assert.equal(g.lines.length,6);
  const items = [
    entry(g,0,src.guaCi.trim(),{label:'卦辞',text:g.judgment,guide:'卦辞大意　'+g.meaning+'　生活提示　'+g.guide}),
    ...g.lines.map((line,j) => entry(g,j+1,src.yaoCi[j].content.split('象曰')[0].trim(),line))
  ];
  if (g.special) items.push(entry(g,7,null,g.special));
  for(const part of commentaries(g)){
    let before,guide;
    if(part.index==='tuan'){
      before=src.tuanZhuan.replace(/\s/g,'');
      guide='卦辞　'+g.judgment;
    }else if(part.index==='image'){
      before=src.xiangZhuan.replace(/\s/g,'');
      guide='上卦　'+g.upper+'　下卦　'+g.lower;
    }else{
      const j=Number(part.index.split('-')[1]);
      before=j===6?null:src.yaoCi[j].content.split('象曰：')[1].trim();
      guide=(j===6?g.special:g.lines[j]).text;
    }
    items.push(entry(g,part.index,before,{...part,guide}));
  }
  return `<section data-id="${g.id}">
    <header><h2><span>第 ${g.id} 卦</span>${escape(g.fullName)}</h2>
      <p><b>自问</b>${escape(g.question)}</p></header>
    <div class="headings"><span>篇目</span><span>经传原文</span><span>白话导读或对照</span><span>校对记录</span></div>
    ${items.join('\n')}
  </section>`;
}).join('\n');
assert.equal(rows.filter(r=>r.category==='original').length,450);
assert.equal(rows.filter(r=>r.category==='commentary').length,514);
assert.equal(new Set(rows.map(x=>x.key)).size,rows.length);
const additions=rows.filter(row=>row.before===null).length;
const menu = book.map(g=>`<option value="${g.id}">${String(g.id).padStart(2,'0')}　${escape(g.fullName)}</option>`).join('\n');

function startReview(rows) {
  const $ = id => document.getElementById(id);
  const groups = [...document.querySelectorAll('section')];
  const byId = Object.fromEntries(rows.map(r => [r.key, r]));
  const storageKey = 'zhouyi-review-v1';
  let memory = {};
  const fallback = () => {
    $('save').textContent = '浏览器未允许本地保存。本次记录只在当前页有效，请在关闭前导出。';
    $('save').classList.add('warning');
  };
  try {
    memory = JSON.parse(localStorage.getItem(storageKey) || '{}');
    if (!memory || typeof memory !== 'object' || Array.isArray(memory)) memory = {};
    localStorage.setItem(storageKey, JSON.stringify(memory));
  } catch { fallback(); }
  const persist = () => {
    try { localStorage.setItem(storageKey, JSON.stringify(memory)); }
    catch { fallback(); }
  };
  const status = row => memory[row.key]?.state || 'open';
  function progress() {
    const checked = rows.filter(r => status(r) === 'pass').length;
    const flagged = rows.filter(r => status(r) === 'flag').length;
    $('counts').textContent = `全书已核对 ${checked} / ${rows.length}　待复查 ${flagged}`;
    $('progress').value = checked;
  }
  function filter() {
    const needle = $('keyword').value.trim().toLowerCase();
    const chapter = $('chapter').value;
    const state = $('status').value;
    const category=$('category').value;
    let count = 0;
    for (const group of groups) {
      let visible = 0;
      for (const node of group.querySelectorAll('article')) {
        const r = byId[node.dataset.key];
        node.hidden = (!!chapter && chapter !== group.dataset.id)
          || (!!category && category!==r.category)
          || ($('only').checked && r.before === r.text)
          || (!!state && state !== status(r))
          || ![r.name, r.fullName, r.keyword, r.question, r.label, r.before, r.text, r.traditional, r.guide]
            .some(s => s?.toLowerCase().includes(needle));
        if (!node.hidden) visible++;
      }
      group.hidden = visible === 0;
      count += visible;
    }
    $('shown').textContent = `显示 ${count} 条`;
    $('empty').hidden = count !== 0;
  }
  for (const node of document.querySelectorAll('article')) {
    const r = byId[node.dataset.key], key = r.key;
    const select = node.querySelector('select'), note = node.querySelector('textarea');
    const saved = memory[key];
    if (saved) {
      // Revisit an old decision when the underlying text has changed.
      select.value = saved.version !== r.version ? 'flag'
        : ['open','pass','flag'].includes(saved.state) ? saved.state : 'open';
      note.value = typeof saved.note === 'string' ? saved.note : '';
      memory[key] = { state:select.value, note:note.value, version:r.version };
    }
    const paint = () => {
      node.dataset.state = select.value;
      node.querySelector('summary').textContent = note.value.trim() ? '有批注' : '写批注';
    };
    const save = () => {
      if (select.value === 'open' && !note.value) delete memory[key];
      else memory[key] = {state:select.value, note:note.value, version:r.version};
      paint();
      persist();
    };
    paint();
    select.onchange = () => { save(); progress(); filter(); };
    note.oninput = save;
  }
  function refilter() {
    filter();
    if (window.scrollY > $('masthead').offsetHeight) window.scrollTo(0, $('masthead').offsetHeight);
  }
  $('keyword').oninput = refilter;
  for (const id of ['chapter','category','status','only']) $(id).onchange = refilter;
  $('show-hant').onchange=()=>{
    for(const el of document.querySelectorAll('.hant')) el.hidden=!$('show-hant').checked;
  };
  $('clear').onclick = () => {
    for (const id of ['keyword','chapter','category','status']) $(id).value = '';
    $('only').checked = false;
    refilter();
  };
  $('export').onclick = () => {
    const labels = {open:'未校对',pass:'已核对',flag:'待复查'};
    const records = rows.map(({version,...r}) => ({
      ...r, status:labels[status(r)], note:memory[r.key]?.note || ''
    }));
    const blob = new Blob([JSON.stringify({exportedAt:new Date().toISOString(),records},null,2)],
      {type:'application/json;charset=utf-8'});
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `周易校对记录-${new Date().toISOString().slice(0,10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  };
  progress();
  filter();
}

const html = `<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>周易 · 经文校对</title>
<style>
:root{--paper:#faf8f2;--ink:#183f35;--muted:#637068;--red:#9c3827;--rule:#deded1;--serif:"Songti SC","STSong","SimSun",serif}
*{box-sizing:border-box}
[hidden]{display:none!important}
body{margin:0;background:var(--paper);color:#272f29;font:16px/1.7 system-ui,"Microsoft YaHei",sans-serif}
main,footer,#masthead,.tools{width:min(1200px,92%);margin:auto}
#masthead{padding:42px 0 22px;display:flex;align-items:center;justify-content:space-between;gap:24px}
h1,h2,h3,p{margin:0}
h1,h2,h3,.verse{font-family:var(--serif);color:var(--ink)}
h1{font-size:clamp(29px,3vw,38px);letter-spacing:.08em}
h1 em{display:inline-block;vertical-align:middle;margin:-.2em 14px 0 0;background:var(--red);color:white;border:3px double var(--paper);padding:4px 6px 4px 10px;border-radius:5px;font-style:normal;font-size:22px}
#masthead p,#counts,footer,.meta,#export{font-size:14px}
#masthead p,footer,.meta{color:var(--muted)}
.actions{display:grid;min-width:215px;gap:9px;color:var(--ink)}
progress{width:100%;height:6px;accent-color:var(--ink)}
button,input,select,textarea{font:inherit;font-size:15px;color:inherit;border:1px solid #c9cfbf;background:#fffefa;border-radius:6px;padding:8px 12px;min-width:0}
button,select,summary,label{cursor:pointer}
button:hover,select:hover{border-color:var(--ink)}
button:focus-visible,select:focus-visible,textarea:focus-visible,input:focus-visible,summary:focus-visible{outline:2px solid var(--red);outline-offset:2px}
#export{background:var(--ink);color:white;border-color:var(--ink)}
nav{position:sticky;top:0;z-index:2;background:var(--paper);border-block:1px solid var(--rule)}
.tools{display:flex;align-items:center;gap:13px;flex-wrap:wrap;padding:14px 0}
.tools input[type=search]{flex:1;min-width:180px}
.tools label{font-size:15px;display:flex;align-items:center;gap:7px}
input[type=checkbox]{width:17px;height:17px;accent-color:var(--ink);margin:0}
#clear{background:none;color:var(--ink);border-color:transparent;padding-inline:2px}
#shown{font-size:14px;color:var(--muted);min-width:84px;text-align:right}
.meta{margin:17px 0 26px}
.warning,#empty{color:var(--red)}
#empty{padding:50px 0;text-align:center}
section{margin-bottom:48px}
header{display:flex;align-items:center;flex-wrap:wrap;justify-content:space-between;gap:10px 32px;padding:12px 0;border-bottom:2px solid var(--ink)}
h2{font-size:26px}
h2 span,header b,small,i,.headings,summary{font:14px/1.6 system-ui,"Microsoft YaHei",sans-serif}
h2 span,header b{margin-right:14px;color:var(--red)}
header p{color:var(--ink);font-size:15px}
.headings,article{display:grid;grid-template-columns:70px minmax(0,1fr) minmax(0,1.12fr) 145px;gap:24px}
.headings{padding:9px 12px;background:#eeefe7;color:var(--muted)}
article{align-items:start;border-bottom:1px solid var(--rule);padding:20px 12px}
article:hover{background:#fffdf7}
h3,.verse{font-size:18px;font-weight:600}
.verse{font-weight:500}
small{display:block;color:var(--red);font-size:13px}
.before{color:#67665e;margin-bottom:4px;font-size:16px}
i{margin-right:9px;color:var(--muted);font-size:13px}
del{color:var(--red);background:#f9dfd6}
ins{background:#d8eadb;color:#154938;text-decoration:none;border-bottom:1px solid}
.review select{width:100%;padding:5px 7px;font-size:14px;background:transparent}
[data-state=pass] select{color:var(--ink);background:#e9f2e9}
[data-state=flag] select{color:var(--red);background:#fbece3}
summary{color:var(--muted);margin-top:6px}
textarea{width:100%;resize:vertical;padding:6px;margin-top:6px}
footer{padding:10px 0 50px}
pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px}
@media(max-width:840px){
#masthead{align-items:flex-start;flex-direction:column;padding:20px 0 16px;gap:12px}
.actions{width:100%;grid-template-columns:1fr auto;align-items:center;gap:5px 8px}
#export{grid-area:1/2/3/3;padding:8px}
.tools{display:grid;grid-template-columns:1fr 1fr auto;gap:8px;padding:10px 0}
.tools input[type=search]{min-width:0;grid-area:1/2/2/4}
.tools input,.tools select{font-size:16px;padding:6px}
#shown{grid-column:1/4;text-align:left;line-height:1.2}
.headings{display:none}
article{grid-template-columns:58px minmax(0,1fr);gap:8px 10px;padding:16px 0}
.guide,.review{grid-column:2}
.review{display:grid;align-items:start;grid-template-columns:98px 1fr;gap:10px}
.guide{font-size:15px;color:#4a544e}
}
@media(max-width:450px){.actions{display:flex;flex-wrap:wrap;justify-content:space-between}.actions progress{display:none}.tools label,.tools select,#clear{font-size:14px}.review{grid-column:1/3}}
@media print{nav,.actions,.review,.meta{display:none}article,.headings{grid-template-columns:50px 1fr 1fr;gap:12px}article{break-inside:avoid}.headings span:last-child{display:none}}
</style></head>
<body>
<div id="masthead">
  <div><h1><em>周易</em>经文校对</h1>
    <p>450 段经文，514 段彖传与象传。繁体按项目字形表显示。</p>
  </div>
  <div class="actions"><strong id="counts"></strong><progress id="progress" value="0" max="${rows.length}" aria-label="已核对进度"></progress>
    <button id="export" title="导出全部经传、导读、状态与批注">导出全书记录 JSON</button></div>
</div>
<nav aria-label="筛选经文"><div class="tools">
  <select id="chapter" aria-label="选择卦"><option value="">全部六十四卦</option>${menu}</select>
  <select id="category" aria-label="篇目"><option value="">经传全部</option><option value="original">经文</option><option value="commentary">传文</option></select>
  <input id="keyword" type="search" aria-label="搜索关键词" placeholder="搜卦名、爻名、经文、导读或自问">
  <select id="status" aria-label="按校对状态筛选"><option value="">全部状态</option><option value="open">未校对</option><option value="flag">待复查</option><option value="pass">已核对</option></select>
  <label><input id="only" type="checkbox">仅看改动</label>
  <label><input id="show-hant" type="checkbox">繁体对照</label>
  <button id="clear">重置筛选</button><span id="shown" aria-live="polite"></span>
</div></nav>
<main>
  <div class="meta"><p>展示稿与底本有 ${revisions} 处不同，含断句、分段和字形调整。<del>红色删除线</del>标出底本删去的字，<ins>绿色下划线</ins>标出新增的字。“仅看改动”含底本未收的用九、用六及对应小象。</p>
  <p id="save" role="status">状态和批注保存在当前浏览器。换设备、移动文件或清理浏览数据前，请导出留存。</p></div>
  <p id="empty" hidden>没有符合条件的经文，请换个词或重置筛选。</p>
  ${sections}
</main>
<footer>数据底本来自 yijing-data。含卦辞、爻辞、彖传和象传。出处和选字请参阅仓库中的《数据与校订说明》。
<pre lang="en">${escape(license)}</pre></footer>
<script>(${startReview.toString()})(${JSON.stringify(rows).replaceAll('<','\\u003c')});</script>
</body></html>`;
writeFileSync(path('经文校对.html'), html, 'utf8');
console.log(`已生成经文校对页，共 ${rows.length} 条，差异 ${revisions} 条、补录 ${additions} 条。`);
