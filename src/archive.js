/* Optional portable archive. All key material is transient. No network or storage
   access is needed for encryption. The fixed v1 header defines all parameters. */
(function(root){
  'use strict';
  const notes=typeof module==='object' && module.exports ? require('./notebook.js') : root.YiNotebook;
  const encoder=new TextEncoder();
  const header=encoder.encode('GUANYI-BACKUP-1\n');
  const limit=16*1024*1024;
  const unsupported='此环境不支持本机加密。请用支持 Web Crypto 的浏览器打开离线版，或使用 HTTPS 站点。';
  const invalid='备份内容不完整或版本不兼容，未导入。';
  const tooLarge='加密备份上限为 16 MB。';
  const available=()=>Boolean(root.crypto?.subtle && root.crypto.getRandomValues);

  async function derive(password,salt,usage){
    if(!available()) throw Error(unsupported);
    if(typeof password!=='string'||!password.trim()||password.length>256) throw Error('请填写备份口令。');
    const subtle=root.crypto.subtle;
    const key=await subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
    return subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},
      key,{name:'AES-GCM',length:256},false,[usage]);
  }
  async function seal(data,password) {
    if(!available()) throw Error(unsupported);
    if([...password.trim()].length<12) throw Error('请使用至少 12 个字符的独立长口令。');
    const bytes=encoder.encode(JSON.stringify(data));
    if(bytes.length+header.length+44>limit) throw Error(tooLarge);
    const salt=root.crypto.getRandomValues(new Uint8Array(16));
    const iv=root.crypto.getRandomValues(new Uint8Array(12));
    const key=await derive(password,salt,'encrypt');
    const ciphertext=await root.crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:header},key,bytes);
    const output=new Uint8Array(header.length+28+ciphertext.byteLength);
    output.set(header);
    output.set(salt,header.length);
    output.set(iv,header.length+16);
    output.set(new Uint8Array(ciphertext),header.length+28);
    return output;
  }
  async function unseal(bytes,password) {
    const start=header.length;
    if(bytes.length>limit) throw Error(tooLarge);
    if(bytes.length<=start+44 || !header.every((v,i)=>bytes[i]===v)) throw Error(invalid);
    const key=await derive(password,bytes.slice(start,start+16),'decrypt');
    try {
      const clear=await root.crypto.subtle.decrypt({
        name:'AES-GCM',iv:bytes.slice(start+16,start+28),additionalData:header
      },key,bytes.subarray(start+28));
      return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(clear));
    } catch {throw Error('口令不正确或备份已损坏，未导入。');}
  }

  const starKeys=book=>book.flatMap(g=>Array.from({length:g.special?8:7},(_,i)=>g.id+'/'+(i-1)));
  const validKeys=o=>o && typeof o==='object' && !Array.isArray(o);
  function create(storage,journal,book){
    const stars=new Set(starKeys(book));
    function get(key){
      try{return storage.getItem(key);}
      catch {throw Error('无法读取本机数据，请检查浏览器的存储权限。');}
    }
    function collect() {
      const records=journal.list().map(({id,date,code})=>{
        const note=notes.decode(get(notes.notePrefix+id));
        return notes.hasContent(note)?{date,code,note}:{date,code};
      });
      const favorites=[...stars].filter(k=>get(notes.starPrefix+k)==='1');
      return {version:1,records,favorites};
    }
    function prepare(data) {
      if(!validKeys(data)||data.version!==1||!Array.isArray(data.records)||data.records.length>20000||
        !Array.isArray(data.favorites)||data.favorites.length>stars.size) throw Error(invalid);
      const rows=[],extra=new Map(),seen=new Set();
      const existing=new Set(journal.list().map(item=>item.id));
      let added=0,notesAdded=0,conflicts=0,starsAdded=0;
      for (const item of data.records) {
        if(!validKeys(item)||!Number.isSafeInteger(item.date)||item.date<=0||item.date>=8640000000000000||
          typeof item.code!=='string'||!/^[6-9]{6}$/.test(item.code)) throw Error(invalid);
        const {date,code}=item, id=date+'-'+code;
        if(seen.has(id)) throw Error(invalid);
        seen.add(id);
        rows.push({date,code});
        if(!existing.has(id)) added++;
        if(!Object.hasOwn(item,'note')) continue;
        const note=notes.validate(item.note);
        if(!notes.hasContent(note)) continue;
        const key=notes.notePrefix+id, current=notes.decode(get(key));
        if(notes.hasContent(current)){
          if(JSON.stringify(note)!==JSON.stringify(current)) conflicts++;
        } else if(get(key)===null) {
          extra.set(key,JSON.stringify(note));notesAdded++;
        }
      }
      if(existing.size+added>20000) throw Error('合并后超过 20000 条卦记，未导入。');
      for(const k of new Set(data.favorites)){
        if(!stars.has(k)) throw Error(invalid);
        const key=notes.starPrefix+k;
        if(get(key)===null){extra.set(key,'1');starsAdded++;}
      }
      return {rows,extra,counts:{added,notesAdded,conflicts,starsAdded}};
    }
    function restore(data,preview) {
      const {rows,extra,counts}=prepare(data);
      if(JSON.stringify(counts)!==JSON.stringify(preview)) throw Error('本机数据已改变，请重新预览。');
      const written=[];
      // Only create missing keys. Roll these back if the original journal import fails.
      try {
        for(const [k,v] of extra){
          if(get(k)!==null) throw Error('本机数据已改变，请重新预览。');
          storage.setItem(k,v);
          written.push(k);
        }
        journal.importText(JSON.stringify(rows));
      } catch(error) {
        for(const k of written.reverse()){
          if(get(k)===extra.get(k)) storage.removeItem(k);
        }
        if(error.name==='QuotaExceededError') throw Error('空间不足，未能恢复备份。');
        throw error;
      }
      return counts;
    }
    return {collect,preview:data=>prepare(data).counts,restore};
  }
  const api={create,seal,unseal,limit,available,unsupported};
  if(typeof module==='object' && module.exports) module.exports=api;
  else root.YiArchive=api;
})(globalThis);
