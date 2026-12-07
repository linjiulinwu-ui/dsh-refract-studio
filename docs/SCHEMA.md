# 设计文件格式 `refract/design@1`

一份文档 = 多个手机屏页面。编辑器、模板、工具输入输出都用这个格式；导出时由 `sanitizeDesign` 归一化。

## 结构

```json
{
  "format": "refract/design@1",
  "pages": [
    {
      "id": "01-archive",
      "level": 1,
      "name": "档案库",
      "frame": { "w": 390, "h": 760, "bg": "#0B0D12" },
      "layers": [
        {
          "id": "title",
          "name": "主标题",
          "type": "text",
          "x": 24, "y": 62, "w": 300, "h": 44,
          "style": { "fontSize": "44px", "color": "#F4F0E6", "letterSpacing": "0.02em" },
          "material": [],
          "text": "最近的光",
          "action": null
        }
      ]
    }
  ]
}
```

## 字段与约束

| 字段 | 类型 | 约束 |
| --- | --- | --- |
| `format` | string | 固定 `refract/design@1` |
| `pages` | array | 1–20 页；id 唯一，`^[A-Za-z0-9_-]{1,40}$` |
| `pages[].level` | number | 1–3，取整 |
| `pages[].name` | string | ≤80 字符 |
| `frame.w/h` | number | 200–2000，取整 |
| `frame.bg` | string | 纯色或颜色渐变；拒绝 `url()` |
| `layers` | array | 单页 ≤800，总量 ≤4000 |
| `layers[].id` | string | 页内唯一，`^[A-Za-z0-9_-]{1,40}$` |
| `layers[].type` | string | `rect` / `text` / `chip` / `iconbutton` / `meter` / `row` / `button` |
| `x/y` | number | −400–2400，取整 |
| `w/h` | number | 1–2400，取整 |
| `style` | object | 仅白名单属性，见下 |
| `material` | string[] | 仅 `material-[a-z]+`，去重 |
| `text` | string\|null | ≤2000 字符，控制字符剔除 |
| `action` | string\|null | 必须等于某个页面 id，否则归一为 `null` |

## style 白名单

`background`、`border`、`borderTop`、`borderBottom`、`borderRadius`、`boxShadow`、`clipPath`、`color`、`fontFamily`、`fontSize`、`fontWeight`、`letterSpacing`、`lineHeight`、`opacity`、`textAlign`、`transform`。

校验规则：

- 所有值 ≤200 字符，含 `url(` / `@import` / `expression(` / `javascript:` / `data:` / `behavior:` / `var(` / `;` / `{}` / `<>` / `\` 一律丢弃；
- 颜色：`#hex`、`rgb()/rgba()/hsl()/hsla()`、CSS 颜色名；
- 渐变：`linear-/radial-/conic-gradient()`，仅允许颜色、数字、百分号、逗号、空格、括号；
- 尺寸：数字 + `px/em/rem/%/vw/vh`；
- 圆角：数字 + `px/%`，可多段；
- 透明度 0–1；字重 100–900；
- 字体：字母数字、空格、逗号、引号、连字符；
- 位移：`rotate/translate/translateX/translateY/scale/scaleX/scaleY` + 数字参数；
- 裁剪：`polygon()` + 数字/百分比。

未知属性直接丢弃，不报错，保证旧设计可继续打开。

## 归一化与失败

- 结构性错误抛错，由调用方显示「导入失败: <原因>」：非对象、缺 `pages`、页面/图层 id 非法或重复、页面/图层超限。
- 非关键字段缺失用默认：`frame` 390×760、`level` 1、`w/h` 10、`x/y` 0、`bg` `#0B0D12`。
- 未知图层类型跳过，不阻塞整页。
- `format` 不做版本升级；未来格式变更会使用新值。

## 兼容性

- 设计文件是纯 JSON，可进 Git、可 diff；
- 编辑器导出会补 `meta.app/version/exportedAt`，再次导入时忽略 `meta`；
- `refract_studio_apply` 的 `design_json` 与 `output_path` 使用同一格式；
- 单文件 ≤1MB，超过直接拒绝。
