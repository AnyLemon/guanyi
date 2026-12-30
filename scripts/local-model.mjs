// Optional loopback adapter for an explicitly selected, already installed local model.
// The website and standalone edition never import this module.
import Yi from '../src/engine.js';
import reading from '../src/reading.js';
import '../dist/book.js';
const {read}=Yi.create(globalThis.Book);
const instruction='你是《周易》读书会的助教。只依据给出的经传原文和导读写 200 至 350 字的中文研读笔记。用“读原句”“看变化”“想一想”三个小标题，依次解释一个具体意象、对照本卦与之卦（静卦只谈本卦）、给出两个可从现实核实的问题。区分原文和个人联想，不杜撰出处，不断言吉凶或预测结果，不提供医疗、法律和投资建议。只输出纯文本。';
const localOnly='请选择已经安装的本地模型，观易不使用云端模型。';
export function validModel(name){
  return typeof name==='string' && name.length<=120 &&
    /^[\w-][.\w-]*(?::[\w.-]+)?$/.test(name) && !/cloud/i.test(name);
}
export function lesson(code) {
  if (typeof code!=='string'||!/^[6-9]{6}$/.test(code)) throw Error('需要六位有效爻值。');
  const cast=read(Yi.parse(code));
  const {base,next,moving,special}=cast;
  return [
    '本卦 '+base.fullName+'　'+base.judgment,
    '彖传 '+base.tuan,'大象 '+base.image,
    ...(special?[special.label+' '+special.text+'　'+special.image]:[]),
    ...moving.map(i=>base.lines[i].label+' '+base.lines[i].text+'　小象 '+base.lines[i].image),
    ...(next?['之卦 '+next.fullName+'　'+next.judgment,'大象 '+next.image]:[]),
    '取辞参考 '+reading.selection(cast).join('　')
  ].join('\n');
}
export function createTutor(model,request=fetch) {
  if(!validModel(model)) throw Error('请用 npm run start:ai -- 模型名 指定本地模型，如本机已有的名称和标签。');
  let busy=false;
  async function call(path,payload,signal){
    const response=await request('http://127.0.0.1:11434/api/'+path,{
      method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),
      signal,redirect:'error'
    });
    if(!response.ok) throw Error('模型服务未就绪。');
    return response.json();
  }
  return async function handle(req,res){
    const send=(status,message)=>{
      if(res.destroyed)return;
      res.writeHead(status,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'});
      res.end(message);
    };
    const host='127.0.0.1:'+req.socket.localPort;
    if(req.method!=='POST'||req.headers.host!==host || req.headers.origin!=='http://'+host ||
       req.headers['content-type']!=='text/plain') return send(403,'仅限本机研读页面使用。');
    if(busy)return send(429,'另一次研读尚未结束，请稍后重试。');
    const abort=new AbortController();
    res.once('close',()=>abort.abort());
    const timer=setTimeout(()=>abort.abort(),120000);
    busy=true;
    try {
      let code='';
      for await(const chunk of req){
        if(chunk.length+code.length>6) return send(400,'仅接受六位爻值。');
        code+=chunk.toString('utf8');
      }
      if(!/^[6-9]{6}$/.test(code)) return send(400,'仅接受六位爻值。');
      const info=await call('show',{model},abort.signal);
      if(info.remote_host || info.remote_model || !info.model_info?.['general.architecture']) return send(422,localOnly);
      const result=await call('chat',{model,stream:false,options:{temperature:0.25,num_predict:1024},
        messages:[{role:'system',content:instruction},{role:'user',content:lesson(code)}]},abort.signal);
      const answer=result.message?.content;
      if(typeof answer!=='string'||!answer.trim()||result.remote_model||result.remote_host) return send(502,'没有收到可用的本机解读，请检查模型。');
      send(200,answer.trim().slice(0,6000));
    }catch {
      send(503,abort.signal.aborted?'本次研读超时，请稍后重试。':'请检查本机 Ollama 是否运行，以及指定模型是否已经安装。');
    }finally{clearTimeout(timer);busy=false;}
  };
}
