/* One optional slot, scoped to a single tab and app directory. Only validated
   digits, their input method and the most recent unfinished roll can enter it. */
(function(root){
  'use strict';
  const methods={roll:'投掷',manual:'手录',pair:'卦名',draw:'画卦'};
  const prefix='guanyi.progress.v1:';
  const failure='无法暂存进度，请先记下爻值再刷新。';
  function decode(text) {
    if(typeof text!=='string' || text.length>24)return null;
    const m=/^(roll|manual|draw|pair|draft):([6-9]{1,6})(?::([23]{3}))?$/.exec(text);
    if(!m)return null;
    const [,kind,code,last]=m;
    const coins=last?[...last].map(Number):[];
    if(kind==='roll' && code.length<6) {
      if(!last || coins.reduce((a,b)=>a+b,0)!==Number(code.at(-1)))return null;
    } else if(last || (kind!=='draft' && code.length!==6))return null;
    return {kind,code,coins};
  }
  function encode(data){
    if(!data)return 'on';
    const {kind,code,coins=[]}=data;
    if(typeof code!=='string' || typeof kind!=='string' || !Array.isArray(coins) ||
        coins.some(v=>v!==2 && v!==3))throw Error(failure);
    const text=kind+':'+code+(coins.length?':'+coins.join(''):'');
    const decoded=decode(text);
    if(!decoded || decoded.kind!==kind || decoded.code!==code)throw Error(failure);
    return text;
  }
  function create(storage,path) {
    const key=prefix+path.replace(/\/index\.html$/,'/');
    let current=null;
    try {
      const raw=storage.getItem(key);
      if(raw==='on' || decode(raw))current=raw;
    } catch { /* Browser storage may be blocked. Keep the page usable. */ }
    function set(enabled,data){
      const text=enabled?encode(data):null;
      if(text===current)return;
      if(text===null) {
        try{storage.removeItem(key);}
        catch{throw Error('无法清除暂存，请检查存储权限或关闭此标签页。');}
      } else {
        try{storage.setItem(key,text);}
        catch{
          // An earlier roll must not look like the latest one on refresh.
          if(current!==null) {
            try{storage.removeItem(key);}
            catch{throw Error('暂存失败，刷新可能恢复较早的进度。请先记下本次爻值。');}
            current=null;
          }
          throw Error(failure);
        }
      }
      current=text;
    }
    return {
      enabled:()=>current!==null,
      read:()=>decode(current),
      set,
      update(data){if(current!==null)set(true,data);}
    };
  }
  const api={methods,create};
  if(typeof module==='object' && module.exports)module.exports=api;
  else root.YiProgress=api;
})(globalThis);
