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
        try {storage.removeItem(notePrefix+id);}
        catch {throw Error('卦记已移除，但笔记未能清理。请检查存储权限。');}
      }
      return true;
    }
    return {raw,note:id=>decode(raw(id)),save,remove};
  }
  const api={create,markdown,validate,decode,hasContent,day,notePrefix,starPrefix};
  if(typeof module==='object' && module.exports) module.exports=api;
  else root.YiNotebook=api;
})(globalThis);
