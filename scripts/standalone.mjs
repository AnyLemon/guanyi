import { readFileSync, writeFileSync } from 'node:fs';
import './build.mjs';
const root = new URL('../', import.meta.url);
const get = name => readFileSync(new URL('dist/' + name, root));
const string = name => get(name).toString('utf8');
const source = name => get(name).toString('base64');
const style = name => string(name).replace(/url\((landscape.webp|cash.webp)\)/g,
  (_,name) => 'url(data:image/webp;base64,' + source(name) + ')');
const scripts = [...string('index.html').matchAll(/<script defer src="([\w.-]+\.js)"><\/script>/g)];
const js = scripts.filter(([,name])=>name!=='install.js').map(([,name]) => string(name)).join('\n')
  .replace(/href="(LICENSE(?:-yijing-data)?\.txt)" target="_blank" rel="noreferrer"/g,
    (_,name) => 'href="data:text/plain;base64,' + source(name) + '" download="' + name + '"');
const notices = [string('LICENSE.txt'),string('LICENSE-yijing-data.txt')].join('\n\n');
const page = string('index.html').replace('</head>', () => '<!--\n' + notices + '\n-->\n</head>')
  .replace(/\s*<link rel="(?:manifest|apple-touch-icon)"[^>]*>/g,'')
  .replace(/<link rel="stylesheet" href="([\w.-]+\.css)">/g, (_,name) => '<style>\n' + style(name) + '\n</style>')
  .replace('href="seal.svg"', 'href="data:image/svg+xml;base64,'+source('seal.svg')+'"')
  .replace(/\s*<script defer src="[^"]+"><\/script>/g,'')
  .replace('</body>', () => '<script>\n' + js.replace(/<\/script/gi, '<\\/script') + '\n</script>\n</body>');
writeFileSync(new URL('观易-离线体验.html', root),page);
console.log('单文件已生成。');
