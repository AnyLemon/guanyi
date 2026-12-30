// 本机预览。只允许读取列出的页面及 dist/ 中的站点文件。
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import {pathToFileURL} from 'node:url';
const home = '观易-离线体验.html';
const pages = [home,'经文校对.html'];
const site = JSON.parse(await readFile(new URL('./site.json', import.meta.url),'utf8'));
const files = [...site.static,...site.generated];
const mime = { '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webmanifest':'application/manifest+json','.webp':'image/webp','.svg':'image/svg+xml','.txt':'text/plain; charset=utf-8' };
export function createPreview(tutor=null,model=''){
  return createServer(async (req, res) => {
    try {
      if (tutor && req.url==='/study/read') return await tutor(req,res);
      if (!['GET','HEAD'].includes(req.method)) return res.writeHead(405).end();
      const raw = decodeURIComponent(req.url.split('?')[0].slice(1));
      const study=tutor && raw.startsWith('study/');
      const mapped=study?'dist/'+raw.slice(6):raw;
      const file=mapped === '' ? home : mapped === 'dist/' ? 'dist/index.html' : mapped;
      const script=study && file==='dist/local-reader.js';
      if (!script && !pages.includes(file) && !files.some(name => file === 'dist/'+name)) return res.writeHead(404).end();
      let body = await readFile(new URL(script?'./local-reader.js':'../'+file,import.meta.url));
      if (study && file==='dist/index.html') {
        body=Buffer.from(body.toString().replace(/<link rel="manifest"[^>]*>/,'')
          .replace('src="install.js"', 'src="local-reader.js" data-model="'+model+'"'));
      }
      res.setHeader('X-Frame-Options','DENY');
      res.writeHead(200,{'Content-Type':mime[extname(file)],'Content-Length':body.length,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'});
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch {res.writeHead(400).end();}
  });
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const ai=process.argv[2]==='--model', model=process.argv[3];
  const tutor=ai?(await import('./local-model.mjs')).createTutor(model):null;
  const server=createPreview(tutor,model);
  const port = Number(process.env.PORT || '5188');
  server.on('error',e=>{
    console.error(e.code==='EADDRINUSE' ? '端口已被占用，请设置环境变量 PORT 后重试。' : e.message);
    process.exitCode=1;
  });
  server.listen(port,'127.0.0.1',()=>console.log('Local: http://127.0.0.1:'+server.address().port+(tutor?'/study/':'/')));
}
