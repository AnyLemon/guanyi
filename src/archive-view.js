'use strict';
function createArchiveView({$,local,journal,showDialog,notice,download,refresh,read}){
  const archive=YiArchive.create(local,journal,Book);
  const modal=$('#modal');
  const receiptKey='guanyi.exported';
  const day=stamp=>YiNotebook.day(new Date(stamp));
  function range({oldest,newest}){
    if(!oldest)return '没有卦记日期';
    const a=day(oldest), b=day(newest);
    return a===b?a:a+' 至 '+b;
  }
  // A timestamp records the browser download request, never proof of a saved file.
  function receipt(){
    try{
      const stamp=Number(local.getItem(receiptKey));
      if(!stamp||!Number.isFinite(new Date(Math.abs(stamp)).getTime()))return '本浏览器暂无加密导出记录。';
      const time=new Date(Math.abs(stamp)).toLocaleString('zh-CN',{hour12:false});
      return '上次生成加密文件　'+time+(stamp<0?'。之后有改动，建议重新导出。':'。请核对下载的文件。');
    }catch{return '无法读取本机导出记录。';}
  }
  const update=()=>document.querySelectorAll('[data-receipt]').forEach(p=>p.textContent=receipt());
  function changed(){
    try{
      const stamp=Number(local.getItem(receiptKey));
      if(stamp>0) local.setItem(receiptKey,String(-stamp));
    }catch{ /* Optional information must never abort a successful save. */ }
    update();
  }
  window.addEventListener('storage',e=>{if(!e.key||e.key===receiptKey)update();});
  function fileError(error){
    return ['NotReadableError','NotFoundError'].includes(error.name)
      ?'暂时无法读取文件。请确认文件已下载到本机，再重新选择。':error.message;
  }
  async function plain(file){
    const history=$('#history-list');
    try {
      if(file.size>2097152)throw Error('备份过大，请选择 2 MB 以内的 JSON 文件。');
      const text=await file.text();
      if(!history?.isConnected || modal.open)return;
      const plan=journal.planImport(text);
      showDialog('核对 JSON 备份',`<div class="file-report">
        <b>卦记 ${plan.total} 条</b><p>${range(plan)}</p></div>
        <p>将新增 ${plan.added} 条，跳过 ${plan.skipped} 条重复记录。只导入时间和爻值，不更改笔记与收藏。</p>
        <div class="dialog-actions"><button data-action="close">取消</button>
        <button class="primary" id="apply-json">${plan.added?'确认导入':'完成'}</button></div>`);
      $('#apply-json').onclick=()=>{
        modal.close();
        try{
          const {added,skipped}=plan.commit();
          if(added){changed();refresh();}
          notice('已导入 '+added+' 条，跳过 '+skipped+' 条重复记录。');
        }catch(err){notice(err.message);}
      };
    }catch(err){notice(fileError(err));}
  }
  // Paginate locally so even large archives only render one pair of notes.
  function compare(box,differences){
    if(!differences.length)return;
    box.innerHTML=`<section class="compare-notes" aria-label="笔记对照">
      <div class="conflict-nav"><button type="button">上一条</button><b aria-live="polite"></b><button type="button">下一条</button></div>
      <h3></h3><div class="note-columns"></div>
      <button type="button" class="sub">另存备份笔记为 Markdown</button>
      <p class="hint">副本是明文文件。合并会保留本机笔记。</p></section>`;
    const [prev,next,copy]=box.querySelectorAll('button');
    const fields={idea:'当时的理解',tags:'标签',date:'计划复盘日期',review:'后来的进展'};
    const columns=box.querySelector('.note-columns');
    let index=0;
    function draw(){
      const pair=differences[index], [time,code]=pair.id.split('-');
      const name=read(Yi.parse(code)).base.fullName;
      box.querySelector('b').textContent='冲突 '+(index+1)+' / '+differences.length;
      box.querySelector('h3').textContent=name+' · '+code+' · '+new Date(+time).toLocaleString('zh-CN');
      prev.disabled=index===0;
      next.disabled=index===differences.length-1;
      columns.replaceChildren();
      for(const [key,title] of [['local','本机笔记'],['backup','备份笔记']]){
        const dl=document.createElement('dl');
        dl.innerHTML='<dt>'+title+'</dt>';
        for(const [field,label] of Object.entries(fields)){
          const different=pair.local[field]!==pair.backup[field];
          if(!different && !pair[key][field])continue;
          const dt=document.createElement('dt'), dd=document.createElement('dd');
          dt.textContent=label+(different?' · 不同':'');
          if(different)dt.className='different';
          dd.setAttribute('translate','no');
          dd.textContent=pair[key][field]||'—';
          dl.append(dt,dd);
        }
        columns.append(dl);
      }
      copy.onclick=()=>download(YiNotebook.markdown(name,code,pair.backup,YiLanguage.render),
        'text/markdown;charset=utf-8',YiLanguage.render('观易复盘-备份副本-'+pair.id+'.md'));
    }
    prev.onclick=()=>{if(index>0){index--;draw();}};
    next.onclick=()=>{if(index<differences.length-1){index++;draw();}};
    draw();
  }
  function open(mode){
    if(!YiArchive.available()){notice(YiArchive.unsupported);return;}
    const importing=mode!=='seal', check=mode==='inspect';
    const action=check?'检查加密备份':importing?'恢复加密备份':'导出加密备份';
    const help=check?'核对文件、口令和内容格式。不会读取或合并本机卦记。':
      importing?'选择 .gybackup 文件，核对差异后再决定是否合并。':
        '包含卦记、笔记和收藏，不含提问。请使用独立长口令，遗忘后无法找回。';
    showDialog(action,`<form id="archive" autocomplete="off">
      <div class="archive-entry"><p>${help}</p>
      ${importing?'<label>加密文件<input type="file" name="backup" accept=".gybackup,application/octet-stream" required></label>':''}
      <label>备份口令<input type="password" name="password" required autocomplete="off" maxlength="256" ${importing?'':'placeholder="至少 12 个字符"'}></label>
      ${importing?'':'<label>再输入一次<input type="password" name="repeat" required autocomplete="off" maxlength="256"></label>'}
      <p class="hint">只在本机处理。加密只保护导出的文件，浏览器内的笔记仍为明文。</p></div>
      <div class="file-report" hidden tabindex="-1"></div>
      <p id="archive-status" role="status"></p>
      <div class="conflicts"></div>
      <div class="dialog-actions"><button type="button" data-action="close">取消</button>
      <button class="primary" type="submit">${check?'只检查文件':importing?'解密预览':'加密并下载'}</button></div></form>`);
    const form=$('#archive'), primary=form.querySelector('.primary'), status=$('#archive-status');
    const entry=form.querySelector('.archive-entry'), report=form.querySelector('.file-report');
    const box=form.querySelector('.conflicts'), cancel=form.querySelector('[data-action=close]');
    const active=()=>modal.open && form.isConnected;
    const password=form.elements.password;
    const initial=primary.textContent;
    let archiveData, preview;
    function clear(){
      form.reset();form.remove();
      archiveData=preview=null;
    }
    modal.addEventListener('close',clear,{once:true});
    function reset(message){
      status.textContent=message;
      if(!entry.hidden)return;
      form.reset();
      preview=archiveData=null;
      report.hidden=true;box.replaceChildren();
      entry.hidden=false;
      for(const input of entry.querySelectorAll('input'))input.disabled=false;
      cancel.textContent='取消';
      cancel.onclick=null;cancel.dataset.action='close';
      primary.textContent=initial;
      primary.type='submit';
      primary.onclick=null;
    }
    function confirm(e){
      e.preventDefault();
      if(!active())return;
      try{
        const counts=archive.restore(archiveData,preview);
        clear();modal.close();
        changed();refresh();
        notice('已恢复卦记 '+counts.added+' 条、笔记 '+counts.notesAdded+' 条、收藏 '+counts.starsAdded+' 条。');
      }catch(err){reset(err.message);form.elements.backup.focus();}
    }
    function showReport(data){
      const plan=check?null:archive.preview(data);
      const summary=check?archive.inspect(data):plan.report;
      entry.hidden=true;
      for(const input of entry.querySelectorAll('input')){
        input.value='';input.disabled=true;
      }
      report.hidden=false;
      report.innerHTML=`<b>文件检查通过</b><p>卦记 ${summary.records} 条、笔记 ${summary.notes} 条、收藏 ${summary.favorites} 条</p><p>${range(summary)}</p>`;
      primary.type='button';
      if(check){
        status.textContent='文件可解密，格式有效。本机数据未更改。';
      }else{
        const c=plan.counts;
        status.textContent='将新增卦记 '+c.added+' 条、笔记 '+c.notesAdded+' 条、收藏 '+c.starsAdded+' 条。'+
          (c.conflicts?'有 '+c.conflicts+' 条笔记内容不同，保留本机版本。':'已有内容不变。');
        compare(box,plan.differences);
        if(c.added+c.notesAdded+c.starsAdded>0){
          archiveData=data;preview=plan;
          primary.textContent='确认合并';
          primary.onclick=confirm;
        }
      }
      if(!preview){
        primary.textContent='完成';
        primary.onclick=()=>modal.close();
        cancel.textContent='再选文件';
        cancel.removeAttribute('data-action');
        cancel.onclick=e=>{e.stopPropagation();reset('');form.elements.backup.focus();};
      }
      report.focus();
    }
    form.onsubmit=async e=>{
      e.preventDefault();
      if(primary.disabled || !active() || entry.hidden)return;
      primary.disabled=true;
      for(const input of entry.querySelectorAll('input'))input.disabled=true;
      status.textContent='正在处理…';
      try {
        if(importing){
          const file=form.elements.backup.files[0];
          if(!file || file.size>YiArchive.limit)throw Error('请选择不超过 16 MB 的加密文件。');
          const pass=password.value;
          const data=await YiArchive.unseal(new Uint8Array(await file.arrayBuffer()),pass);
          if(active())showReport(data);
        }else{
          if(password.value!==form.elements.repeat.value) throw Error('两次口令不一致，请重新输入。');
          const snapshot=archive.collect();
          if(!snapshot.records.length&&!snapshot.favorites.length)throw Error('暂无卦记或收藏可以备份。');
          archive.inspect(snapshot);
          const bytes=await YiArchive.seal(snapshot,password.value);
          if(!active())return;
          download(bytes,'application/octet-stream','观易备份-'+YiNotebook.day()+'.gybackup');
          try{
            const same=JSON.stringify(snapshot)===JSON.stringify(archive.collect());
            local.setItem(receiptKey,String((same?1:-1)*Date.now()));
          }catch{ /* Keep the previous status when receipts cannot be saved. */ }
          update();clear();modal.close();notice('已生成加密备份，请核对文件并妥善保管口令。');
        }
      }catch(err){
        if(active())reset(fileError(err));
      }finally{
        if(!entry.hidden)for(const input of entry.querySelectorAll('input'))input.disabled=false;
        primary.disabled=false;
      }
    };
  }
  return {open,plain,update,changed};
}
