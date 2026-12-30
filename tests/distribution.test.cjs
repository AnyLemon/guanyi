'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {resolve} = require('node:path');
const {createHash} = require('node:crypto');
const read = name => readFileSync(resolve(__dirname, '..', name));
const entry = read('观易-离线体验.html').toString('utf8');
const site = require('../scripts/site.json');

test('数据底本与 MIT 许可对应同一上游快照，逐字节保留原始署名', () => {
  const digest = name => createHash('sha256').update(read(name)).digest('hex');
  assert.equal(digest('data/source.json'), 'c35912ec113c35a79aa93f5912f2dd7421516869c6518f157f2e3a1e10e8397a');
  assert.equal(digest('data/LICENSE-yijing-data.txt'), '9d514911ad668a615331a00fcc1f1ebe0a040a0b01823953c8f0a08281e97dc2');
});

test('网站及离线版同时保留项目、经文数据的完整许可，离线下载不依赖外部文件', () => {
  for (const [file,origin] of [['LICENSE.txt','LICENSE'],['LICENSE-yijing-data.txt','data/LICENSE-yijing-data.txt']]) {
    const text = read(origin);
    assert.ok(site.generated.includes(file));
    assert.deepEqual(read('dist/'+file),text);
    assert.ok(entry.includes(text.toString('utf8')));
    assert.ok(entry.includes('data:text/plain;base64,'+text.toString('base64')+'" download="'+file+'"'));
    assert.ok(!entry.includes('href="'+file+'"'));
  }
});

test('静态站点清单与入口引用一致，单文件已内嵌脚本、图标和两张图', () => {
  const files = new Set([...site.static,...site.generated]);
  for (const name of files) assert.ok(read('dist/'+name).length>0);
  for (const [,url] of read('dist/index.html').toString().matchAll(/(?:src|href)="([^"#]+)"/g)) {
    assert.ok(files.has(url),url);
  }
  assert.doesNotMatch(entry, /<script[^>]*\bsrc=|<link[^>]+rel="stylesheet"/i);
  for (const name of ['cash.webp','landscape.webp','seal.svg']) {
    assert.ok(entry.includes(read('src/'+name).toString('base64')),name);
  }
});

test('只有网站注册离线服务，安装清单使用相对路径，缓存只收录发布资源',()=>{
  const html=read('dist/index.html').toString();
  assert.match(html,/rel="manifest" href="app.webmanifest"/);
  assert.doesNotMatch(entry,/serviceWorker\.register|rel="manifest"|apple-touch-icon|beforeinstallprompt/);
  const manifest=JSON.parse(read('dist/app.webmanifest'));
  assert.equal(manifest.start_url,'./');
  assert.equal(manifest.scope,'./');
  for(const size of [192,512]){
    const icon=manifest.icons.find(i=>i.sizes===size+'x'+size && i.purpose==='any');
    assert.ok(icon);
    const data=read('dist/'+icon.src);
    assert.equal(data.readUInt32BE(16),size);
    assert.equal(data.readUInt32BE(20),size);
  }
  const worker=read('dist/sw.js').toString();
  assert.doesNotMatch(worker,/__GUANYI_/);
  for(const name of [...site.static,...site.generated].filter(n=>n!=='sw.js')){
    const hash='sha256-'+createHash('sha256').update(read('dist/'+name)).digest('base64');
    assert.ok(worker.includes(JSON.stringify([name,hash])),name);
  }
});
