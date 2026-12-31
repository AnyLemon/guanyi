/* Separate from the original records array so v1.2 data stays readable. */
(function(root) {
  'use strict';
  const notePrefix='guanyi.reflection.', starPrefix='guanyi.star.';
  const keys={idea:1600,tags:60,date:10,review:1600};
  const changed='其他页面已修改这条笔记。为避免覆盖，请先导出当前草稿，再重新打开。';
  const invalid='笔记格式异常，已保留原有内容。';
  const fields=()=>({idea:'',tags:'',date:'',review:''});
  function day(date=new Date()) {
    return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
  }
  // Calendar dates are local. Adding 24-hour intervals would skip or repeat
  // a day across daylight-saving changes in some time zones.
  function afterDays(days,date=new Date()) {
    const value=new Date(date);
    value.setHours(12,0,0,0);
    value.setDate(value.getDate()+days);
    return day(value);
  }
  function state(note,today=day()){
    if(!hasContent(note))return 'empty';
    if(note.review.trim())return 'done';
    if(!note.date)return 'noted';
    return note.date<=today?'due':'scheduled';
  }
  // Built on demand while viewing the journal. Only nonempty notes need an
  // index. Search returns ids, never pieces of the private note for the UI.
  function reviews(rows,readNote,today,normalize) {
    const index=new Map();
    let due=0;
    for(const {id} of rows){
      let n;
      try {n=readNote(id);}
      catch {index.set(id,{state:'invalid'});continue;}
      if(!n)continue;
      const value=state(n,today);
      if(value==='empty')continue;
      if(value==='due')due++;
      index.set(id,{state:value,tags:n.tags,date:n.date,
        search:[n.tags,n.idea,n.review].filter(Boolean).map(normalize)});
    }
    return {
      today,due,
      get:id=>index.get(id),
      matches(id,needle){return !!index.get(id)?.search?.some(s=>s.includes(needle));},
      filter(id,mode){
        const entry=index.get(id);
        if(!entry || entry.state==='invalid')return false;
        return mode==='noted' || mode===entry.state;
      },
      earliest(a,b){
        const x=index.get(a).date, y=index.get(b).date;
        return x===y?0:x<y?-1:1;
      }
    };
  }
  function validate(value) {
    if (!value || Object.keys(value).some(key=>!Object.hasOwn(keys,key))) throw Error(invalid);
    const note=fields();
    for(const [k,max] of Object.entries(keys)) {
      const s=value[k];
      if(typeof s!=='string' || s.length>max) throw Error(invalid);
      note[k]=s;
    }
    if (note.date && (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(note.date) ||
        note.date.startsWith('0000') || !Number.isFinite(Date.parse(note.date)) ||
        new Date(note.date).toISOString().slice(0,10)!==note.date)) throw Error('复盘日期无效，请检查日期。');
    return note;
  }
  const hasContent=note=>Object.values(note).some(v=>v.trim());
  function decode(text) {
    if (text===null) return fields();
    try {return validate(JSON.parse(text));} catch {throw Error(invalid);}
  }
  function markdown(name,code,{idea,tags,date,review},label=x=>x) {
    const safe=v=>v.replace(/[\\<>&\[\]()*_#\x60!]/g,'\\$&');
    return `# ${label(name)} · ${code}\n\n${label('标签')}　${safe(tags)}\n\n## ${label('当时的理解')}\n\n${safe(idea)}\n\n## ${label('复盘')} ${date}\n\n${safe(review)}\n`;
  }
  function create(storage,journal) {
    function raw(id) {
      try{return storage.getItem(notePrefix+id);}
      catch{throw Error('无法读取笔记，请检查浏览器的存储权限。');}
    }
    function save(id,value,original) {
      const data=validate(value);
      if(!journal.hasId(id)) throw Error('这条卦记已被删除，请先导出草稿。');
      const current=raw(id);
      if(current!==original) throw Error(changed);
      decode(current);
      try {
        if (hasContent(data)) storage.setItem(notePrefix+id,JSON.stringify(data));
        else storage.removeItem(notePrefix+id);
      } catch {throw Error('笔记未能保存，请先导出草稿，再检查存储权限和可用空间。');}
    }
    function remove(id,original) {
      if(raw(id)!==original) throw Error('其他页面已修改笔记，取消删除。请先查看新内容。');
      if(!journal.remove(id)) return false;
      if(original!==null) {
        try {
          // A note edited during the journal write must survive deletion.
          if(raw(id)!==original || journal.hasId(id))throw Error(changed);
          storage.removeItem(notePrefix+id);
        } catch {
          // Restore only the removed row. Never overwrite another tab's list.
          const [stamp,code]=id.split('-');
          try{journal.importText(JSON.stringify([{date:Number(stamp),code}]));}
          catch{
            const failure=Error('删除未完成，卦记未能恢复。请检查存储权限和备份。');
            failure.incomplete=true;
            throw failure;
          }
          throw Error('删除未完成，已恢复卦记。请检查笔记内容或浏览器权限。');
        }
      }
      return true;
    }
    return {raw,note:id=>decode(raw(id)),save,remove};
  }
  const api={create,markdown,validate,decode,hasContent,day,afterDays,state,reviews,notePrefix,starPrefix};
  if(typeof module==='object' && module.exports) module.exports=api;
  else root.YiNotebook=api;
})(globalThis);
