# 安全说明

## 威胁模型

插件处理两类不可信输入：

1. **设计 JSON**：来自用户导入、模型传入的 `design_json`，或未来从别处复制来的稿子；
2. **指令文本**：来自用户/模型，长度 ≤200 字符。

威胁目标：在浏览器或 DSH host 进程中执行任意代码、读取工作区外文件、发起网络请求、覆盖非预期路径，或通过超大输入拖垮进程。

## 控制措施

### 1. 输入白名单（`src/sanitize.js`）

- 图层类型、id 字符集、页面数/图层数、坐标/尺寸范围全部受限；
- `style` 仅 16 个属性，每个属性独立校验；`url()`、`@import`、`expression()`、`javascript:`、`data:`、`behavior:`、`var()`、`;`、`{}`、`<>`、`\` 一律拒绝；
- 颜色/渐变必须是纯色或颜色渐变，杜绝 CSS 资源加载；
- `material` 仅 `material-[a-z]+`；`action` 必须指向已存在的页面，否则置 `null`；
- 文本截断到 2000 字符并剔除控制字符；名称截断到 80；
- 文档 ≤1MB（工具层先检查字节数，再 parse）。

### 2. 渲染层

- 图层文字用 `textContent`，不用字符串拼 HTML；
- 页面跳转下拉框用 `new Option(text, value)` 构造，不再用 `innerHTML` 拼接页面名；
- 画布背景经 `safeColor()`；
- 编辑器/原型都带 CSP：

```
default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline';
img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'
```

`connect-src 'none'` 阻断外联，`img-src data:` 阻断图片外链，`base-uri/form-action` 阻断 base 劫持与表单外发。

### 3. 生成 HTML 时

- `inlineJson()` 把 `<` 转成 `\u003c`，并转义 U+2028/U+2029；设计文本含 `</script><script>…` 时仍留在字符串内；
- 模板占位符只由 `src/build.js` 消费，导出后不留 `__MODEL__`/`__SANITIZE__` 等标记；
- 导出文件全部内联，无外部脚本/样式/字体。

### 4. 文件写入

- `src/paths.js` 只接受工作区内相对路径；绝对路径、盘符、UNC、`..` 段、长度 >240 一律拒绝；
- 解析后再次校验 `resolved === root || resolved.startsWith(root + sep)`；
- 仅 `refract_studio_export` 与显式 `output_path` 写文件；写前 `mkdir -p`，文件固定为 `editor.html`/`prototype.html`/`design.json` 或调用方指定 JSON。

### 5. 运行面

- 无 `eval`、`new Function`、`child_process`、动态 `import()`、`fetch`/`XMLHttpRequest`/`WebSocket`/`sendBeacon`；
- 无 `process.env` 读取、无遥测、无出站网络；
- host 插件注册 3 个工具与 2 个本地只读页面路由；Client 插件只注册顶栏按钮与右栏标签，编辑器页以 srcDoc 内嵌，不发起请求，也不改 DSH 主题。

## 验证证据

| 测试 | 结果 | 证据 |
| --- | --- | --- |
| 恶意设计的 XSS | 通过 | `window.__pwned` 为 null；`#frame` 内 0 个 `img/svg`；无 pageerror |
| CSS 资源注入 | 通过 | `url(...)` 背景/边框/透明度均被丢弃；无 `127.0.0.1:9` 请求 |
| `</script>` 逃逸 | 通过 | 导出 editor 仅 1 个 script；文本保留为字符串 |
| 页面名注入下拉框 | 通过 | `pact` 0 个 `img/svg`，选项为纯文本 |
| 路径穿越 | 通过 | `output_dir: ../escape` 抛「不能包含 ..」 |
| 静态扫描 | 通过 | 0 个动态执行/网络/环境读取；模板无非空 `innerHTML` |
| 250 条指令回归 | 250/250 | `scripts/verify-cases.mjs` |

复跑：

```sh
node scripts/security-scan.mjs
node scripts/verify-tools.mjs
node scripts/verify-cases.mjs
```

## 残余风险

- **插件代码本身以用户权限运行**。DSH 不沙箱化插件；安装前应阅读源码。本插件运行时文件很小（`src/` + `assets/`），无第三方依赖。
- **sanitizer 不是形式化验证**。白名单覆盖当前渲染器使用的属性；未来新增 CSS 属性必须同步加入 `SAFE_STYLE_KEYS` 与校验分支，否则会被丢弃（不会放行）。
- **CSP 使用 `'unsafe-inline'`**，因为编辑器是单文件内联脚本；这不能防 sanitizer  bypass 后的同页脚本，但 `connect-src 'none'` 仍阻断外联。若改为外置脚本，可进一步去掉 `'unsafe-inline'`。
- **localStorage 自动保存**：设计稿可能包含用户内容并留在本机浏览器配置目录；清理站点数据可删除。写入失败（配额满）会提示，不丢内存中的稿子。
- **拒绝服务**：1MB/页面/图层上限降低但不能完全消除大 JSON 解析成本；工具层在 parse 前检查字节数。
- **原型热区**：`action` 只允许页面 id，不会执行 URL 或 JS；但原型本身是本地 HTML，可被用户手动改坏，不在插件控制范围内。

## 报告问题

请在本仓库开 issue，附最小复现 JSON 与浏览器/DSH 版本；不要在公开 issue 中贴真实密钥或私人设计稿。
