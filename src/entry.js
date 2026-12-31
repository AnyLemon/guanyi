'use strict';
// The two entry methods share one submit button but never mix partial values.
function createEntry({$,showDialog,editValues,fromPair,pair,read,keepControl,keepDraft,afterDraft}){
  const modal=$('#modal');
  const change=n=>n===6||n===9;
  const options=Book.map(g=>`<option value="${g.id}">${String(g.id).padStart(2,'0')}　${g.fullName}</option>`).join('');
  return function manual(code='',editing=false) {
    showDialog('手动录入', `<form id="manual-form" autocomplete="off">
      <div class="entry-tabs" role="group" aria-label="选择录入方式">
        <button type="button" aria-pressed="true" aria-controls="entry-digits">按爻值</button>
        <button type="button" aria-pressed="false" aria-controls="entry-names">按卦名</button>
      </div>
      <div id="entry-digits">
        <p>从初爻起，输入数字或点选钱面。</p>
        <div class="manual-label"><label for="digits">初爻至上爻</label><button type="button" data-action="undo">撤销一次</button></div>
        <input id="digits" type="text" inputmode="numeric" autocomplete="off" maxlength="24" placeholder="如 977777" value="${code}" aria-describedby="entry-hint error">
        <div class="slots" role="group" aria-label="点已录的爻位可单独修改">
          ${Yi.positions.map((pos,i)=>`<button type="button" data-action="slot" data-value="${i}"><span>${pos}</span><b></b></button>`).join('')}
        </div>
        <div class="manual-keys">${[6,7,8,9].map(v=>`<button type="button" data-action="digit" data-value="${v}"><b>${v}</b><span>${'字'.repeat(9-v)+'背'.repeat(v-6)}</span><span>${Yi.names[v-6]}${change(v)?'动':''}</span></button>`).join('')}</div>
        <div id="entry-hint" aria-live="polite"></div>
        ${editing?'':keepControl()}
      </div>
      <div id="entry-names" hidden>
        <p>输入卦名组合，或从列表选择。没有动爻时选“静卦”。</p>
        <label for="pair-text">卦名或卦序</label>
        <input id="pair-text" type="text" placeholder="如 乾之姤 或 1 → 44" maxlength="80" aria-describedby="pair-preview error">
        <div class="pair-fields">
          <label>本卦<select id="pair-base"><option value="">请选择本卦</option>${options}</select></label>
          <label>之卦<select id="pair-next"><option value="">请选择之卦</option><option value="same">静卦 · 无变化</option>${options}</select></label>
        </div>
        <div id="pair-preview" role="status"></div>
      </div>
      <div id="error" role="alert"></div>
      <div class="dialog-actions"><button data-action="sample" type="button">填入示例</button><button class="primary" type="submit">查看解读</button></div>
    </form>`);
    const form=$('#manual-form'), digits=$('#digits'), error=$('#error');
    const text=$('#pair-text'), base=$('#pair-base'), next=$('#pair-next'), preview=$('#pair-preview');
    const tabs=[...form.querySelectorAll('.entry-tabs button')];
    const slots=[...form.querySelectorAll('[data-action=slot]')];
    const clean=()=>digits.value.normalize('NFKC').replace(/[\s,，、]/g,'');
    const edits=[];
    let selected=-1, names=false, confirmed=false;
    if(editing){
      const r=read(Yi.parse(code));
      base.value=r.base.id;
      next.value=r.next?r.next.id:'same';
    }
    function pairValue(){
      if(!base.value || !next.value)return null;
      return fromPair(+base.value,next.value==='same'?+base.value:+next.value);
    }
    function previewPair(){
      const values=pairValue();
      error.textContent='';
      text.setAttribute('aria-invalid',String(!!text.value.trim() && !values));
      if(!values){
        preview.textContent=text.value.trim()?'未识别这组卦名。可用“乾之姤”这样的格式，或直接选择。':'选好后可核对六爻。';
        return;
      }
      const {base:g,next:h,moving}=read(values);
      preview.innerHTML=`<b>${g.fullName}${h?' 之 '+h.fullName:' · 静卦'}</b>
        <div class="slots">${values.map((v,i)=>`<div class="${change(v)?'is-moving':''}">${Yi.positions[i]}<b>${v}</b></div>`).join('')}</div>
        ${moving.length?'动爻　'+moving.map(i=>g.lines[i].label).join('、'):'六爻都不变'}`;
    }
    function useNames(on){
      names=on;
      $('#entry-names').hidden=!names;
      $('#entry-digits').hidden=names;
      tabs.forEach((btn,i)=>btn.setAttribute('aria-pressed',String(names===(i===1))));
      if(names)previewPair();else sync();
      if(!matchMedia('(pointer:coarse)').matches)(names?text:digits).focus();
    }
    tabs.forEach((btn,i)=>btn.onclick=()=>useNames(i===1));
    text.oninput=()=>{
      const ids=pair(text.value);
      base.value=ids?.[0]||'';
      next.value=ids?.[1]||'';
      previewPair();
    };
    base.onchange=next.onchange=()=>{text.value='';previewPair();};
    function sync(){
      const str=clean();
      const valid=/^[6789]{0,6}$/.test(str);
      error.textContent=valid?'':'请只输入六个数字，每个数字为 6、7、8 或 9。';
      digits.setAttribute('aria-invalid',String(!valid));
      if(!valid||selected>=str.length)selected=-1;
      slots.forEach((btn,i)=>{
        const filled=valid && i<str.length;
        btn.disabled=!filled;
        btn.querySelector('b').textContent=filled?str[i]:'—';
        btn.classList.toggle('is-moving',filled && change(+str[i]));
        btn.setAttribute('aria-pressed',String(selected===i));
        btn.setAttribute('aria-label',Yi.positions[i]+(filled?'，'+str[i]+'，点选修改':'，未录入'));
      });
      $('#entry-hint').textContent=!valid?'':selected>=0?'正在修改'+Yi.positions[selected]+'，请点选新数字。':
        str.length===6?'已录满六爻。点上方爻位可单独修改。':'字计 2，背计 3。下一次为'+Yi.positions[str.length]+'。';
      form.querySelectorAll('[data-action=digit]').forEach(btn=>btn.disabled=!valid || (str.length===6 && selected<0));
      form.querySelector('[data-action=undo]').disabled=!str;
      if(!editing)keepDraft(valid?str:'');
    }
    digits.oninput=()=>{selected=-1;edits.length=0;sync();};
    useNames(false);
    form.onclick=e=>{
      const btn=e.target.closest('button[data-action]');
      if(!btn)return;
      const {action,value}=btn.dataset;
      if(names){
        if(action==='sample'){text.value='乾之姤';text.oninput();}
        return;
      }
      const str=clean();
      if(action==='slot')selected=selected===+value?-1:+value;
      else{
        if(action==='undo')digits.value=edits.pop()??str.slice(0,-1);
        else {
          const replacement=action==='sample'?'977777':
            selected<0?str+value:str.slice(0,selected)+value+str.slice(selected+1);
          if(replacement!==str)edits.push(str);
          digits.value=replacement;
        }
        selected=-1;
      }
      sync();
      if(action==='digit' && btn.disabled && e.detail===0)form.querySelector('[type=submit]').focus();
    };
    form.onsubmit=e=>{
      e.preventDefault();
      let updated;
      if(names){
        updated=pairValue();
        if(!updated){
          error.textContent='请确认本卦和之卦，没有动爻时请选择静卦。';
          (text.value.trim()?text:!base.value?base:next).focus();
          return;
        }
      }else{
        try{updated=Yi.parse(clean());}
        catch(err){error.textContent=err.message;digits.focus();return;}
      }
      confirmed=true;
      modal.close();
      editValues(updated,names?'卦名':'手录');
    };
    modal.addEventListener('close',()=>{
      if(!confirmed && !editing)afterDraft();
      form.remove();
    },{once:true});
  };
}
