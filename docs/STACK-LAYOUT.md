# 折光的自动布局

## 拆解

Figma Auto Layout 由父容器、子层尺寸和嵌套组成。父层定义方向、内边距、间距与对齐，子层设为固定、填满或随内容。一个横排卡片内的文字可以是竖排容器，文字换行会增加卡片高度，并推动下方内容。 [Figma Auto Layout](https://help.figma.com/hc/en-us/articles/360040451373-Guide-to-auto-layout-in-Figma)

Yoga 是可嵌入其他平台的开源 Flexbox 引擎。折光的编辑器与 HTML 原型都在浏览器中运行，因此直接使用浏览器的 Flexbox 和字形测量。同一份 JSON 在两处走同一套 DOM 布局。 [Yoga 官方文档](https://www.yogalayout.dev/docs/about-yoga) · [CSS Flexible Box Layout](https://www.w3.org/TR/css-flexbox/)

## 操作

1. 在图层面板用 Shift 多选同一级图层，点击「横排容器」或「竖排容器」。也可先建空容器，再从属性的「容器」下拉框把图层放进去。
2. 在容器的属性里调间距、内边距、对子层的对齐和分布。子层可以前移或后移。
3. 文字常用宽度「填满容器」、高度「随内容」。图标使用固定尺寸。可以嵌套横排与竖排容器。
4. 保存后的项目可通过编辑器的「原型」预览。导出 JSON 会保留布局数据。

## 数据

- 矩形图层的 `stack` 使用 `direction`、`gap`、`paddingX`、`paddingY`、`align`、`justify` 和 `scroll`。
- 子层的 `parentId` 指向同一页里的容器。页面图层数组中同父层的先后顺序决定排列顺序。
- 子层或容器的 `sizing.w`、`sizing.h` 可为 `fixed`、`fill` 或 `hug`。父层该轴如果也随内容，填满子层沿用自身尺寸作为回退。
- 自动布局和旧的单图层参照继续可用。参与自动布局的图层通过容器定位，独立图层可以继续使用参照关系。
- 当前支持横排、竖排、嵌套和容器的竖向滚动。网格和自动换列暂未接入。

## 验收

运行 `npm run test:e2e` 验证分组、草稿预览和不同视口下的画布位置。
