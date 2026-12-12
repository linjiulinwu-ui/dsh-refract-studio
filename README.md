# Refract Studio

把「一句话改界面」做成确定性的 DSH 插件：5 套基线手机屏模板 + 12 张猫猫 UI 屏、3 个模型工具、一个离线编辑器；编辑器可在 DSH 右栏直接打开。没有模型调用，页面自身没有网络请求，不改变 DSH 主题。

## 它做什么

- **模板**：5 页 390×760 基线界面（档案流、检索、详情、采集抽屉、设置）共 107 个图层；另导入猫猫 12 屏（P01–P04、L01–L08）为 390×872 图片页，带透明热区与跳转，共 154 个图层。
- **自然语言改稿**：`标题再大一点`、`底栏高一些`、`搜索框往左挪一丢丢`、`主打卡圆角明显加大`。目标层、属性、方向、幅度都由固定别名表和四档幅度表解析，同一句输入永远得到同一结果。
- **导出编辑器**：生成单文件 `editor.html`（可见即可得、拖拽、属性面板、撤销、命令栏、导入导出、`+ 图片`）和 `prototype.html`（可点击转场原型），离线打开即用；也可以从 DSH 顶栏「折光」按钮开在右栏。

## 安装

在 DSH 插件页或终端把本仓库加入当前 profile：

```sh
dsh plugin add github:linjiulinwu-ui/dsh-refract-studio
```

也可以直接用本地源码或 Release 里的 tarball：

```sh
dsh plugin add file:/path/to/dsh-refract-studio
dsh plugin add https://github.com/linjiulinwu-ui/dsh-refract-studio/releases/download/v1.7.1/dsh-refract-studio-1.7.1.tgz
```

安装后刷新页面或重开 DSH，让 Client 包重新载入；新开一个会话，模型会多出三个工具：

| 工具 | 用途 |
| --- | --- |
| `refract_studio_templates` | 列出 17 页模板（5 基线 + 12 猫猫）、尺寸、图层数、可编辑词表 |
| `refract_studio_apply` | 解析并应用一句指令，返回目标层与旧/新值；不执行、不猜 |
| `refract_studio_export` | 把编辑器、原型、design.json 写进当前工作区 |

## 快速上手

对模型说：

> 用 Refract 的 01 模板，把主标题再大一点，然后导出编辑器。

模型会先 `refract_studio_templates` 确认模板，再 `refract_studio_apply`（`title` 44px → 46px），最后 `refract_studio_export`，得到：

```
refract-studio/editor.html
refract-studio/prototype.html
refract-studio/design.json
```

浏览器打开 `editor.html`，选中档案库页面即可查看主标题。

## 模板

| id | 名称 | 图层 | 说明 |
| --- | --- | ---: | --- |
| `01-archive` | 档案库 | 24 | 主打卡 + 三行档案 + 筛选胶囊 + 56px 计数 + 底栏 |
| `02-browse` | 检索 | 27 | 搜索框、时间/天气胶囊组、色卡、80px 计数 |
| `03-detail` | 档案详情 | 18 | 光谱玻璃铭牌、三行参数、笔记、收藏/导出/下一份 |
| `04-capture` | 采集 | 19 | 遮罩 + 底部抽屉、曝光/色温滑条、材质片、开始采集 |
| `05-settings` | 设置 | 19 | 设置行、主题卡、重置、版本脚注 |

猫猫 UI 屏（390×872，整屏图片 + 透明热区；页面 id 前缀 `mao-`）：

| id | 名称 | 图层 | 说明 |
| --- | --- | ---: | --- |
| `mao-P01`–`mao-P04` | 猫窝 / 猫相册 / 猫档案 / AI | 6–10 | 一级页，底栏热区互通 |
| `mao-L01`–`mao-L08` | 互动 / 选素材 / 原件 / 采集 / 编辑 / 历史 / 应用设置 / AI 设置 | 1–3 | 二级页，保留原路由跳转 |

图片以 `data:image/jpeg` 内嵌，离线编辑器、右栏和导出文件都不依赖外部图片路由。

每套模板的图层 id、别名和示例句见 [docs/TEMPLATES.md](docs/TEMPLATES.md)；完整用法、验证证据与限制见 [docs/GUIDE.md](docs/GUIDE.md)。

## 工作区 · 1.7.1

桌面左栏分别滚动页面和图层，中间画板随窗口居中。右栏显示当前页面的尺寸、底色与图层统计。选中图层后可编辑可用属性。按住空格拖动画布，滚轮以指针为中心缩放，点底栏「适应」恢复全图。

![折光桌面工作区](screenshots/editor.png)

窗口宽度不超过 1080 像素时，页面切换移到顶部。图层和属性改为抽屉，新增、复制、删除与导入导出收进「更多」。620 像素及以下时，撤销和重做也在该菜单里。

![折光窄栏](screenshots/rightbar.png)

在图层列表按 Shift 多选同级元素，可以组合为横排或竖排容器。修改间距、内边距、对齐和尺寸后，编辑器和原型共用一套排版逻辑。详见[自动布局](docs/STACK-LAYOUT.md)和[设计规则](docs/DESIGN-RULES.md)。

项目保存在当前浏览器。导入 JSON 会创建新项目，文件上限 10 MB。原型通过同源存储读取已保存的项目，浏览器隔离本地文件时会显示导出时的版本。出现「未保存」时请导出 JSON 备份。

## 边界与已知限制

- 这是**受控词表**，不是通用 NLU：目标必须在模板图层/别名表里，属性只支持字号、宽高、x/y、圆角；幅度只有四档。超出词表会返回 `{ok:false, reason}`，不会瞎改。
- 验收集由本仓库作者编写（50 条 + 200 条，覆盖 5 套基线模板共 250 条），100% 通过只证明这套词表在这些句式上稳定，**不证明**能理解任意自然语言。猫猫 12 屏为图片页，支持移动/缩放/热区与 `+ 图片`，文字不可直接改。首轮失败记录在 `docs/GUIDE.md`。
- 导出的是设计稿/原型，不是生产前端代码；不生成 React/Vue，也不接入真实数据。
- 不改 DSH 主题、布局或主面板；只增加一个顶栏「折光」按钮和一个右栏标签。右栏窄于 1080px 时编辑器自动切紧凑布局，图层/属性收进抽屉。

## 安全

- 导入/工具输入统一过 `sanitizeDesign`：白名单属性、颜色/渐变校验、拒绝 `url()`/`@import`/`expression()`/`var()`/`;{}` 等注入向量；`action` 只能指向存在的页面；图片只接受 `data:image/(png|jpeg|webp)` 或插件内 `maomao/` 路径，不接受 SVG/远程 URL；文本按 `textContent` 渲染，选项用 DOM 构造。
- 导出时内联 JSON 转义 `<`、U+2028/U+2029，`</script>` 无法逃出脚本块。
- 工具只在工作区内写文件；绝对路径、盘符、UNC、`..` 一律拒绝；JSON ≤1MB、图层/页面数量有上限。
- 页面自身无出站请求、无 `eval`、无 `child_process`、无动态 `import`；Host 只增加两个本地只读页面路由，Client 只注册顶栏按钮和右栏标签。

威胁模型与测试证据见 [docs/SECURITY.md](docs/SECURITY.md)。

## 开发与验证

```sh
npm install
npx playwright install chromium
npm test          # 250 条指令 + 静态安全扫描
node scripts/build-client.mjs
npm run test:e2e  # 工具导出、输入校验、8 种视口、编辑与保存回归
```

`scripts/`、`test/` 与 `screenshots/` 只用于仓库内验证，不在 npm 发布文件里。

## License

MIT
