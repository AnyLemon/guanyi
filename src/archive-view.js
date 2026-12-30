'use strict';
function createArchiveView({$,local,journal,showDialog,notice,download,refresh}) {
  const archive=YiArchive.create(local,journal,Book);
  const modal=$('#modal');
  function open(importing) {
    if(!YiArchive.available()) {notice(YiArchive.unsupported);return;}
    const action=importing?'恢复加密备份':'导出加密备份';
    const help=importing?'选择 .gybackup 文件。解密后先核对数量，确认合并后才写入本机。':
      '包含卦记、笔记和收藏，不含起卦时填写的问题。请设置独立长口令，遗忘后无法找回。';
    showDialog(action,`<form id="archive" autocomplete="off">
      <p>${help}</p>
      ${importing?'<label>加密文件<input type="file" name="backup" accept=".gybackup,application/octet-stream" required></label>':''}
      <label>备份口令<input type="password" name="password" required autocomplete="off" maxlength="256" ${importing?'':'placeholder="至少 12 个字符"'}></label>
      ${importing?'':'<label>再输入一次<input type="password" name="repeat" required autocomplete="off" maxlength="256"></label>'}
      <p class="hint">操作均在本机完成。加密只保护导出的文件，浏览器内的笔记仍为明文。</p>
      <p id="archive-status" role="status"></p>
      <div class="dialog-actions"><button type="button" data-action="close">取消</button>
      <button class="primary" type="submit">${importing?'解密预览':'加密并下载'}</button></div></form>`);
    const form=$('#archive'), primary=form.querySelector('.primary'), status=$('#archive-status');
    const active=()=>modal.open && form.isConnected;
    const password=form.elements.password;
    const initial=primary.textContent;
    let archiveData, preview;
    function clear(){
      form.reset();form.remove();
      archiveData=preview=null;
    }
    modal.addEventListener('close',clear,{once:true});
    form.onsubmit=async e=>{
      e.preventDefault();
      if(primary.disabled || !active()) return;
      primary.disabled=true;
      status.textContent='正在处理…';
      try {
        if(!importing){
          if(password.value!==form.elements.repeat.value) throw Error('两次口令不一致，请重新输入。');
          const snapshot=archive.collect();
          if(!snapshot.records.length&&!snapshot.favorites.length) throw Error('暂无卦记或收藏可以备份。');
          const bytes=await YiArchive.seal(snapshot,password.value);
          if(!active()) return;
          download(bytes,'application/octet-stream','观易备份-'+YiNotebook.day()+'.gybackup');
          clear();modal.close();notice('已生成加密备份，请妥善保管文件和口令。');
        }else if(!preview){
          const file=form.elements.backup.files[0];
          if(!file || file.size>YiArchive.limit) throw Error('请选择不超过 16 MB 的加密文件。');
          const data=await YiArchive.unseal(new Uint8Array(await file.arrayBuffer()),password.value);
          if(!active()) return;
          const counts=archive.preview(data);
          archiveData=data;preview=counts;
          password.value='';
          for(const label of form.querySelectorAll('label')){
            label.hidden=true;
            label.querySelector('input').disabled=true;
          }
          status.textContent='将新增卦记 '+counts.added+' 条、笔记 '+counts.notesAdded+' 条、收藏 '+counts.starsAdded+' 条。重复项跳过。'+
            (counts.conflicts?'有 '+counts.conflicts+' 条笔记内容不同，保留本机版本。':'已有笔记会保留。');
          primary.textContent='确认合并';
        }else{
          const counts=archive.restore(archiveData,preview);
          clear();modal.close();refresh();
          notice('已恢复卦记 '+counts.added+' 条、笔记 '+counts.notesAdded+' 条、收藏 '+counts.starsAdded+' 条。');
        }
      } catch(err) {
        status.textContent=err.message;
        primary.textContent=initial;
        if(preview){
          archiveData=preview=null;
          for(const label of form.querySelectorAll('label')){
            label.hidden=false;label.querySelector('input').disabled=false;
          }
        }
      } finally {primary.disabled=false;}
    };
  }
  return {open};
}
