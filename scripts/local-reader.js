/* Included only by npm run start:ai on the loopback study page. */
(function(){
  'use strict';
  const model=document.currentScript.dataset.model;
  if(!model||location.hostname!=='127.0.0.1')return;
  let controller;
  function cancel(){controller?.abort();controller=null;}
  window.addEventListener('hashchange',cancel);
  window.addEventListener('pagehide',cancel);
  window.GuanyiTutor={mount(after,code){
    cancel();
    const panel=document.createElement('details');
    panel.className='more-read tutor';
    panel.innerHTML=`<summary>本机 AI 研读</summary>
      <p class="hint">使用本机模型 <b translate="no"></b>。点击后仅将六位爻值交给本机服务，由它配上相关经传。不包含你的问题、情境、笔记或收藏。</p>
      <button class="sub" type="button">生成研读笔记</button>
      <p role="status"></p>
      <p class="answer" translate="no"></p>
      <p class="hint">模型可能误读，请对照原文。结果不写入卦记、海报或备份。</p>`;
    after.insertAdjacentElement('afterend',panel);
    panel.querySelector('b').textContent=model;
    const button=panel.querySelector('button');
    const status=panel.querySelector('[role=status]');
    const output=panel.querySelector('.answer');
    button.onclick=async()=>{
      if(controller){
        cancel();button.textContent='重新生成';status.textContent='已停止研读。';
        return;
      }
      const current=new AbortController();
      controller=current;
      button.textContent='停止生成';
      status.textContent='正在本机研读，首次加载模型可能较慢。';
      output.textContent='';
      try{
        const response=await fetch('./read',{method:'POST',headers:{'Content-Type':'text/plain'},
          signal:current.signal,body:code,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
        const message=await response.text();
        if(controller!==current)return;
        if(response.ok){
          status.textContent='AI 辅助研读 · 仅供参考';
          output.textContent=message;
        } else status.textContent=message;
      }catch{
        if(!current.signal.aborted)status.textContent='本机研读服务不可用，仍可继续阅读原文。';
      }finally{
        if(controller===current){controller=null;button.textContent='重新生成';}
      }
    };
  }};
})();
