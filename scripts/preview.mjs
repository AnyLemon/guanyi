// 本机预览。只允许读取列出的页面及 dist/ 中的站点文件。
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
const home = '观易-离线体验.html';
const pages = [home,'经文校对.html'];
const site = JSON.parse(await readFile(new URL('./site.json', import.meta.url),'utf8'));
const files = [...site.static,...site.generated];
const mime = { '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.svg':'image/svg+xml','.txt':'text/plain; charset=utf-8' };
const server = createServer(async (req, res) => {
  try {
    if (!['GET','HEAD'].includes(req.method)) return res.writeHead(405).end();
    const raw = decodeURIComponent(req.url.split('?')[0].slice(1));
    const file = raw === '' ? home : raw === 'dist/' ? 'dist/index.html' : raw;
    if (!pages.includes(file) && !files.some(name => file === 'dist/'+name)) return res.writeHead(404).end();
    const body = await readFile(new URL('../'+file,import.meta.url));
    res.writeHead(200,{'Content-Type':mime[extname(file)],'Content-Length':body.length,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'});
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {res.writeHead(400).end();}
});
const port = Number(process.env.PORT || '5188');
server.on('error',e=>{
  console.error(e.code==='EADDRINUSE' ? '端口已被占用，请设置环境变量 PORT 后重试。' : e.message);
  process.exitCode=1;
});
server.listen(port,'127.0.0.1',()=>console.log('Local: http://127.0.0.1:'+server.address().port+'/'));
