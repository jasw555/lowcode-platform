# 组件事件与页面路由

## 页面跳转

在组件的事件设置中选择「页面跳转」，指定目标页面。内置动作保存页面 ID，修改页面名称或路径后原有绑定依然有效。删除被其他页面引用的目标页前，先修改相应组件的跳转动作。

```json
{
  "kind": "action",
  "action": "navigatePage",
  "args": { "pageId": "details-page", "replace": false }
}
```

项目使用静态路径，如 `/`、`/details` 和 `/help/start`。每段允许英文、数字、下划线和短横线。预览及导出工程通过 Hash 访问，例如 `/#/details`。默认跳转增加一条浏览器历史，`replace: true` 替换当前记录。未知路径显示 404。

## 自定义函数

在「编辑函数」中输入匿名函数或箭头函数，可选用 `async`。函数接收组件事件和上下文两个参数。下例从输入框读取文本并更新同一页中的文本组件。

```js
(event, ctx) => {
  if (event && typeof event === "object" && "currentTarget" in event &&
      event.currentTarget instanceof HTMLInputElement) {
    ctx.components.setProps("text-1", { text: event.currentTarget.value });
  }
}
```

DOM 事件的 `currentTarget` 应在同步阶段读取。其他物料也可以传递普通值，参数类型取决于物料声明的回调。

| 接口 | 用途 |
| --- | --- |
| `ctx.sourceId`、`ctx.eventName` | 读取触发组件和事件名 |
| `ctx.router.navigate(path)`、`navigateTo(pageId)`、`back()` | 按路径或页面 ID 跳转、后退。两种跳转方法都支持第二个参数 `{ replace: true }` |
| `ctx.router.currentPath`、`ctx.router.routes` | 读取当前位置和页面目录 |
| `ctx.components.getProps / setProps`、`getLayout / setLayout` | 读取或修改本页组件的属性与布局 |
| `ctx.components.toggleProp / toggleLayout`、`invoke` | 在配置值与设计值之间切换，或调用物料声明的方法 |
| `ctx.signal` | 页面卸载时取消，可传给 `fetch` |

一次事件最多包含 50 个步骤。异步步骤应返回 Promise，后续步骤会等待它完成。步骤失败时，界面显示组件 ID、事件名、步骤序号及原因。之前已完成的修改继续生效。离开页面后，运行时取消后续步骤，自定义函数创建的定时器或订阅应通过 `ctx.signal` 清理。

## 运行条件

自定义 JavaScript 在当前站点的浏览器环境中执行，只应运行来源可信的项目。语法检查用于确保编辑、预览和出码可以解析同一段函数。形参最多两个，使用普通参数，函数体使用 JavaScript 语法。[函数解析器](../packages/editor/src/export/parseEventCode.ts)

预览通过 Blob 模块预载函数，部署时的 CSP 需允许此类脚本。嵌入通用 Renderer 的宿主通过 `resolveCustomCode` 提供函数。独立导出工程会生成静态函数。预览按物料 Schema 校验动态属性，导出工程保留 JSON、布局和方法参数检查，业务代码应按物料 Props 类型更新字段。[预览加载器](../packages/editor/src/preview/customCodeRuntime.ts) · [运行时测试](../packages/renderer/src/__tests__/eventRuntime.test.ts)
