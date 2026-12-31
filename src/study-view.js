'use strict';
// Progressive disclosure for the same reading. No access to the user's
// question, notebook or randomness. A mode changes presentation only.
function createStudy({$,local,showDialog,notice,withTerms,goToText,scheduleSection}){
  const modal=$('#modal');
  const modes={brief:'简明',standard:'标准',study:'研读'};
  const hints={
    brief:'看取辞重点和白话，随时可以展开原文。',
    standard:'阅读经文与白话，按需展开小象和举例。',
    study:'展开取辞依据、传文和动爻的逐条解读。'
  };
  let depth='standard',step=0;
  try{
    const value=local.getItem('guanyi.depth');
    if(Object.hasOwn(modes,value))depth=value;
  }catch{ /* Reading is always available. */ }

  function choices(){
    return `<div class="depth-switch" role="group" aria-label="解读方式">
      ${Object.entries(modes).map(([v,label])=>`<button type="button" data-action="depth" data-value="${v}" aria-pressed="${depth===v}" title="${hints[v]}">${label}</button>`).join('')}
    </div>`;
  }
  function setDepth(value,save=true){
    if(!Object.hasOwn(modes,value))return;
    const root=$('.result');
    const previous=depth;
    depth=value;
    root.dataset.depth=depth;
    root.querySelectorAll('[data-action=depth]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.value===depth)));
    if(depth==='study'||previous==='study'){
      root.querySelectorAll('.selection,.commentary,.depth-note').forEach(note=>note.open=depth==='study');
    }
    if(save){
      try {local.setItem('guanyi.depth',depth);}
      catch{notice('解读方式已切换，本次偏好无法保存。');}
    }
    $('#live').textContent=hints[depth];
    scheduleSection();
  }
  function note(g,i){
    const line=i===6?g.special:g.lines[i];
    const p=line.practice;
    const expanded=depth==='study'&&document.body.dataset.page==='result';
    return `<details class="depth-note" ${expanded?'open':''}><summary>小象、${i===6?'附辞':'爻位'}与生活举例</summary>
      <div class="detail-body">
        <div class="small-image"><b>小象传</b><p>${line.image}</p></div>
        <div><b>${i===6?'读法':'爻位'}</b><p>${YiReading.position(g,i)}</p></div>
        <div><b>生活举例</b><p>${p.example}</p></div>
        <div class="prompt"><b>问自己</b><p>${p.ask}</p></div>
      </div>
    </details>`;
  }
  const label=({g,line})=>g.name+' · '+(line?line.label:'卦辞');
  const passage=({g,line})=>line?line.text:g.judgment;
  const explain=({g,line})=>line?line.guide:g.meaning;
  const where=ref=>'#book/'+ref.g.id+'/'+ref.index;
  const citation=ref=>`<a href="${where(ref)}">${label(ref)}<span aria-hidden="true"> ›</span></a>`;
  function brief(reading){
    const {title,items}=YiReading.priorities(reading);
    return `<section class="brief-panel" aria-label="简明解读">
      <h2>这次先看什么</h2><p class="rule">${title}</p>
      ${items.map(ref=>`<div class="brief-item">${citation(ref)}<p>${explain(ref)}</p></div>`).join('')}
      ${reading.next?`<p class="brief-turn">再看${reading.next.name}卦　${reading.next.focus}</p>`:''}
      <button class="sub" type="button" data-action="expand-reading">展开标准解读</button>
    </section>`;
  }

  function steps(reading){
    const {base,next,moving}=reading;
    const {title,items}=YiReading.priorities(reading);
    const rule=[
      '',
      '只有一个位置发生变化，可以从这一爻看本卦的转折。',
      '两个位置都有变化。按这里采用的读法，先看位置较高的一爻，再对读较低的一爻。',
      '动爻和静爻各半，因此把两卦卦辞放在一起读。本页不分主次。',
      '变化的地方较多，换到之卦找两处未变的位置。这里先读位置较低的一爻。',
      '只有一个位置保持不变，转到之卦看这个位置的爻辞。',
      reading.special?'乾、坤六爻全变时另有附辞，读它来理解整体变化。':'六个位置都翻转了，这里从之卦的卦辞看整体。'
    ][moving.length];
    const first={name:'本卦',title:'本卦说了什么？',body:`<p>从下往上看，下面三爻组成${base.lower}卦，上面三爻组成${base.upper}卦，合起来是${base.fullName}。</p>
      <p class="step-source">${withTerms(base.judgment)}</p><p>${base.meaning}</p>`};
    const ask=items[0].line?.practice.ask || items[0].g.question;
    const last={name:'自省',title:'把这句话放回生活里',body:`<p class="step-source">${ask}</p>
      <p>想一个最近发生的具体场景。先分清哪些是亲眼看到的，哪些是自己的猜测，再想一件可以尝试的小事。</p>`};
    if(!next)return [first,{
      name:'静卦',title:'没有动爻，读到哪里？',
      body:`<p>六个数字只有 7 和 8，六爻都不变。这次读本卦卦辞就可以了。想再深入一点，可对照大象传。</p>
        <p class="step-source">${base.image}</p><p>生活提示　${base.guide}</p>`
    },last];
    const judgmentSeen=items.some(item=>item.g===next&&item.index===-1);
    const comparison=judgmentSeen?
      `<p>刚才读过之卦卦辞，再对照${next.name}卦的大象传。</p><p class="step-source">${next.image}</p><p>生活提示　${next.guide}</p>`:
      `<p class="step-source">${withTerms(next.judgment)}</p><p>${next.meaning}</p>`;
    return [first,{
      name:'动爻',title:'哪些爻发生了变化？',
      body:`<p>6 代表老阴，转为阳爻。9 代表老阳，转为阴爻。这里按从下到上的顺序列出 ${moving.length} 个变化位置。</p>
        <div class="motion-list">${moving.map(i=>`<button data-action="jump" data-value="${i}">${base.lines[i].label} · ${base.bits[i]==='1'?'阳转阴':'阴转阳'} ›</button>`).join('')}</div>
        <button class="trace-link" data-action="trace-guide">演示卦象变化 ›</button>`
    },{
      name:'重点',title:'这次先读哪一段？',
      body:`<p>${title}。</p>${items.map(ref=>`<div class="guided-ref">${citation(ref)}
        <p class="step-source">${withTerms(passage(ref))}</p><p>${explain(ref)}</p></div>`).join('')}
        <p class="hint">${rule}　取辞参考《易学启蒙》，不同读法可对照。</p>`
    },{
      name:'之卦',title:'变了以后，换个角度看',body:`<p>全部动爻一起翻转，${base.fullName}变为${next.fullName}。试着把“${base.keyword}”和“${next.keyword}”放在一起看。</p>
        ${comparison}
        <p class="hint">${next.focus}　之卦可供对照，不能预言事情的结果。</p>`
    },last];
  }
  function walk(reading){
    const {items}=YiReading.priorities(reading);
    return `<details id="walkthrough"><summary><b>分步读卦</b><span>${reading.moving.length===3?'对读两卦卦辞':'先读 '+label(items[0])}</span></summary>
      <div class="walk-body" tabindex="-1"></div></details>`;
  }
  function mount(reading){
    const walk=$('#walkthrough'), body=walk.querySelector('.walk-body');
    const list=steps(reading);
    function draw(index,focus){
      step=Math.max(0,Math.min(index,list.length-1));
      const item=list[step];
      body.innerHTML=`<div class="step-index" role="group" aria-label="导读步骤">${list.map((entry,i)=>`<button data-step="${i}" ${step===i?'aria-current="step"':''}>${entry.name}</button>`).join('')}</div>
        <h3><small>${step+1} / ${list.length}</small>${item.title}</h3>${item.body}
        <div class="step-actions"><button data-step="${step-1}" ${step===0?'disabled':''}>上一步</button>
          <button class="primary" data-step="${step+1}">${step===list.length-1?'选择生活情境':'下一步 · '+list[step+1].name}</button></div>`;
      if(focus){
        $('#live').textContent='第'+(step+1)+'步，'+item.title;
        goToText(body,false,true);
      }
    }
    draw(step,false);
    // A user opening the guide on a short screen should see its first lines.
    // Restoring an existing open panel from history must keep the old scroll.
    walk.querySelector('summary').addEventListener('click',()=>{
      if(walk.open)return;
      requestAnimationFrame(()=>{
        if(walk.isConnected && walk.open && body.getBoundingClientRect().bottom>innerHeight)
          walk.scrollIntoView({block:'start',behavior:'instant'});
      });
    });
    body.onclick=e=>{
      const target=e.target.closest('button[data-step]');
      if(!target)return;
      const to=Number(target.dataset.step);
      if(to===list.length)goToText($('#thought'));
      else draw(to,true);
    };
    if(depth==='study')setDepth('study',false);
  }
  function demonstrate(reading){
    if(!reading.next)return;
    const {base,next,moving}=reading;
    const frames=YiReading.frames(reading);
    const last=frames.length-1;
    showDialog('卦象变化',`<div class="trace-demo">
      <div class="trace-title">${base.fullName}<span>→</span>${next.fullName}</div>
      <div class="trace-graph" role="group" aria-label="按爻位查看变化">
        ${base.lines.map((_,i)=>{
          const at=moving.indexOf(i)+1;
          const type=at?'button':'div';
          const label=at?(base.bits[i]==='1'?'阳转阴':'阴转阳'):'不变';
          return `<${type} class="flow-line" data-line-index="${i}" ${at?'data-frame="'+at+'"':''}>
            <span>${Yi.positions[i]}</span><span class="flow-ink" aria-hidden="true"></span><span>${label}</span>
          </${type}>`;
        }).reverse().join('')}
      </div>
      <p class="frame-info" role="status"></p>
      <div class="trace-controls"><button type="button" data-trace="prev">上一步</button>
        <button type="button" class="primary" data-trace="play">播放</button>
        <button type="button" data-trace="next">下一步</button></div>
      <p class="hint">点动爻可跳到对应步骤。演示从下到上逐一翻转，实际取之卦时所有动爻同时变化。</p>
    </div>`);
    const demo=$('.trace-demo'), play=demo.querySelector('[data-trace=play]');
    let index=0,timer=null;
    function update(){
      const frame=frames[index];
      for(const row of demo.querySelectorAll('.flow-line')){
        const n=Number(row.dataset.lineIndex);
        row.dataset.bit=frame.bits[n];
        row.setAttribute('aria-label',Yi.positions[n]+'，当前为'+(frame.bits[n]==='1'?'阳爻':'阴爻')+
          (row.dataset.frame?'，查看'+base.lines[n].label+'变为'+next.lines[n].label:'，不变'));
        if(n===frame.index)row.setAttribute('aria-current','step');
        else row.removeAttribute('aria-current');
        row.classList.toggle('flipped',Number(row.dataset.frame)<=index);
      }
      const line=frame.index;
      const desc=index?base.lines[line].label+'变'+next.lines[line].label+(base.bits[line]==='1'?'，阳转阴':'，阴转阳'):'本卦 · '+base.fullName;
      demo.querySelector('.frame-info').textContent=index+' / '+last+'　'+desc+(index===last?'，得'+next.fullName:'');
      demo.querySelector('[data-trace=prev]').disabled=index===0;
      demo.querySelector('[data-trace=next]').disabled=index===last;
      play.textContent=timer!==null?'暂停':index===last?'重播':index===0?'播放':'继续';
    }
    function stop(){
      clearTimeout(timer);timer=null;
    }
    function advance(){
      stop();
      if(!modal.open || !demo.isConnected)return;
      index++;
      if(index<last)timer=setTimeout(advance,1200);
      update();
    }
    demo.onclick=e=>{
      const btn=e.target.closest('button');
      if(!btn)return;
      const running=timer!==null;
      stop();
      if(btn.dataset.trace==='play'){
        if(!running){
          if(index===last)index=0;
          timer=setTimeout(advance,650);
        }
      }else if(btn.hasAttribute('data-frame'))index=Number(btn.dataset.frame);
      else index=Math.min(last,Math.max(0,index+(btn.dataset.trace==='prev'?-1:1)));
      update();
    };
    modal.addEventListener('close',stop,{once:true});
    update();
  }
  function full(){
    if(depth==='brief')setDepth('standard');
  }
  return {choices,walk,brief,note,mount,setDepth,full,demonstrate,depth:()=>depth,reset:()=>{step=0;}};
}
