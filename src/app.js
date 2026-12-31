(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const main = $('#main'), modal = $('#modal');
  const {read,fromPair} = Yi.create(Book);
  const icon = name => `<svg aria-hidden="true" class="icon"><use href="#i-${name}"/></svg>`;
  const escape = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const num = i => String(i).padStart(2, '0');
  const change = v => v === 6 || v === 9;
  const type = v => (v % 2 ? '阳' : '阴') + '爻';
  const bar = v => `<span class="stroke ${v % 2 ? 'yang' : 'yin'}" aria-hidden="true"></span>`;
  const coinSide = x => x === 2 ? '字' : '背';
  const libraryIndex = YiLibrary.create(Book);
  let local;
  try { local = window.localStorage; } catch { local = null; }
  const journal = YiRecords.create(local, code => {
    const {base,next} = read(Yi.parse(code));
    return [base,next].filter(Boolean).flatMap(g => [g.fullName, g.name, YiLibrary.pinyin(g.id), YiLibrary.pinyin(g.id).normalize('NFD').replace(/\p{M}/gu,'')]);
  });
  const notebook=YiNotebook.create(local,journal);
  const archiveView=createArchiveView({$,local,journal,read,showDialog,notice,download,refresh:resetRecords});
  let pendingRemoval, noteFilter='all';
  const extras=createExtras({$,local,archiveView,showDialog,notice,escape,graph,bar,download,notebook,read,refreshReviews,keepControl});
  const study=createStudy({$,local,showDialog,notice,withTerms,goToText,scheduleSection});
  let values = [], coins = [2,3,2], question = '', saved = '', busy = false, timer;
  let mode = '投掷', query = '', filter = '全部', upper = '', lower = '', libraryScroll = 0, previousPage = '';
  let topic = 'general', bookTopic = 'general', historyQuery = '', visibleRecords = 16;
  let resultView, returnRecord, largeText = false, activeFrame;
  try{largeText=local.getItem('guanyi.large')==='1';}catch{}
  // The question, topic, journal id and notes never enter this snapshot.
  let temporary;
  try{temporary=window.sessionStorage;}catch{}
  const progress=YiProgress.create(temporary,location.pathname);
  const restored=progress.read();
  if(restored && restored.kind!=='draft'){
    values=[...restored.code].map(Number);
    if(restored.coins.length)coins=restored.coins;
    mode=YiProgress.methods[restored.kind];
  }
  const manual=createEntry({$,showDialog,editValues,fromPair,pair:libraryIndex.pair,read,
    keepControl,keepDraft,afterDraft});
  function draftCode(){
    const data=progress.read();
    return data?.kind==='draft'?data.code:'';
  }
  function keepControl(){
    return `<div class="keep-progress">
      <label><input type="checkbox" data-keep ${progress.enabled()?'checked':''}>刷新后继续</label>
      <small>本标签页暂存爻值，不保存提问</small>
      <span role="status"></span></div>`;
  }
  function snapshot(){
    const kind=Object.keys(YiProgress.methods).find(k=>YiProgress.methods[k]===mode);
    if(saved || !values.length || !kind)return null;
    return {kind,code:values.join(''),coins:values.length===6?[]:coins};
  }
  function syncProgress(message=''){
    document.querySelectorAll('[data-keep]').forEach(el=>{
      el.checked=progress.enabled();
      el.closest('.keep-progress').querySelector('span').textContent=message;
    });
    if(message && !modal.open)notice(message);
  }
  function remember(data){
    try{progress.update(data);}
    catch(error){syncProgress(error.message);}
  }
  function keepDraft(code){
    remember(code?{kind:'draft',code}:null);
  }
  function afterDraft(){
    if(!modal.open && document.body.dataset.page==='cast' && !values.length &&
       (draftCode() || $('.saved-entry')))render();
  }
  document.addEventListener('change',e=>{
    if(!e.target.matches('[data-keep]'))return;
    const form=e.target.closest('#manual-form');
    let data=snapshot();
    if(form){
      const code=$('#digits').value.normalize('NFKC').replace(/[\s,，、]/g,'');
      data=/^[6-9]{1,6}$/.test(code)?{kind:'draft',code}:null;
    }
    try{
      progress.set(e.target.checked,data);
      syncProgress();
      if(!form && $('.saved-entry') && !draftCode()){
        // Settings can clear a pending entry without closing its own dialog.
        main.innerHTML=cast();
      }
    }catch(err){syncProgress(err.message);}
  });
  const pick = list => list[Math.floor(Math.random() * list.length)];
  const prompts = ['准备开始一个新项目，我该先做些什么？','和朋友有些误会，我可以怎样开口？','想学一门新技能，怎样安排第一周？','最近事情很多，我该先放下什么？'];
  const route = () => location.hash.slice(1) || 'cast';
  const pages = {matrix:'卦象矩阵',cast:'周易起卦', result:'读卦', guide:'读卦指南', library:'六十四卦', records:'我的卦记'};
  const privacy = icon('lock') + '问题仅在本页显示，不上传、不保存';
  function notice(message) {
    const box = $('#notice');
    box.textContent = message;
    box.classList.add('visible');
    clearTimeout(timer);
    timer = setTimeout(() => box.classList.remove('visible'), 2600);
  }
  function navigate(page) {
    if (route() === page) render();
    else location.hash = page;
  }
  function reset() {
    remember(null);
    study.reset();
    values = []; coins = [2,3,2]; question = ''; saved = ''; mode = '投掷'; topic = 'general'; resultView = null;
    navigate('cast');
  }
  function title(text, seal = '') {
    return `<div class="heading">${icon('cloud')}<h1>${text}${seal ? '<small>'+seal+'</small>' : ''}</h1>${icon('cloud')}</div>`;
  }
  function graph(g, moving = [], labels = false, quiz = false) {
    const interactive = labels && moving.length>0;
    const desc = (quiz?'认卦练习':g.fullName)+'，从初到上'+[...g.bits].map(i => Number(i) ? '阳' : '阴').join('、');
    return `<div class="graph" role="${interactive?'group':'img'}" aria-label="${desc}">
      ${[...g.bits].map((x,i) => {
        const label=labels?'<span>'+Yi.positions[i]+'</span>':'';
        if (interactive && moving.includes(i)) {
          return `<button class="row moving" data-action="jump" data-value="${i}" aria-label="读${g.lines[i].label}爻辞">${label}${bar(+x)}<span>动</span></button>`;
        }
        return '<div class="row">'+label+bar(+x)+(labels?'<span></span>':'')+'</div>';
      }).reverse().join('')}
    </div>`;
  }
  function displayCoins() {
    return coins.map((c,i) => `<div class="coin-wrap"><div class="coin ${c === 3 ? 'back' : ''}"></div>${values.length ? '<span>'+coinSide(c)+' · '+c+'</span>' : ''}</div>`).join('');
  }
  function stages() {
    return `<div class="stages" aria-hidden="true">${Yi.positions.map((pos,i) => {
      const v = values[i];
      return `<div class="stage ${v ? 'done' : ''} ${change(v) ? 'is-moving' : ''}">${v ? bar(v) : '<i></i>'}</div>`;
    }).join('')}</div>`;
  }
  function progressPanel() {
    const turn = values.length - 1;
    const v = values[turn];
    const lines = Yi.positions.map((pos,i) => {
      const x=values[i];
      return `<div class="trace-row ${i===turn?'latest':''} ${change(x)?'is-moving':''}">
        <span>${pos}</span>${x?bar(x):'<i></i>'}<span>${x ? x+(change(x)?' 动':'') : '·'}</span>
      </div>`;
    }).reverse().join('');
    return `<div class="cast-state">
      <div class="trace" aria-label="六爻自下而上">${lines}</div>
      <div class="cast-text"><span>第 ${turn+1} 次 · ${Yi.positions[turn]}</span>
        <h1>${Yi.names[v-6]}<small>${change(v)?'动爻':'静爻'}</small></h1>
        <p>${coins.join(' + ')} = ${v}</p>
        <p>${type(v)}${change(v)?'变为'+type(v+1):'保持不变'}</p>
      </div>
    </div>`;
  }
  function cast() {
    const n = values.length;
    if (n === 6) return result();
    const pending=draftCode();
    if (!n && pending) return `<section class="cast">${title('周易起卦','三钱法')}
      ${question?'<p class="asked" translate="no">'+escape(question)+'</p>':''}
      <div class="saved-entry">
        <b>手动录入 · 已暂存 ${pending.length} / 6 爻</b>
        <p>初爻起　${[...pending].join(' ')}</p>
        <button class="primary" data-action="manual">继续录入</button>
        <button class="try" data-action="discard-entry">清除暂存</button>
      </div></section>`;
    return `<section class="cast ${n ? 'started' : ''}">
      ${n ? progressPanel() : `
        ${title('周易起卦','三钱法')}
        <p class="lead">心中想好一件事，掷六次铜钱，得一卦。</p>
        <div class="question">${icon('pen')}
          <input id="question" type="text" aria-label="想问的事，选填" placeholder="写下你想问的事（选填）" value="${escape(question)}" maxlength="100" autocomplete="off" ${busy ? 'readonly' : ''}>
          <button data-action="example">${question&&!prompts.includes(question)?'清空':'示例'}</button>
        </div>`}
      <div class="coins" role="img" aria-label="${n ? coins.map(coinSide).join('、') : '三枚铜钱'}">${displayCoins()}</div>
      <div class="progress">
        ${stages()}
        <div class="count">已掷 <b>${n}</b> / 6 次${n ? '<span class="split"></span>下一次为'+Yi.positions[n] : ''}</div>
      </div>
      <button class="primary toss" data-action="toss" ${busy ? 'disabled' : ''}>${n ? '继续掷币' : '掷铜钱'}</button>
      <div class="choices">
        <button data-action="quick">${icon('quick')}${n ? '掷完余下' : '一键成卦'}</button>
        <span class="split"></span>
        <button data-action="${n ? 'restart' : 'manual'}">${icon(n ? 'history' : 'manual')}${n ? '重新起卦' : '手动录入'}</button>
        ${n?'':'<span class="split"></span><button data-action="draw">手动画卦</button>'}
      </div>
      ${n ? keepControl() : '<button class="try" data-action="walk">'+icon('book')+'第一次起卦？看解读示例</button>'}
    </section>`;
  }
  async function toss(all) {
    if (busy || values.length === 6) return;
    busy = true;
    const row = $('.coins');
    $('.toss').disabled = true;
    if ($('#question')) $('#question').readOnly = true;
    const delay = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 540;
    try {
      const rolls = Array.from({length:all ? 6-values.length : 1}, ()=>Yi.toss());
      row.classList.add('throwing'); extras.ring(delay ? .39 : 0);
      await new Promise(resolve => setTimeout(resolve, delay / 2));
      coins = rolls[rolls.length-1];
      row.querySelectorAll('.coin').forEach((el,i) => el.classList.toggle('back', coins[i] === 3));
      await new Promise(resolve => setTimeout(resolve, delay / 2));
      values.push(...rolls.map(Yi.total));
      remember(snapshot());
    } catch {
      busy = false; render();
      notice('当前浏览器无法模拟掷币。请使用手动录入或更换浏览器。');
      return;
    }
    busy = false;
    $('#cast-link').textContent = values.length===6 ? '读卦' : '起卦';
    if (document.body.dataset.page!=='cast') return;
    if (values.length === 6) navigate('result');
    else {
      main.innerHTML = cast();
      $('.toss').focus({preventScroll:true});
      $('#live').textContent = '第'+values.length+'次，'+values.at(-1)+'，'+Yi.names[values.at(-1)-6];
    }
  }
  function showDialog(name, body) {
    modal.innerHTML = `<button class="dismiss" data-action="close" aria-label="关闭">${icon('close')}</button><h2 id="modal-title">${name}</h2>${body}`;
    modal.showModal();
    modal.scrollTop=0;
  }
  function editValues(updated, source) {
    if (updated.join('') === values.join('')) {
      syncSaved();
      notice('卦画没有变化。');
      return;
    }
    study.reset();values=updated; mode=source; saved=''; resultView=null;
    remember(snapshot());
    navigate('result');
  }
  function withTerms(text){
    return YiReading.terms(text,Vocabulary).map(t => t.meaning
      ? `<button class="term" data-action="word" data-value="${t.text}" aria-label="查阅${t.text}的字词提示">${t.text}</button>` : t.text).join('');
  }
  function quote(text, guide, label, meaning) {
    const original=withTerms(text);
    return `<div class="quote"><div class="classics"><small>${label}</small><p>${original}</p></div>
      ${meaning ? '<div class="modern meaning"><small>卦辞大意</small><p>'+meaning+'</p></div>' : ''}
      <div class="modern${meaning?' example-note':''}"><small>${meaning?'生活提示':'白话提示'}</small><p>${guide}</p></div></div>`;
  }
  function lineBlock(g, index, info='', anchor=true) {
    const line=index===6?g.special:g.lines[index], pos=anchor?index:null;
    return `<div class="line-block" ${pos===null ? '' : 'tabindex="-1" id="line-'+pos+'"'}><h3>${line.label}<span>${info}</span>${extras.star(g.id+'/'+index)}</h3>${quote(line.text,line.guide,'原文')}${study.note(g,index)}</div>`;
  }
  function diagram(g, label, moving = []) {
    return `<div class="diagram"><div class="overline">${label} · 第 ${g.id} 卦</div>${graph(g,moving,true)}<h2>${g.fullName}</h2><p>${g.upper}上${g.lower}下</p></div>`;
  }
  function section(g, label, id, selected=[]) {
    return `<section class="reading" id="${id}" tabindex="-1"><h2>${label} · ${g.name}<small>${g.keyword}</small>${extras.star(g.id+'/-1')}</h2>
      ${quote(g.judgment,g.guide,'卦辞原文',g.meaning)}
      ${selected.length?`<div id="selected-lines" tabindex="-1">
        <h3>取辞重点 · ${g.name}卦未变爻</h3>
        <p class="hint">${selected.length===2?'四爻动，按这里采用的读法，先看较低的一爻，再对照上面的一爻。':'五爻动，看之卦中唯一没有变化的位置。'}</p>
        ${selected.map(({index})=>lineBlock(g,index,'之卦 · '+Yi.positions[index],false)).join('')}
      </div>`:''}
    </section>`;
  }
  function reflect(g, selected) {
    return `<aside class="situations" id="thought" tabindex="-1" data-id="${g.id}">
      <h3>结合你的处境</h3>
      <div class="topics" role="group" aria-label="选择情境">
        ${Object.entries(YiReading.scenarios).map(([key,label])=>`<button data-action="topic" data-value="${key}" aria-pressed="${key===selected}">${label}</button>`).join('')}
      </div>
      <p aria-live="polite" id="reflection">${YiReading.passage(g,selected)}</p>
    </aside>`;
  }
  function contents(items, book=false) {
    return `<div class="reader-nav" role="group" aria-label="阅读导航">
      ${book?'<a href="#library" aria-label="返回卦库">卦库</a>':''}
      ${Object.entries(items).map(([id,label])=>`<button data-action="section" data-value="${id}" aria-controls="${id}">${label}</button>`).join('')}
      <button data-action="font" aria-label="大字阅读" aria-pressed="${largeText}" title="切换正文字号"><span aria-hidden="true">大字</span></button>
    </div>`;
  }
  function updateSection() {
    activeFrame = null;
    const nav = $('.reader-nav');
    if (!nav || !nav.getClientRects().length) return;
    const items = nav.querySelectorAll('[data-action="section"]');
    let current = items[0];
    for (const btn of items) {
      const target = document.getElementById(btn.dataset.value);
      if (target.getBoundingClientRect().top <= Math.max(nav.offsetHeight+12, innerHeight * .24)) current=btn;
    }
    if (Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight-1) current = items[items.length-1];
    if (current.getAttribute('aria-current') !== 'location') {
      nav.querySelector('[aria-current]')?.removeAttribute('aria-current');
      current.setAttribute('aria-current','location');
    }
  }
  function scheduleSection() {
    if (!activeFrame && ['result','book'].includes(document.body.dataset.page))
      activeFrame=requestAnimationFrame(updateSection);
  }
  function goToText(target, center=false, instant=false) {
    target.focus({preventScroll:true});
    const behavior = instant || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    if (target === main) window.scrollTo({top:0,behavior});
    else target.scrollIntoView({block:center ? 'center' : 'start',behavior});
    scheduleSection();
  }
  function changeFont(btn) {
    // Keep the paragraph currently being read near its previous position after reflow.
    const reference = [...main.querySelectorAll('.quote p,.more-read p,.situations p,.reading h2,.line-block h3')]
      .find(el=>el.getClientRects().length && el.getBoundingClientRect().bottom>62);
    const before = reference?.getBoundingClientRect().top;
    largeText = !largeText;
    try{
      if(largeText)local.setItem('guanyi.large','1');
      else local.removeItem('guanyi.large');
    }catch{notice('字号已切换，本次偏好无法保存。');}
    main.classList.toggle('large', largeText);
    btn.setAttribute('aria-pressed', String(largeText));
    if (reference && before<innerHeight && scrollY>80)
      window.scrollBy(0,reference.getBoundingClientRect().top-before);
    scheduleSection();
  }
  function allLines(g) {
    return `<details class="all-lines"><summary>查看${g.name}卦全部爻辞与白话</summary>
      ${g.lines.map((l,i)=>lineBlock(g,i,Yi.positions[i],false)).join('')}${g.special ? lineBlock(g,6,'附辞',false) : ''}</details>`;
  }
  function result() {
    if (values.length !== 6) return cast();
    const reading=read(values);
    const {base,next,moving,special}=reading;
    const tags = moving.map(i => base.lines[i].label).join('、');
    const selected=YiReading.nextLines(reading);
    return `<article class="paper result" data-depth="${study.depth()}">
      <div class="toolbar result-tools"><button data-action="reset">${icon('history')}重新起卦</button>
      <span class="grow"></span>
      <button data-action="copy">${icon('copy')}摘录</button>
      <button class="print-link" data-action="print">${icon('print')}打印</button>
      ${recordAction()}</div>
      ${study.choices()}
      ${mode==='示例'?'<div class="demo">示例卦 · 9 7 7 7 7 7　<button data-action="edit">改一爻试试</button></div>':''}
      ${question ? '<p class="asked" translate="no">'+escape(question)+'</p>':''}
      <h1 class="sr-only">${base.fullName}${next ? ' 变为 '+next.fullName : ' 静卦'}</h1>
      <div class="pair">${diagram(base,'本卦',moving)}
      ${next ? '<span class="transform">变为</span>'+diagram(next,'之卦') : ''}</div>
      <div class="focus-line"><b>${base.keyword}</b>${base.focus}</div>
      <p class="summary">${next ? `<b>${tags}动</b>。${moving.length === 1 ? Yi.positions[moving[0]] + (values[moving[0]]===9?'由阳变阴':'由阴变阳') : '标红的' + '一两三四五六'[moving.length-1] + '条爻同时翻转阴阳'}，得到${next.fullName}。` : '这是静卦。六爻都没有变化，先读本卦的卦辞。'}</p>
      ${selected.length?`<p class="reading-help"><button data-action="selected-lines">读之卦未变爻 · ${next.name} ${selected.map(ref=>ref.line.label).join('、')} ›</button></p>`:
        next?'<p class="reading-help">点红色动爻读爻辞，点虚线字词查释义。</p>':'<p class="reading-help">点原文中带虚线的字词可查释义。</p>'}
      ${next?'<p class="print-priority">取辞参考　'+YiReading.focusTitle(reading)+'</p>':''}
      ${study.brief(reading)}
      ${study.walk(reading)}
      <div class="mini-tools">${next?'<button data-action="demonstrate">演示变化</button>':''}<button data-action="poster">生成海报</button><button data-action="redraw">调整卦画</button></div>
      <details class="audit"><summary>核对六爻　${values.join(' ')}</summary>
        <p>从初爻往上读，最下方是第一次。钱面按字、背归类，左右次序不影响合计。</p>
        <table><thead><tr><th>爻位</th><th>钱面组合</th><th>合计</th><th>本卦</th><th>变化</th></tr></thead>
        <tbody>${values.map((v,i)=>`<tr><td>${Yi.positions[i]}</td><td>${'字'.repeat(9-v)+'背'.repeat(v-6)}</td><td>${v} · ${Yi.names[v-6]}</td><td>${base.lines[i].label}</td><td>${change(v)?'变'+type(v+1):'不变'}</td></tr>`).join('')}</tbody></table>
        <button class="sub" data-action="edit">修改数字或卦名</button>
        ${!saved && mode!=='示例'?keepControl():''}
      </details>
      ${contents(next ? {main:'卦象',base:'本卦',changes:'动爻',next:'之卦',thought:'自省'} : {main:'卦象',base:'卦辞',all:'爻辞',thought:'自省'})}
      ${section(base,'本卦','base')}${extras.extraReading(base,{base,next,moving,special})}
      ${next ? `<section class="reading" id="changes" tabindex="-1"><h2>动爻 <small>${moving.length} 爻</small></h2>
        <p class="hint">${moving.length > 1 ? '这里依次列出本卦所有动爻，供对照阅读。不同流派取辞有别。':'这一爻的阴阳发生了变化，读一读它在本卦中的爻辞。'}</p>
        ${special ? lineBlock(base,6,'六爻皆变 · 附辞') : ''}
        ${moving.map(i=>lineBlock(base,i,Yi.positions[i]+' · '+type(values[i])+'变'+type(values[i]+1))).join('')}
      </section>${section(next,'之卦','next',selected)}` : ''}
      <div id="all" tabindex="-1">${allLines(base)}${next?allLines(next):''}</div>
      ${reflect(base,topic)}
      <p class="hint">白话和情境提示供对照与自省。卦象不预言未来。<a href="#guide">读法与来源</a></p>
      <div class="end-actions"><button class="sub" data-action="reset">重新起卦</button>${recordAction(true)}</div>
    </article>`;
  }
  function trigramSelect(which, current, title) {
    return `<label class="choose-trigram"><select id="${which}" aria-label="${title}"><option value="">${title}</option>${[...'乾兑离震巽坎艮坤'].map((key,i)=>`<option value="${key}" ${current===key?'selected':''}>${title} · ${key}${'天泽火雷风水山地'[i]}</option>`).join('')}</select></label>`;
  }
  function library() {
    return `<section class="library">${title('六十四卦')}
      <label class="search">${icon('search')}<input id="search" type="search" value="${escape(query)}" aria-label="查找卦名、拼音、卦序、关键词、经文或传文" placeholder="搜卦名、拼音、经文或传文" maxlength="120" enterkeyhint="search" autocomplete="off"></label>
      <div class="mini-tools"><a href="#matrix">六十四卦矩阵 · 认卦练习</a></div>
      <p class="search-tips">试试<button data-action="suggest" data-value="乾卦初九">乾卦初九</button>、<button data-action="suggest" data-value="天行健">天行健</button>或<button data-action="suggest" data-value="上坎下离">上坎下离</button></p>
      <div class="filters">
        <div class="parts">${['全部','上经','下经'].map(t=>`<button data-action="filter" data-value="${t}" aria-pressed="${t===filter}">${t}</button>`).join('')}</div>
        <div class="trigrams">${trigramSelect('upper',upper,'上卦')}${trigramSelect('lower',lower,'下卦')}<button data-action="clear">重置</button></div>
        <span id="matches" aria-live="polite"></span>
      </div>
      <div class="index" id="grid"></div></section>`;
  }
  function search() {
    const result = libraryIndex.find({query,part:filter,upper,lower});
    $('#matches').textContent = '共 '+result.length+' 卦';
    const hits = result.map(g=>({g, hit: libraryIndex.matchText(g,query)}));
    const grid = $('#grid');
    grid.classList.toggle('with-hits', hits.some(({hit})=>hit));
    grid.innerHTML = hits.map(({g,hit})=>{
      const path = '#book/'+g.id+(hit ? '/'+hit.index : '');
      return `<a href="${path}"><span class="idx">${num(g.id)}</span>${graph(g)}<div><h2>${g.fullName}</h2><p>${YiLibrary.pinyin(g.id)} · ${g.keyword}</p>
        ${hit ? '<div class="hit-text"><b>'+hit.label+'</b>'+hit.text+'</div>' : ''}</div></a>`;
    }).join('') || '<div class="empty">没有找到相符的卦。<button data-action="clear">查看全部</button></div>';
  }
  function bookPage(g) {
    return `<article class="paper book"><div class="toolbar"><a href="#library">${icon('book')}返回卦库</a><span>${g.id<=30?'上经':'下经'} · ${YiLibrary.pinyin(g.id)} · ${g.keyword}</span></div>
      <h1 class="sr-only">${g.fullName}</h1><div class="pair">${diagram(g,'周易')}</div>
      <p class="reading-help">点原文中带虚线的字词可查释义。</p>
      ${contents({main:'卦象',base:'卦辞',lines:'爻辞',thought:'自省'},true)}
      ${section(g,'卦辞','base')}${extras.extraReading(g)}
      <section class="reading" id="lines" tabindex="-1"><h2>逐爻读${g.name}</h2>
      ${g.lines.map((line,i)=>lineBlock(g,i,Yi.positions[i])).join('')}${g.special ? lineBlock(g,6,'附辞') : ''}</section>
      ${reflect(g,bookTopic)}
      <div class="toolbar"><a href="#book/${g.id===1?64:g.id-1}">上一卦</a><a href="#library">六十四卦</a><a href="#book/${g.id===64?1:g.id+1}">下一卦</a></div>
      <p class="hint">白话为现代导读，供对照与自省。<a href="#guide">读法与来源</a></p></article>`;
  }

  function guide() {
    return `<article class="paper guide">${title('读卦指南')}
      <h2>第一次，先试一卦</h2>
      <p>在心里想一件具体的事，例如“下周第一次带团队开会，我该提前准备什么？”也可以不写下来。每点一次“掷铜钱”，就得到一条线，称为一爻（yáo）。掷满六次就有了一卦。</p>
      <p>若已掷过实体钱币，选“手动录入 → 按爻值”，从初爻起录入数字。已经有卦画时，选“手动画卦”，从下到上点横线切换阴阳，点“动”标记动爻。</p>
      <p>只记得两卦名称时，选“手动录入 → 按卦名”，输入“乾之姤”或“1 → 44”，也能从两个列表选择。没有动爻时选“静卦”。这样可以反推出六个爻值，无法还原当时三枚钱的左右顺序。</p>
      <p>试试这组数字，看看乾卦初九怎样变化。</p>
      <button class="sub" data-action="walk">看示例 · 977777</button>
      <h2>三枚钱，怎么算一爻？</h2>
      <p>本页约定有汉字的一面记 2，云纹背面记 3。三枚的分数相加。自己用硬币时先约定正反面，全程保持一致。</p>
      <table><thead><tr><th>钱面</th><th>合计</th><th>画法</th><th>变化</th></tr></thead>
      <tbody>${[6,7,8,9].map(v=>`<tr><td>${'字'.repeat(9-v)+'背'.repeat(v-6)}</td><td>${v} · ${Yi.names[v-6]}</td><td>${bar(v)}${type(v)}</td><td>${change(v)?'变'+type(v+1):'不变'}</td></tr>`).join('')}</tbody></table>
      <h2>为什么从下面开始看？</h2>
      <p>六次结果由下往上排，第一爻在最下方，叫初爻，第六爻在最上方，叫上爻。下面三条组成下卦，上面三条组成上卦。卦名先说上卦，再说下卦。比如水火既济，上坎为水，下离为火。</p>
      <p>经文的爻名用“九”代表阳、“六”代表阴。例如初九是最下面的阳爻。掷到 7 也是阳爻，爻名仍用“九”。</p>
      <h2>读卦时，先读哪一句？</h2>
      <p>结果上方可选“简明”“标准”或“研读”。点“分步读卦”可以一步一步看。静卦有三步，有变化时有五步。简明模式点红色动爻会展开标准解读。研读模式会展开取辞依据、传文与逐爻提示。</p>
      <p><b>读本卦。</b>六次掷出的原始图形叫本卦。卦辞概括全卦，没有动爻时，可以只读这里。</p>
      <p><b>找动爻。</b>6 和 9 是动爻。看朱红的线，按位置找本卦中对应的爻辞。多爻变化时，这里从初到上逐条列出，方便对读。不同传统有不同的取辞方法。</p>
      <p><b>对照之卦。</b>把所有动爻的阴阳同时翻转，就得到之卦，也叫变卦。对照两幅卦画，看局面换了一个角度会怎样。六次全是 9 或全是 6 时，另列乾卦用九或坤卦用六。</p>
      <h2>怎样快速读到想看的内容？</h2>
      <p>“演示变化”按从下到上逐一展示翻转过程，中间图形只用于观察。取辞提示参考<a href="https://zh.wikisource.org/zh-hant/易學啟蒙通釋_(四庫全書本)/卷下" target="_blank" rel="noreferrer">《易学启蒙通释》卷下</a>，三爻动时并读两卦。爻辞下可对读小象，了解爻位。生活举例和自省问题是现代联想，供思考。</p>
      <p>读卦时，用分段导航切换卦象、卦辞、动爻和自省。点“大字”可放大正文，再点一次恢复。到“六十四卦”搜“乾卦初九”或“潜龙勿用”，点结果可直接读到原句和白话。搜“六二”查爻名，搜“62”查第六十二卦。也可搜“天行健”“乾卦彖传”或“乾小象初九”，直接定位传文。</p>
      <h2>怎样理解白话和字词？</h2>
      <p>经文以简体标点本展示。“卦辞大意”选取一种读法解释原句，古字和断句有时另有解释。“生活提示”和自省问题是现代联想。爻辞下的白话提示兼顾字面和生活中的用法。点动爻可以跳到爻辞，点原文里带虚线的字词可以查词义。四爻、五爻动时，可点“读之卦未变爻”查看取辞重点。摘录、打印和海报均会保留这几条爻辞和白话。多义词须结合上下文。情境提示按本卦和你选择的主题显示，供你对照自己的处境。问题不会改变掷币结果，也不会交给模型分析。请把这里当作阅读与自省的工具，重要决定仍应依据事实和专业意见。</p>
      <details class="all-lines dictionary"><summary>查阅全部字词 · ${Object.keys(Vocabulary).length} 条</summary>
        <label class="search">${icon('search')}<input id="word-search" type="search" aria-label="查找字词或释义" placeholder="查字词或释义，如「锡马」" maxlength="60"></label>
        <div id="word-count" role="status"></div><dl>${Object.entries(Vocabulary).map(([term,def])=>'<div><dt>'+term+'</dt><dd>'+def+'</dd></div>').join('')}</dl></details>
      <h2>怎样继续起卦和复盘？</h2>
      <p>“刷新后继续”默认关闭，可在右上角月亮图标里开启。掷币途中、手录数字时和结果页的“核对六爻”里也能开启。本标签页会暂存爻值和录入方式，未掷满时另记最近一次钱面。刷新后可以继续，不保留提问。按卦名或画卦时，要先点“查看解读”才会暂存结果。</p>
      <p>关闭开关、重新起卦或存入卦记时清空暂存。浏览器恢复标签页时可能一并恢复暂存，长期留存请用“存入卦记”。保存后点“写复盘”记下想法与计划日期。到期且还没有填写进展的记录会出现在“待复盘”里，不发送通知。可在“我的卦记”搜卦名、六位数字、标签或笔记正文。</p>
      <h2>资料与本机记录</h2>
      <p>观易采用 <a href="LICENSE.txt" target="_blank" rel="noreferrer">MIT 许可</a>。经文数据保留原作者 guan 的版权声明，以下参考网站的内容各依原站条款。</p>
      <p>经文底本来自 <a href="https://github.com/qingshano/yijing-data" rel="noreferrer" target="_blank">yijing-data</a>（<a href="LICENSE-yijing-data.txt" target="_blank" rel="noreferrer">MIT 许可</a>），有订正，尚待全文复核。卦辞大意参考<a href="https://zh.wikisource.org/zh-hans/周易正義" target="_blank" rel="noreferrer">《周易正义》</a>，可对照<a href="https://zh.wikisource.org/zh-hans/周易" target="_blank" rel="noreferrer">维基文库《周易》</a>。三钱法参考<a href="https://sanqing.com.tw/en/增刪卜易/" target="_blank" rel="noreferrer">《增删卜易》卷一</a>。白话提示和插图由 AI 辅助制作。</p>
      <p>点击“存入卦记”才会把六个数字和保存时间写入卦记。提问只在当前页面显示，不加入暂存、摘录、打印、海报或备份。“我的卦记”提供普通 JSON 备份（仅时间和爻值）以及带口令的加密备份（另含笔记与收藏）。笔记在浏览器中明文保存。清除浏览器数据、切换设备或移动本地文件前，先导出加密备份并用“只检查文件”核对。</p>
      <a class="sub" href="#cast">${values.length===6?'回到本次解读':'去起卦'}</a>
    </article>`;
  }
  function records() {
    return `<section class="paper history">${title('我的卦记')}
      <div class="history-shortcuts">${extras.favorites()}<button data-action="backups">备份与迁移 ↓</button></div>
      <label class="search">${icon('search')}<input id="history-search" type="search" aria-label="搜索卦记和笔记" value="${escape(historyQuery)}" autocomplete="off" maxlength="100" placeholder="搜卦名、爻值、标签或笔记"></label>
      <div class="chips note-filters" role="group" aria-label="按复盘状态筛选">
        ${Object.entries({all:'全部',noted:'有笔记',due:'待复盘',done:'已复盘'}).map(([key,label])=>
        `<button data-action="note-filter" data-value="${key}" aria-pressed="${key===noteFilter}">${label}</button>`).join('')}
      </div>
      <p id="journal-count" role="status"></p>
      <div id="history-list"></div>
      <section class="backup-area" aria-label="备份与迁移"><h2>备份与迁移</h2>
      <div class="backup"><button class="sub" data-action="export">导出 JSON</button><button class="sub" data-action="import">导入 JSON</button></div>
      <p class="hint basic-info">JSON 仅含时间和爻值。</p>
      <details class="more-read private-backup"><summary>加密备份 · 含笔记和收藏</summary>
        <p>卦记和笔记保存在当前浏览器。移动离线版或换设备前，可用口令备份卦记、笔记和收藏。两种备份均不含起卦时填写的问题。</p>
        <p class="hint" data-receipt></p>
        ${YiArchive.available()?'<div class="backup"><button class="sub" data-action="seal">加密导出</button><button class="sub" data-action="inspect">只检查文件</button><button class="sub" data-action="unseal">解密恢复</button></div>':'<p>'+YiArchive.unsupported+'</p>'}
      </details>
      </section></section>`;
  }
  function resetRecords(){
    historyQuery='';visibleRecords=16;noteFilter='all';render();
  }
  let reviews;
  let reviewsFrame=0, midnight;
  function scheduleMidnight(){
    clearTimeout(midnight);
    if(!$('#history-list'))return;
    const now=new Date();
    const next=new Date(now);
    next.setHours(24,0,0,50);
    midnight=setTimeout(()=>{
      if($('#history-list'))refreshReviews();
      scheduleMidnight();
    },next-now);
  }
  function refreshReviews(){
    reviews=null;
    if($('#history-list'))displayRecords();
    else if($('.result'))updateRecordActions();
  }
  function noteLabel(id) {
    const entry=reviews.get(id);
    if(!entry)return '写复盘';
    if(entry.state==='invalid')return '笔记异常';
    const label={noted:'有笔记',scheduled:'已计划',due:'待复盘',done:'已复盘'}[entry.state];
    return `<span class="state-${entry.state}">${label}</span>`+
      (entry.date?'<small>'+escape(entry.date)+'</small>':'')+
      (entry.tags?'<small translate="no">'+escape(entry.tags)+'</small>':'');
  }
  function reviewIndex(today){
    if(!reviews || today!==reviews.today){
      reviews=YiNotebook.reviews(journal.list(),id=>{
        const raw=notebook.raw(id);
        return raw===null?null:YiNotebook.decode(raw);
      },today,text=>YiRecords.normalize(YiCharacters.simple(text)));
    }
    return reviews;
  }
  function recordAction(bottom=false){
    const css=bottom?'primary record-action':'record-action';
    if(!saved)return `<button class="${css}" data-action="save">${bottom?'':icon('save')}存入卦记</button>`;
    let label='写复盘';
    try {
      if(YiNotebook.hasContent(notebook.note(saved)))label='看笔记';
    } catch {label='查笔记';}
    return `<button class="${css}" data-action="note" data-value="${saved}" aria-label="已存入卦记，${label}">${bottom?icon('pen'):'已存 · '}${label}</button>`;
  }
  function updateRecordActions(){
    for(const btn of main.querySelectorAll('.record-action')){
      const focus=btn===document.activeElement;
      const tpl=document.createElement('template');
      tpl.innerHTML=recordAction(btn.classList.contains('primary'));
      const next=tpl.content.firstElementChild;
      btn.replaceWith(next);
      if(focus)next.focus({preventScroll:true});
    }
  }
  function scheduleReviewRefresh(){
    reviews=null;
    if(reviewsFrame)return;
    reviewsFrame=requestAnimationFrame(()=>{reviewsFrame=0;refreshReviews();});
  }
  function displayRecords() {
    archiveView.update();
    const list = $('#history-list');
    const active=list.contains(document.activeElement)?document.activeElement:null;
    const keepId=active?.closest('.record')?.querySelector('[data-action=open]')?.dataset.id;
    const priorCount=active?.dataset.action==='more'?list.querySelectorAll('.record').length:0;
    try {
      const notes=reviewIndex(YiNotebook.day());
      const filter=noteFilter==='all'?null:id=>notes.filter(id,noteFilter);
      const compare=noteFilter==='due'?notes.earliest:null;
      const {rows,total,matched}=journal.page(YiCharacters.simple(historyQuery),visibleRecords,filter,notes.matches,compare);
      const due=$('[data-action=note-filter][data-value=due]');
      due.textContent=notes.due?'待复盘 '+notes.due:'待复盘';
      due.classList.toggle('has-due',notes.due>0);
      $('[data-action="export"]').disabled = !total;
      $('#journal-count').textContent = total ? (historyQuery.trim() || noteFilter!=='all' ? '找到 '+matched+' 条，共 '+total+' 条' : '共 '+total+' 条') : '';
      if(noteFilter==='due' && matched>1)$('#journal-count').textContent+=' · 按到期日排序';
      list.innerHTML = rows.map(item => {
        const {base, next} = read(Yi.parse(item.code));
        return `<div class="record"><button data-action="open" data-id="${item.id}" data-value="${item.code}">${graph(base)}
          <span><b>${base.fullName} · ${next?'之'+next.name:'静卦'}</b>
          <small>${new Date(item.date).toLocaleString('zh-CN')}　${item.code}</small></span></button>
          <button class="note-link" data-action="note" data-value="${item.id}">${noteLabel(item.id)}</button>
          <button data-action="remove" data-value="${item.id}">删除</button></div>`;
      }).join('') || (total ? '<p class="empty">'+(noteFilter==='due'&&!historyQuery.trim()?'暂无到期的复盘。写笔记时可设置计划日期。':'没有匹配的卦记。')+'<button data-action="clear-history">查看全部</button></p>' :
        '<div class="empty">还没有卦记。读完一卦后，点击“存入卦记”即可在这里回看。<p><a class="sub" href="#cast">回到起卦</a></p></div>');
      if (matched>visibleRecords) list.insertAdjacentHTML('beforeend','<button class="sub more" data-action="more">查看更多 · 剩余 '+(matched-visibleRecords)+' 条</button>');
      if(keepId){
        const row=list.querySelector('[data-id="'+keepId+'"]')?.closest('.record');
        const target=row?.querySelector('[data-action="'+active.dataset.action+'"]');
        (target||$('#history-search')).focus({preventScroll:true});
      }else if(priorCount){
        list.querySelectorAll('[data-action=open]')[priorCount]?.focus({preventScroll:true});
      }
    } catch (err) {
      $('[data-action="export"]').disabled = true;
      $('#journal-count').textContent = '';
      list.textContent=err.message+' 你仍可用六个数字手动复现结果。';
    }
  }
  function syncSaved() {
    if (!saved) return;
    try {
      if (journal.hasId(saved)) return;
    } catch {
      // When storage cannot be read, keep the cast on the page and let the user retry.
    }
    saved = '';
    updateRecordActions();
  }
  window.addEventListener('storage', event=>{
    if (!event.key || event.key.startsWith(YiNotebook.starPrefix)) {
      const old=$('.favorites');
      if(old){
        const wasOpen=old.open;
        old.outerHTML=extras.favorites();
        $('.favorites').open=wasOpen;
      }
      document.querySelectorAll('.star').forEach(btn=>{
        const active=btn===document.activeElement;
        const temp=document.createElement('template');
        temp.innerHTML=extras.star(btn.dataset.value);
        const replacement=temp.content.firstElementChild;
        btn.replaceWith(replacement);
        if(active)replacement.focus({preventScroll:true});
      });
    }
    if (event.key?.startsWith(YiNotebook.notePrefix)) {
      scheduleReviewRefresh();
      return;
    }
    if (event.key !== YiRecords.key && event.key !== null) return;
    syncSaved();
    if (document.body.dataset.page === 'records') scheduleReviewRefresh();
  });
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden){
      syncSaved();
      if($('#history-list')||saved)scheduleReviewRefresh();
      scheduleMidnight();
    }
  });
  function download(text, type, name) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text],{type}));
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  function excerpt() {
    return YiLanguage.render(YiReading.summary(read(values),values,topic));
  }
  function exportReading() {
    showDialog('本次摘录', `<p>包括卦象、经文、白话和选中的情境提示，已隐去你的问题。</p>
      <textarea id="excerpt" rows="9" readonly aria-label="本次解读摘录"></textarea>
      <div class="dialog-actions"><button data-action="download">保存为文本</button>
      <button class="primary" data-action="clipboard">复制文字</button></div>
      <p id="copy-info" role="status"></p>`);
    $('#excerpt').value=excerpt();
  }
  async function copyText() {
    const field = $('#excerpt');
    const message = $('#copy-info');
    const btn = modal.querySelector('[data-action="clipboard"]');
    try {
      await navigator.clipboard.writeText(field.value);
      btn.textContent='已复制';
    } catch {
      field.focus(); field.select();
      message.textContent='文字已选中，请用系统的复制功能，或选择“保存为文本”。';
    }
  }
  $('#import-file').addEventListener('change',e=>{
    const file=e.target.files[0];e.target.value='';
    if(file)archiveView.plain(file);
  });
  function render(event) {
    if (event?.type==='hashchange' && extras.keepDraft()) {
      history.replaceState(null,'',event.oldURL);
      return;
    }
    if (modal.open) modal.close();
    $('#notice').classList.remove('visible');
    $('#notice').textContent = '';
    const [part, id, target] = route().split('/');
    const g = Book.find(item => String(item.id) === id);
    let page = part === 'book' && g ? 'book' : Object.hasOwn(pages,part) ? part : 'cast';
    if (page === 'cast' || page === 'result') page = values.length === 6 ? 'result' : 'cast';
    if (previousPage === 'library' && page==='book') libraryScroll = window.scrollY;
    if (previousPage === 'result' && values.length===6 && (page!=='result' || route()==='cast')) {
      resultView = { scroll: window.scrollY, details: [...main.querySelectorAll('details')].map(el=>el.open) };
    }
    const scroll = page==='result' ? resultView?.scroll || 0 : page === 'library' && previousPage === 'book' ? libraryScroll : 0;
    reviews=null;
    previousPage = page;
    $('#cast-link').textContent = values.length === 6 ? '读卦' : '起卦';
    const nav = ['book','matrix'].includes(page) ? 'library' : page === 'result' ? 'cast' : page;
    document.querySelectorAll('header a:not(.brand)').forEach(a => {
      if (a.hash === '#'+nav) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current');
    });
    document.body.dataset.page = page;
    document.title = '观易 · '+(pages[page] || g.fullName);
    main.classList.toggle('large',largeText);
    main.innerHTML = ({cast,result,guide,library,records,matrix:extras.matrix,book:()=>bookPage(g)})[page]();
    if (page === 'result') {
      study.mount(read(values));
      window.GuanyiTutor?.mount($('#thought'),values.join(''));
    }
    if (page === 'library') search();
    if (page === 'records') displayRecords();
    scheduleMidnight();
    if (page === 'cast') $('#live').textContent='';
    $('#foot').innerHTML = page === 'cast' ? privacy : '观易　·　《周易》研读与自省';
    if (page==='result' && resultView) {
      main.querySelectorAll('details').forEach((el,i)=>el.open=!!resultView.details[i]);
      resultView = null;
    }
    main.focus({preventScroll:true});
    window.scrollTo(0,scroll);
    if (page==='book' && /^(?:-1|[0-6]|tuan|image|xiang-[0-6])$/.test(target)) {
      const hit = target==='-1' ? $('#base') : document.getElementById(/^\d$/.test(target)?'line-'+target:target);
      if (hit) {
        const parent = hit.closest('details');
        if (parent) parent.open=true;
        hit.classList.add('matched-passage');
        const label = hit.querySelector('h3 span');
        if (label) label.textContent = g.fullName+' · '+label.textContent;
        goToText(hit,false,true);
      }
    }
    const resumeRow=page==='records' && returnRecord && returnRecord.id===saved &&
      main.querySelector('.record [data-id="'+saved+'"]');
    if(resumeRow){
      const top=Math.max(8,Math.min(innerHeight-90,returnRecord.top));
      resumeRow.focus({preventScroll:true});
      window.scrollBy(0,resumeRow.getBoundingClientRect().top-top);
    }else if(page==='records' && id==='backup'){
      const panel=$('.private-backup');panel.open=true;
      panel.querySelector('summary').focus({preventScroll:true});
      panel.scrollIntoView({block:'center'});
    }
    if(page==='records')returnRecord=null;
    scheduleSection();
  }
  document.addEventListener('input', e => {
    if (e.target.id === 'question') {
      question = e.target.value;
      $('[data-action="example"]').textContent = question && !prompts.includes(question) ? '清空' : '示例';
    }
    if (e.target.id === 'history-search') {
      historyQuery=e.target.value; visibleRecords=16; displayRecords();
    }
    if (e.target.id === 'search') { query = e.target.value; search(); }
    if (e.target.id === 'word-search') {
      const needle = YiCharacters.simple(e.target.value.trim().normalize('NFKC').toLowerCase());
      let found=0;
      document.querySelectorAll('.dictionary dl>div').forEach(pair=>{
        pair.hidden = !YiCharacters.simple(pair.textContent.toLowerCase()).includes(needle);
        if (!pair.hidden) found++;
      });
      $('#word-count').textContent = !needle ? '' : found ? '找到 '+found+' 条' : '没有匹配的字词，试试更短的词。';
    }
  });
  document.addEventListener('keydown', e=>{
    if (e.isComposing || e.key !== 'Enter' || e.target.id !== 'search') return;
    const matches = document.querySelectorAll('#grid a');
    if (matches.length === 1) matches[0].click();
    else if (matches.length) matches[0].focus();
  });
  document.addEventListener('change', e=>{
    if(e.target.id!=='upper' && e.target.id!=='lower') return;
    upper=$('#upper').value; lower=$('#lower').value; search();
  });
  function confirmReset() {
    showDialog('重新起卦', '<p>当前问题和投掷进度将清空，已保存的卦记会保留。</p><div class="dialog-actions"><button data-action="close">取消</button><button data-action="confirm-reset" class="primary">重新开始</button></div>');
  }
  function recall(code, source, id) {
    const row=source==='卦记' && main.querySelector('.record [data-id="'+id+'"]');
    returnRecord=row?{id,top:row.getBoundingClientRect().top}:null;
    remember(null);
    study.reset();values = Yi.parse(code); question = ''; mode = source; topic = 'general';
    resultView = null;
    saved = source === '卦记' ? id : ''; syncSaved(); navigate('result');
  }
  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn || busy) return;
    const {action, value} = btn.dataset;
    switch(action) {
      case 'draw': case 'redraw':
        extras.drawing(v=>editValues(v,'画卦'),values);break;
      case 'poster': extras.poster(read(values));break;
      case 'example':
        question = question && !prompts.includes(question) ? '' : pick(prompts.filter(p=>p!==question));
        btn.textContent = '示例';
        $('#question').value = question; $('#question').focus(); break;
      case 'toss': case 'quick': toss(action === 'quick'); break;
      case 'manual': manual(draftCode()); break;
      case 'edit': manual(values.join(''),true); break;
      case 'discard-entry':
        showDialog('清除暂存？','<p>本次手动录入的爻值会清空。已保存的卦记不受影响。</p><div class="dialog-actions"><button data-action="close">取消</button><button data-action="clear-entry" class="primary">确认清除</button></div>');
        break;
      case 'clear-entry': modal.close();remember(null);render();break;
      case 'word':
        showDialog('字词提示', '<h3 class="headword">'+value+'</h3><p>'+Vocabulary[value]+'</p><p class="hint">释义要结合上下文理解。</p><button class="primary" data-action="close">继续阅读</button>'); break;
      case 'topic': {
        if (document.body.dataset.page === 'book') bookTopic=value;
        else topic=value;
        const panel = btn.closest('aside');
        panel.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button===btn)));
        $('#reflection').textContent=YiReading.passage(Book[Number(panel.dataset.id)-1],value);
        break;
      }
      case 'depth': study.setDepth(value); break;
      case 'expand-reading': study.full();goToText($('#base'));break;
      case 'selected-lines': goToText($('#selected-lines'));break;
      case 'trace-guide':case 'demonstrate':study.demonstrate(read(values));break;
      case 'jump': {
        study.full();
        const target=$('#line-'+value);
        const section=target.closest('#changes');
        if(section && section.offsetHeight+66<=innerHeight){
          goToText(section);
          target.focus({preventScroll:true});
        }else goToText(target,target.offsetHeight<innerHeight-110);
        break;
      }
      case 'font': changeFont(btn); break;
      case 'section':
        if (value==='all') $('#all details').open=true;
        goToText(document.getElementById(value)); break;
      case 'copy': exportReading(); break;
      case 'clipboard': copyText(); break;
      case 'download': download(excerpt(),'text/plain;charset=utf-8','观易-'+values.join('')+'.txt'); break;
      case 'print': window.print(); break;
      case 'note-filter':
        noteFilter=value;visibleRecords=16;
        document.querySelectorAll('.note-filters button').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
        displayRecords();break;
      case 'clear-history':resetRecords();$('#history-search').focus(); break;
      case 'seal': case 'unseal': case 'inspect': archiveView.open(action);break;
      case 'backups':
        returnRecord=null;modal.close();navigate('records/backup');break;
      case 'more': visibleRecords+=16; displayRecords(); break;
      case 'export':
        try { download(journal.exportText(),'application/json','观易-卦记备份.json'); }
        catch(err) {notice(err.message);}
        break;
      case 'import': $('#import-file').click(); break;
      case 'walk': case 'open': {
        const source = action === 'walk' ? '示例' : '卦记';
        const code = value || '977777';
        if (question || draftCode() || (values.length && !saved)) {
          showDialog('打开'+source, `<p>打开后会替换当前未保存的问题和卦象。</p><div class="dialog-actions"><button data-action="close">取消</button><button class="primary" data-action="recall" data-id="${btn.dataset.id || ''}" data-source="${source}" data-value="${code}">继续</button></div>`);
        } else recall(code,source,btn.dataset.id);
        break;
      }
      case 'recall': modal.close(); recall(value,btn.dataset.source,btn.dataset.id); break;
      case 'reset': case 'restart':
        if (question || !saved) confirmReset(); else reset(); break;
      case 'confirm-reset': modal.close(); reset(); break;
      case 'close': modal.close(); break;
      case 'suggest':
        upper=''; lower=''; query=value; filter='全部'; render(); $('#search').focus(); break;
      case 'filter':
        filter = value;
        document.querySelectorAll('.parts button').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.value === filter)));
        search(); break;
      case 'clear': upper=''; lower=''; query = ''; filter = '全部'; render(); break;
      case 'save':
        if (saved || values.length !== 6) return;
        try {
          saved = journal.save(values.join('')).id;
          remember(null);
          $('.audit .keep-progress')?.remove();
          archiveView.changed();
          historyQuery='';noteFilter='all';
          updateRecordActions();
          notice('已保存在本机，未保存问题文字。');
        } catch (err) { notice(err.message); }
        break;
      case 'remove':
        try {pendingRemoval={id:value,note:notebook.raw(value)};}
        catch(err){notice(err.message);break;}
        showDialog('删除这条卦记？', `<p>${escape(btn.closest('.record').querySelector('b').textContent)}<br>${escape(btn.closest('.record').querySelector('small').textContent)}</p><p>删除后连同复盘笔记一起移除，无法从本机恢复。</p><div class="dialog-actions"><button data-action="close">取消</button><button class="primary" data-action="confirm-remove" data-value="${value}">确认删除</button></div>`); break;
      case 'confirm-remove':
        modal.close();
        try {
          if (pendingRemoval?.id!==value) break;
          const removed=notebook.remove(value,pendingRemoval.note);
          if(removed)archiveView.changed();
          notice(removed?'已删除这条卦记。':'这条卦记已不在本机。');
        } catch (err) {
          if(err.incomplete)archiveView.changed();
          notice(err.message);
        } finally {pendingRemoval=null;syncSaved();refreshReviews();}
        break;
      default: extras.handle(action,value,btn);break;
    }
  });
  window.addEventListener('hashchange', render);
  window.addEventListener('scroll',scheduleSection,{passive:true});
  window.addEventListener('resize',scheduleSection);
  main.addEventListener('toggle',scheduleSection,true);
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  render();
  if(restored)notice('已恢复暂存爻值，未保留提问。');
})();
