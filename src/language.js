/* Translate display text only. Routes, selectors, search keys, user-written
   tags and input values remain in the original spelling at all times. */
(function(){
  'use strict';
  const key='guanyi.script';
  let enabled=false;
  try {enabled=localStorage.getItem(key)==='hant';}catch{}
  const render=value=>enabled?YiCharacters.traditional(value):value;
  const ignored='script,style,textarea,noscript,svg,[translate="no"]';
  const originals=new WeakMap();
  const attrs=['title','aria-label','placeholder'];
  function apply(node,prop,value){
    const entry=originals.get(node)||{};
    const previous=entry[prop];
    const original=previous && previous.visible===value?previous.original:value;
    const visible=render(original);
    if(visible!==value){
      entry[prop]={original,visible};
      originals.set(node,entry);
      if(prop==='data')node.data=visible;
      else node.setAttribute(prop,visible);
    }
  }
  function update(node){
    if(!node.isConnected)return;
    if(node.nodeType===Node.TEXT_NODE) {
      if(!node.parentElement?.closest(ignored) && /[\u3400-\u9fff]/u.test(node.data)) apply(node,'data',node.data);
      return;
    }
    if(node.nodeType!==Node.ELEMENT_NODE||node.closest(ignored))return;
    for(const attr of attrs) if(node.hasAttribute(attr)) apply(node,attr,node.getAttribute(attr));
    for(const child of node.childNodes) update(child);
  }
  const observer=new MutationObserver(changes=>{
    for(const change of changes) {
      if(change.type==='childList') change.addedNodes.forEach(update);
      else if(change.type==='characterData')update(change.target);
      else if(!change.target.closest(ignored) && change.target.hasAttribute(change.attributeName)){
        apply(change.target,change.attributeName,change.target.getAttribute(change.attributeName));
      }
    }
  });
  function refresh(){
    observer.disconnect();
    document.documentElement.lang=enabled?'zh-Hant':'zh-CN';
    update(document.body);
    update(document.querySelector('title'));
    if(enabled)observer.observe(document.documentElement,{
      childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:attrs
    });
  }
  function choose(hant){
    enabled=hant;
    refresh();
    try{localStorage.setItem(key,hant?'hant':'hans');return true;}
    catch{return false;}
  }
  window.YiLanguage={render,choose,isTraditional:()=>enabled};
  if(enabled)refresh();
})();
