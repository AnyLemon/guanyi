# 观易 · Guanyi

用三枚铜钱认识《周易》。在浏览器里起卦，点开一条动爻，读它的原文、词义和白话。也可以直接查阅六十四卦。

**[下载离线版和静态网站包](https://github.com/AnyLemon/guanyi/releases/latest)**　·　[起卦规则与示例](docs/起卦规则与校验.md)　·　[经文来源与校订](docs/数据与校订说明.md)

![观易首页，三枚铜钱置于山水画中](docs/images/laptop.png)

## 第一次使用

1. 从发行页下载 `guanyi-offline.html`，用浏览器打开。无需账号、网络或模型密钥。手机浏览器需要支持在本地 HTML 中运行 JavaScript。
2. 点“手动录入”，从初爻到上爻输入 `977777`。会看到乾卦最下方一爻变动，得天风姤。
3. 点红色的初爻，读“潜龙勿用”。点原文中带虚线的字词，查看释义。把第一位改成 7，再看同一卦没有动爻时的区别。

平时可以逐次掷币或一键成卦。若想直接读原文，在“六十四卦”搜“乾卦初九”“潜龙勿用”或“上坎下离”。支持拼音、简繁卦名、卦序与上下卦组合。

<p>
  <img src="docs/images/mobile-reading.png" width="31%" alt="对照本卦和之卦">
  <img src="docs/images/mobile-search.png" width="31%" alt="按爻名查经文">
  <img src="docs/images/mobile-meaning.png" width="31%" alt="晋卦原文、大意与生活提示">
</p>

## 内容与隐私

- 收录 64 条卦辞、384 条爻辞与乾坤的用九、用六。120 个字词解释配合原文阅读。可切换大字，按段落跳转，摘录或打印。
- 白话、插图和 192 条生活情境提示由 AI 辅助制作，尚未经过逐条专家审校。提示根据本卦和所选情境显示，供文化阅读和自省。
- 网站在浏览器内完成计算。问题只在当前页面显示，不参与起卦，不上传，也不写入卦记、摘录或打印稿。资料中的外部链接仅在点击后访问。
- 主动保存的卦记仅含时间与六位数字，保存在当前浏览器。更换设备、浏览器或本地文件位置前，请在“我的卦记”中导出 JSON 备份。备份没有加密，请妥善保管。

## 从源码运行

使用 Node.js 22 或以上版本，推荐 Node.js 24。构建与单元测试只依赖 Node.js 内置模块。

```sh
git clone https://github.com/AnyLemon/guanyi.git
cd guanyi
npm test
npm start
```

打开 [本地预览](http://127.0.0.1:5188/) 查看单文件版，或打开 [静态站点](http://127.0.0.1:5188/dist/)。按 Ctrl+C 停止服务。设置环境变量 `PORT` 可以修改端口。

| 命令 | 用途 |
| --- | --- |
| `npm run build` | 生成静态目录 `dist/` 和单文件 `观易-离线体验.html` |
| `npm test` | 构建并测试 4096 种六爻组合、数据校验、查卦、摘录、卦记与许可 |
| `npm run review` | 生成独立的 `经文校对.html`，对照底本、查看差异、记录批注 |
| `npm run test:browser` | 使用 Playwright 检查离线阅读、窄屏交互、网站子目录、存储与校对流程 |
| `pwsh -File scripts/package.ps1` | 使用 PowerShell 7 构建、测试，将单文件、网站和源码包写入 `release/` |

浏览器回归测试是可选的。首次运行前执行 `npm install --no-save --package-lock=false playwright` 和 `npx playwright install chromium`。需要截图时设置 `GUANYI_SCREENSHOTS=1`，结果保存在 `test-results/`。

## 部署与维护

把发行页的 `guanyi-web.zip` 解压到静态网站目录，或直接复制 `dist/` 下的全部文件。入口是 `index.html`，支持部署在子目录。保留相对路径和两份许可文件，无需数据库或后端服务。

| 目录 | 内容 |
| --- | --- |
| [src](src/) | 界面、三钱算法、查卦、阅读、卦记与运行图片 |
| [data](data/) | 经文快照、上游许可、订正表、词义、白话与情境提示 |
| [scripts](scripts/) | 构建、预览、校对与打包，站点文件清单在 `site.json` |
| [tests](tests/) | 算法、内容、发布文件及浏览器回归测试 |
| [docs](docs/) | 规则、参考资料、校订说明与界面截图 |

欢迎提交 Issue 或 Pull Request。反馈经文时请附卦名、爻位、建议改法与所据版本。反馈程序问题时请提供浏览器版本、复现步骤和示例数字，请勿附带个人问题或卦记备份。

## 许可

项目采用 [MIT 许可证](LICENSE)。经文数据取自 [qingshano/yijing-data](https://github.com/qingshano/yijing-data/tree/85479622197efde01d98199ded59a91871e12660)，保留 [上游 MIT 许可](data/LICENSE-yijing-data.txt) 和 `Copyright (c) 2026 guan`。再分发时请一并保留两份许可声明。

参考网站、古籍整理本、辞典和现代注译各依原有权利与使用条款。详见[数据来源与许可范围](docs/数据与校订说明.md)。
