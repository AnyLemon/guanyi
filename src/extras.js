'use strict';
// Optional views. Questions and private notes never enter the poster renderer.
function createExtras({$,local,archiveView,showDialog,notice,escape,graph,bar,download,notebook,read,refreshReviews,keepControl}) {
  const modal = $('#modal');
  const order = [...'乾兑离震巽坎艮坤'];
  const symbols = [...'天泽火雷风水山地'];
  const symbol = name => symbols[order.indexOf(name)];
  const byPair = (top,bottom)=> Book.find(g=>g.upper===top && g.lower===bottom);
  const get = key => {try{return local.getItem('guanyi.'+key)}catch{return null}};
  const put = (key,value) => {
    try {
      if(value===null) local.removeItem('guanyi.'+key);
      else local.setItem('guanyi.'+key,value);
      return true;
    } catch {storageWarning();return false}
  };
  function storageWarning(){
    const message='本机存储不可用或空间不足，未能保存。';
    if(modal.open && $('#pref-status')) $('#pref-status').textContent=message;
    else notice(message);
  }
  const media = matchMedia('(prefers-color-scheme: dark)');
  let theme = ['light','dark'].includes(get('theme')) ? get('theme') : 'system', sound = get('sound')==='on', audio;
  function paint(){
    document.documentElement.dataset.theme=(theme==='dark'||(theme==='system' && media.matches))?'dark':'light';
    $('meta[name=theme-color]').content=document.documentElement.dataset.theme==='dark'?'#182322':'#fbf2e1';
  }
  paint();
  media.addEventListener?.('change',paint);
  function settings(){
    const edition=window.GuanyiTutor?'本机研读版':!$('link[rel=manifest]')?'单文件版':location.protocol==='file:'?'网站目录 · 本地文件':'网站版';
    showDialog('外观与声音',`<p>主题</p><div class="chips">${[['system','跟随系统'],['light','宣纸'],['dark','夜墨']].map(([k,v])=>`<button data-action="palette" data-value="${k}" aria-pressed="${k===theme}">${v}</button>`).join('')}</div>
    <p>显示字形</p>
    <div class="chips" role="group" aria-label="显示字形" translate="no">
      <button data-action="script" data-value="hans" aria-pressed="${!YiLanguage.isTraditional()}">简体</button>
      <button data-action="script" data-value="hant" aria-pressed="${YiLanguage.isTraditional()}">繁體</button>
    </div>
    <label class="check"><input id="coin-sound" type="checkbox" ${sound?'checked':''}>掷币音效</label>
    ${keepControl()}
    <p class="hint">暂存默认关闭，重新起卦或存入卦记时清空。</p><p id="pref-status" role="status"></p><section class="app-info" aria-label="版本与备份">
      <b>观易 v${document.documentElement.dataset.version} · ${edition}</b>
      <p class="hint" id="offline-status">${window.GuanyiTutor?'研读服务须在本机运行。':$('link[rel=manifest]')?'当前从本地目录打开，未启用网站缓存。':'已包含经文和图片，可断网打开。'}</p>
      <div id="install-slot"></div>
      <p class="hint" data-receipt></p>
      <button class="sub" data-action="backups">管理卦记备份</button>
    </section><button class="primary" data-action="close">完成</button>`);
    archiveView.update();
    window.GuanyiInstall?.render();
    $('#coin-sound').onchange=e=>{
      sound=e.target.checked;
      put('sound',sound?'on':'off');
      if(sound)ring(0);
    };
  }
  function ring(delay=.39){
    if (!sound || !window.AudioContext) return;
    try {
      audio ??= new AudioContext();
      audio.resume().catch(()=>{});
      for (const t of [0,.036,.095]){
        const start=audio.currentTime+delay+t;
        const gain=audio.createGain(), oscillator=audio.createOscillator();
        oscillator.type='triangle';
        oscillator.frequency.value=2050+Math.random()*790;
        gain.gain.setValueAtTime(.042,start);
        gain.gain.exponentialRampToValueAtTime(.0001,start+.16);
        oscillator.connect(gain).connect(audio.destination);
        oscillator.start(start);oscillator.stop(start+.17);
      }
    } catch { /* No audio should prevent casting. */ }
  }
  function drawing(finish,seed){
    const vals=seed.length===6 ? [...seed] : Array(6).fill(7);
    showDialog('手动画卦',`<p>从下向上画。点横线切换阴阳，点“动”标记动爻。</p><div class="draw">${Yi.positions.map((pos,i)=>`<div><span>${pos}</span><button type="button" data-line="${i}"></button><button data-flip="${i}" type="button" aria-label="${pos}动爻">动</button></div>`).reverse().join('')}</div>
    <p class="draw-preview" role="status"></p>
    <div class="dialog-actions"><button id="revert-draw">还原</button><button id="done-draw" class="primary">查看解读</button></div>`);
    function sync(){
      vals.forEach((v,i)=>{
        const btn=modal.querySelector(`[data-line="${i}"]`),moving=v===9||v===6;
        btn.innerHTML=bar(v)+`<span>${Yi.names[v-6]} · ${v}</span>`;
        btn.setAttribute('aria-label',Yi.positions[i]+Yi.names[v-6]+'，切换阴阳');
        btn.parentNode.classList.toggle('is-moving',moving);
        modal.querySelector(`[data-flip="${i}"]`).setAttribute('aria-pressed',moving);
      });
      const {base,next}=read(vals);
      $('.draw-preview').textContent=base.fullName+(next?' → '+next.fullName:' · 静卦');
    }
    $('.draw').onclick=e=>{
      const btn=e.target.closest('button');if(!btn)return;
      const i=Number(btn.dataset.line??btn.dataset.flip);
      vals[i]=btn.hasAttribute('data-line')?15-vals[i]:vals[i]+(vals[i]%2?(vals[i]===7?2:-2):(vals[i]===6?2:-2));
      sync();
    };
    $('#revert-draw').onclick=()=>{vals.splice(0,6,...(seed.length===6 ? seed : Array(6).fill(7)));sync()};
    $('#done-draw').onclick=()=>{modal.close();finish(vals)};
    sync();
  }
  function extraReading(g,reading){
    const relatives=YiReading.relatives(g,Book);
    const selection=reading?YiReading.selection(reading):null;
    return `<details class="more-read"><summary>卦象解析 · 互卦、错卦、综卦</summary>
      <p>上卦为${g.upper}（${symbol(g.upper)}），下卦为${g.lower}（${symbol(g.lower)}）。按八宫分属${g.palace}。</p>
      ${reading?.next?`<p>从“${g.keyword}”到“${reading.next.keyword}”<br>${reading.next.focus}</p>`:''}
      <div class="relatives">${relatives.map((h,i)=>`<a href="#book/${h.id}"><span>${['互','错','综'][i]}卦</span>${graph(h)}<b>${h.fullName}</b><small>${h.keyword}</small></a>`).join('')}</div>
      <p class="hint">互卦取二、三、四爻作下卦，三、四、五爻作上卦。错卦将阴阳全部翻转，综卦把六爻顺序倒过来。点卦名可对照原文。</p></details>
      ${selection?`<details class="more-read selection"><summary>传统取辞参考 · ${reading.moving.length} 爻动</summary><h3>${selection[0]}</h3>${selection.slice(1).map(t=>`<p>${t}</p>`).join('')}<p class="hint">参考《易学启蒙》变占法简化整理，三爻变时并读两卦，不分主次。${reading.moving.length?'下文仍完整列出本卦动爻。':''}</p></details>`:''}
      <details class="more-read commentary"><summary>读《${g.name}》彖传与象传</summary>
        ${YiLibrary.commentaries(g).map(({index,label,text},i)=>
          (i<3?'<h3>'+['彖传','大象传','小象传'][i]+'</h3>':'')+
          `<p tabindex="-1" id="${index}">${i<2?'':'<b>'+label.slice(-2)+'</b>　'}${text}</p>`).join('')}
        <p class="hint">彖传谈全卦，大象取上下卦之象，小象逐爻解说。经文与传文分列，个别异文保留底本写法。</p></details>`;
  }
  function matrix(){
    const header=(name,dir)=>`<th scope="${dir}">${name}<small>${symbol(name)}</small></th>`;
    const date=new Date(), day=Math.floor(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000);
    const today=Book[(day%64+64)%64];
    return `<section class="paper study"><div class="toolbar"><a href="#library">返回卦库</a><a href="#book/${today.id}">每日一卦 · ${today.fullName}</a></div>
      <h1>六十四卦速查</h1><p class="hint">先找左边的下卦，再找上边的上卦。点交叉处读原文。</p>
      <table class="matrix"><thead><tr><th>下＼上</th>${order.map(n=>header(n,'col')).join('')}</tr></thead><tbody>
      ${order.map(lo=>`<tr>${header(lo,'row')}${order.map(up=>{const h=byPair(up,lo);return `<td><a href="#book/${h.id}" aria-label="上${up}下${lo}，${h.fullName}"><small>${h.id}</small>${h.name}</a></td>`}).join('')}</tr>`).join('')}</tbody></table>
      <button class="sub" data-action="quiz">练习认卦</button>
      <details class="more-read"><summary>按八宫查卦</summary>${order.map(k=>`<h3>${k}宫</h3><div class="chips">${Book.filter(h=>h.palace===k+'宫').map(h=>`<a href="#book/${h.id}">${h.name}</a>`).join('')}</div>`).join('')}</details>
      </section>`;
  }
  function quiz(){
    const pool=Book.slice(), answers=[];
    while(answers.length<4) answers.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
    const item=answers[0];
    showDialog('看图认卦',`<div class="quiz">${graph(item,[],false,true)}<p>上${item.upper}下${item.lower}，是哪一卦？</p><div class="chips">${[...answers].sort((a,b)=>a.id-b.id).map(g=>`<button data-answer="${g.id}">${g.name}</button>`).join('')}</div><p role="status" id="answer"></p><button class="sub" id="again">下一题</button></div>`);
    $('.quiz .chips').onclick=e=>{
      const answer=e.target.dataset.answer;if(!answer)return;
      $('#answer').textContent=Number(answer)===item.id?'答对了！'+item.fullName+' · '+item.keyword:'再看一下。上卦为'+symbol(item.upper)+'，下卦为'+symbol(item.lower)+'。';
    };
    $('#again').onclick=quiz;
  }
  function poster(reading){
    const {base,next,moving,special}=reading;
    showDialog('卦象海报',`<p class="hint">仅包含卦象和阅读内容，不含问题、笔记或日期。</p><canvas id="poster" width="1080"></canvas><button class="primary" id="png">保存 PNG 图片</button>`);
    const canvas=$('#poster'),c=canvas.getContext('2d');
    const serif='"STKaiti","KaiTi","Songti SC","SimSun",serif';
    const ink='#203f39', red='#a13d2a', muted='#775d39';
    let y=590;
    const lines=[];
    function block(label,text,hint){
      for(const [s,size,color] of [[label,32,red],[text,46,ink],[hint,36,muted]]){
        c.font=size+'px '+serif;
        let line='';
        for(const ch of YiLanguage.render(s)){
          if(c.measureText(line+ch).width>838&&!/[。？！、，；]/.test(ch)){lines.push([line,size,color,y]);y+=size*1.55;line=''}
          line+=ch;
        }
        lines.push([line,size,color,y]);y+=size*1.55+12;
      }
      y+=38;
    }
    block('本卦 · '+base.keyword,base.judgment,base.focus);
    for(const line of [special,...moving.map(i=>base.lines[i])].filter(Boolean))block(line.label,line.text,line.guide);
    if(next)block('之卦 · '+next.keyword,next.judgment,next.focus);
    for(const {line} of YiReading.nextLines(reading))block('之卦未变爻 · '+line.label,line.text,line.guide);
    canvas.height=Math.ceil(y+140);
    const bg=c.createLinearGradient(0,0,0,canvas.height);
    bg.addColorStop(0,'#f6e8ce');bg.addColorStop(.38,'#fffaf0');bg.addColorStop(1,'#f3e7d0');
    c.fillStyle=bg;c.fillRect(0,0,1080,canvas.height);
    c.strokeStyle='#b8a27b';c.lineWidth=2;
    for(const m of [36,46])c.strokeRect(m,m,1080-2*m,canvas.height-2*m);
    function print(s,x,y,size,color,align='center'){
      c.textAlign=align;c.font=size+'px '+serif;c.fillStyle=color;c.fillText(YiLanguage.render(s),x,y);
    }
    print('观 易   ·   周 易 研 读',540,132,41,red);
    function figure(g,x,marks){
      [...g.bits].reverse().forEach((bit,i)=>{
        c.fillStyle=marks.includes(5-i)?red:ink;
        c.fillRect(x-105,195+i*34,bit==='1'?210:86,16);
        if(bit==='0')c.fillRect(x+19,195+i*34,86,16);
      });
      print(g.fullName,x,462,55,ink);
    }
    figure(base,next?305:540,moving);
    if(next){print('之',540,300,44,muted);figure(next,775,[])}
    c.fillStyle='#c5ae83';c.fillRect(104,509,872,2);
    lines.forEach(([s,size,color,h])=>print(s,108,h,size,color,'left'));
    print('观易  ·  经文数据 yijing-data © 2026 guan (MIT)',540,y+24,25,muted);
    print('github.com/AnyLemon/guanyi  ·  白话由 AI 辅助整理',540,y+67,24,muted);
    $('#png').onclick=()=>{
      const a=document.createElement('a');a.download=YiLanguage.render('观易-'+base.name+'.png');a.href=canvas.toDataURL();a.click();
    };
  }
  const starred=key=>get('star.'+key)==='1';
  function star(key){
    return `<button class="star" data-action="star" data-value="${key}" aria-pressed="${starred(key)}">${starred(key)?'★ 已收藏':'☆ 收藏'}</button>`;
  }
  function favorites(){
    const links=[];
    for(const g of Book)for(const [i,l] of [[-1,{label:'卦辞',text:g.judgment}],...g.lines.entries(),...(g.special?[[6,g.special]]:[])]){
      if(starred(g.id+'/'+i))links.push(`<a href="#book/${g.id}/${i}"><b>${g.fullName} · ${l.label}</b><br>${l.text}</a>`);
    }
    return `<details class="more-read favorites"><summary>经文收藏 · ${links.length}</summary>${links.join('')||'<p>在卦库打开一卦，点卦辞或爻辞旁的“收藏”。</p>'}</details>`;
  }
  let pendingDraft;
  function keepDraft(){
    if(!pendingDraft || !modal.open || !pendingDraft.form.isConnected || !pendingDraft.dirty())return false;
    pendingDraft.ask();
    return true;
  }
  function editNote(id){
    let original,n;
    try {
      original=notebook.raw(id);
      n=YiNotebook.decode(original);
    } catch(err) {notice(err.message);return;}
    const code=id.split('-')[1];
    const name=read(Yi.parse(code)).base.fullName;
    showDialog('复盘 · '+name,`<form id="reflection-form" autocomplete="off">
    <p class="hint">笔记在本机明文保存，普通 JSON 不含笔记。删除卦记会同时删除笔记。</p>
    <label>当时的理解<textarea name="idea" rows="3" maxlength="1600"></textarea></label>
    <label>标签<input name="tags" maxlength="60" placeholder="如 工作、读书"></label>
    <label>计划复盘日期<input name="date" type="date" min="0001-01-01" max="9999-12-31"></label>
    <div class="date-options" role="group" aria-label="快速设置复盘日期">
      <button type="button" data-days="0">今天</button>
      <button type="button" data-days="7">7 天后</button>
      <button type="button" data-days="30">30 天后</button>
      <button type="button" data-days="">清除</button>
    </div>
    <label>后来的进展<textarea name="review" rows="3" maxlength="1600"></textarea></label>
    <div class="dialog-actions"><button type="button" id="markdown">导出 Markdown</button><button class="primary">保存笔记</button></div><p id="note-error" role="alert"></p>
    <div id="discard-note" hidden><p>有尚未保存的修改，关闭会丢弃这份草稿。</p>
    <div class="dialog-actions"><button type="button" id="keep-editing">继续编辑</button><button type="button" id="discard">放弃修改</button></div></div></form>`);
    const form=$('#reflection-form');
    // Assign form values as text. Parsing textarea content as HTML would
    // remove a leading newline from a previously saved note.
    for(const [key,value] of Object.entries(n))form.elements[key].value=value;
    const date=form.elements.date;
    const shortcuts=[...form.querySelectorAll('[data-days]')];
    const reflectDate=()=>{
      const now=new Date();
      for(const button of shortcuts) {
        const days=button.dataset.days;
        if(days)button.setAttribute('aria-pressed',String(date.value===YiNotebook.afterDays(+days,now)));
        else button.disabled=!date.value;
      }
    };
    date.oninput=reflectDate;
    shortcuts.forEach(button=>button.onclick=()=>{
      const days=button.dataset.days;
      date.value=days?YiNotebook.afterDays(+days):'';
      reflectDate();
    });
    reflectDate();
    const fields=()=>Object.fromEntries(new FormData(form));
    const baseline=JSON.stringify(fields());
    const dirty=()=>baseline!==JSON.stringify(fields());
    const discard=$('#discard-note');
    const ask=()=>{
      discard.hidden=false;
      $('#keep-editing').focus();
    };
    pendingDraft={form,dirty,ask};
    const confirmClose=e=>{
      if(keepDraft()){e.preventDefault();e.stopPropagation();}
    };
    modal.querySelector('.dismiss').onclick=confirmClose;
    modal.oncancel=confirmClose;
    $('#keep-editing').onclick=()=>{discard.hidden=true;form.elements.idea.focus()};
    $('#discard').onclick=()=>modal.close();
    const warn=e=>{ if(modal.open && form.isConnected && dirty()){e.preventDefault();e.returnValue=true;} };
    window.addEventListener('beforeunload',warn);
    modal.addEventListener('close',()=>{
      window.removeEventListener('beforeunload',warn);
      if(pendingDraft?.form===form) pendingDraft=null;
      if (modal.oncancel===confirmClose) modal.oncancel=null;
      form.remove();
    },{once:true});
    $('#markdown').onclick=()=>{
      download(YiNotebook.markdown(name,code,fields(),YiLanguage.render),
        'text/markdown;charset=utf-8',YiLanguage.render('观易复盘-'+id+'.md'));
    };
    form.onsubmit=e=>{
      e.preventDefault();const data=fields();
      try{
        notebook.save(id,data,original);
        archiveView.changed();
        modal.close();refreshReviews();notice('已更新本机笔记。');
      }catch(err){$('#note-error').textContent=err.message}
    };
  }
  function handle(action,value,btn){
    switch(action){
      case 'settings':settings();break;
      case 'script':
        if (!YiLanguage.choose(value==='hant')) storageWarning();
        modal.querySelectorAll('[data-action="script"]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));break;
      case 'palette':
        theme=value;put('theme',theme);paint();
        modal.querySelectorAll('[data-action="palette"]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));break;
      case 'quiz':quiz();break;
      case 'note':editNote(value);break;
      case 'star':
        if(put('star.'+value,starred(value)?null:'1')){
          archiveView.changed();
          const selected=starred(value);
          for(const star of document.querySelectorAll('.star')){
            if(star.dataset.value!==value)continue;
            star.setAttribute('aria-pressed',String(selected));
            star.textContent=selected?'★ 已收藏':'☆ 收藏';
          }
        }break;
    }
  }
  return {ring,handle,keepDraft,drawing,extraReading,matrix,poster,star,favorites};
}
