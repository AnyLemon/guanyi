/* Web deployment only. File opens never register a worker or request installation. */
(function(){
  'use strict';
  if(!['https:','http:'].includes(location.protocol)) return;
  let promptEvent;
  let state='正在准备离线文件…';
  const standalone=()=>matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  function display(){
    const container=document.querySelector('#install');
    if(!container)return;
    const instructions=standalone()?'已在独立窗口中打开。':
      '浏览器支持时，可从菜单选择“安装应用”或“添加到主屏幕”。在 iPhone 上可查看 Safari 分享菜单。';
    document.querySelector('#offline-status').textContent=state;
    container.querySelector('p').textContent=instructions;
    container.querySelector('button').hidden=!promptEvent || standalone();
  }
  function set(message) {state=message;display();}
  function monitor(reg){
    const update=()=>{
      if(reg.waiting && reg.active) set('新版本已就绪，保存进度并关闭所有观易页面后重新打开即可更新。');
      else if(reg.active?.state==='activated') set('离线文件已就绪，可断网重新打开本页。');
      else if(!reg.installing && !reg.active && !reg.waiting) set('离线文件未能保存，请联网后刷新重试。');
    };
    const observe=()=>{
      reg.installing?.addEventListener('statechange',update);
      update();
    };
    reg.addEventListener('updatefound',observe);
    reg.active?.addEventListener('statechange',update);
    observe();
  }
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault();promptEvent=event;display();
  });
  window.addEventListener('appinstalled',()=>{promptEvent=null;display();});
  window.GuanyiInstall={
    render(){
      const slot=document.querySelector('#install-slot');
      if(!slot)return;
      slot.innerHTML='<details id="install" class="more-read"><summary>离线使用与安装</summary><p class="hint" role="status"></p><button type="button" class="sub" hidden>安装观易</button></details>';
      slot.querySelector('button').onclick=async()=>{
        const event=promptEvent;
        promptEvent=null;display();
        try {await event?.prompt();} catch { /* The browser menu is still available. */ }
      };
      display();
    }
  };
  if(!window.isSecureContext || !('serviceWorker' in navigator)) {
    set('当前环境不支持离线缓存，请使用 HTTPS 站点或下载单文件版。');
    return;
  }
  navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(monitor)
    .catch(()=>set('无法确认离线状态，请检查网络和浏览器权限。'));
})();
