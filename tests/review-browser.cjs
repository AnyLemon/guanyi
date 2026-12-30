// 先运行 npm run review，生成经文校对页。使用临时浏览器上下文验证批注和导出。
const {chromium} = require(process.env.PW_MODULE || 'playwright');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const assert=require('node:assert/strict');
const fs=require('node:fs');

(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined});
  try {
    const page=await browser.newPage({viewport:{width:1360,height:900},acceptDownloads:true});
    const url=pathToFileURL(resolve(__dirname,'..','经文校对.html')).href;
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(4000);
    const check=async label=>{
      const size=await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);
      assert.ok(size[0]<=size[1],label+' 横向溢出 '+size);
    };
    await page.goto(url);
    await page.waitForSelector('#chapter');
    await check('经文校对');
    const visible=()=>page.locator('article:visible').count();
    assert.equal(await visible(),964);
    await page.selectOption('#category','commentary');
    assert.equal(await visible(),514);
    await page.check('#only');
    assert.equal(await visible(),24);
    await page.fill('#keyword','初噬告');assert.equal(await visible(),1);
    await page.check('#show-hant');
    assert.match(await page.innerText('article:visible .hant'),/初筮告/);
    await page.click('#clear');
    await page.selectOption('#category','original');
    assert.equal(await visible(),450);
    await page.check('#only');
    assert.equal(await visible(),40);
    await page.selectOption('#chapter','1');assert.equal(await visible(),3);
    await page.fill('#keyword','见龙再田');assert.equal(await visible(),1);
    const row=page.locator('article[data-key="1.2"]');
    await row.locator('select').selectOption('flag');
    await row.locator('summary').click();await row.locator('textarea').fill('校对测试');
    await page.reload();await page.waitForSelector('#export');
    assert.equal(await row.locator('select').inputValue(),'flag');
    assert.equal(await row.locator('textarea').inputValue(),'校对测试');
    await page.selectOption('#status','flag');
    assert.equal(await visible(),1);
    const wait=page.waitForEvent('download');await page.click('#export');
    const exportPath=await (await wait).path();
    const data=JSON.parse(fs.readFileSync(exportPath,'utf8'));
    assert.equal(data.records.length,964);
    assert.equal(data.records.find(r=>r.key==='1.image').traditional,'天行健，君子以自強不息。');
    assert.equal(data.records.find(r=>r.key==='1.2').note,'校对测试');
    await page.setViewportSize({width:320,height:690});
    await page.click('#clear');await check('手机校对');
    assert.deepEqual(errors,[]);
    console.log('校对页通过 964 段经传、64 处差异与补录、筛选、批注、刷新读取与 JSON 导出检查。');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
