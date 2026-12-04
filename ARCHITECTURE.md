# 架构与源码入口

VisCraft 将项目保存为 JSON。编辑器维护每页可撤销的文档，预览窗口读取点击预览时的快照，源码导出器把同一份数据转换成 JSX。

## 代码目录

| 包 | 职责 | 从这里读起 |
| --- | --- | --- |
| `@low-code/core` | 项目、页面、物料和事件协议，数据校验 | [协议定义](packages/core/src/schema) |
| `@low-code/editor-engine` | 节点操作、选择、事务、冻结快照和撤销栈 | [createEditorStore](packages/editor-engine/src/createEditorStore.ts) |
| `@low-code/materials` | 生产组件、属性默认值、物料描述和运行态注册表 | [物料注册表](packages/materials/runtime.ts) |
| `@low-code/editor-materials` | 编辑态包装、拖放与缩放交互、属性设置器 | [编辑态定义](packages/editor-materials/registry.ts) |
| `@low-code/renderer` | 页面渲染、作品路由、事件分发和组件方法 | [ProjectRenderer](packages/renderer/src/ProjectRenderer.tsx) |
| `@low-code/editor` | 登录、项目列表、工作台、持久化、预览入口和源码导出 | [应用入口](packages/editor/src/App.tsx) |

## 文档和编辑会话

`ProjectSchema.pages` 是有顺序的 `{ path, page }` 数组。每个 `PageSchema` 包含页面 ID、标题、画布尺寸和组件树。组件的 `componentName` 对应物料注册表的键。`props`、`layout`、`events` 和 `children` 随节点存储。组件 ID 在本页内唯一，页面 ID 和路径在项目内唯一。导入器也接受旧的单页 DSL，并为缺失布局的旧节点补齐默认值。[项目校验](packages/core/src/utils/validateProjectSchema.ts) · [项目导入与恢复](packages/editor/src/persistence/localProjectRepository.ts)

编辑器使用 Zustand 管理当前项目、页面、缩放和保存状态。每页有自己的 `EditorStore`。属性修改、拖放和撤销都通过该页的内核提交，面板用 `useSyncExternalStore` 订阅快照。切换页面时保留各页会话，导入项目时重建会话并保留工作区项目 ID。[项目状态](packages/editor/src/hooks/useEditorStore.ts) · [内核订阅](packages/editor-engine/src/hooks.ts)

## 自由画布

编辑器把 React 节点挂到 iframe 中，坐标相对于直属父容器，单位为未缩放的画布像素。拖动时先更新选框，松手后提交布局，因此一次拖动对应一次撤销。属性栏结合 DSL 尺寸和容器实际可用区域限制坐标与宽高。选中态、DOM 引用、视口缩放和参考线都属于编辑器，参考线按项目和页面单独保存在本地。[画布视口](packages/editor/src/components/PreviewFrame.tsx) · [拖动与缩放](packages/editor-materials/canvas/FreeCanvasNode.tsx)

## 保存、预览和导出

| 操作 | 数据流 |
| --- | --- |
| 保存 | 项目文档保存在 localStorage 的 `low-code:projects:v1`。首次打开工作区时迁移旧草稿。编辑后等待 500 ms 保存，离开时立即提交。仅打开或选中组件会保留原修改时间。 |
| 预览 | 打开新窗口后将独立快照写入 IndexedDB。`preview.html` 通过 token 读取项目，快照有效期为 30 分钟，作品页通过 Hash 切换。 |
| 导出 DSL | 导出各页面当前文档及路由，得到可重新导入的 JSON。 |
| 导出源码 | 收集各页实际使用的物料及 npm 依赖，生成每页 JSX、路由入口和共享运行时，最后用 JSZip 打包。 |

预览只加载运行态物料。Monaco 随源码面板加载，ECharts 在图表挂载时加载。预览入口的依赖和压缩大小由构建测试检查。[预览快照](packages/editor/src/preview/previewPageRepository.ts) · [工程生成器](packages/editor/src/export/generateProject.ts) · [构建测试](packages/editor/src/__tests__/previewBundle.test.ts)

## 扩展入口

- 新增组件时，先定义生产组件和 Meta，再接入编辑态包装。可从现有的按钮或容器开始。[物料开发](docs/material-development-spec.md)
- 作品页面的跳转和组件命令共享运行时协议，嵌入 Renderer 时可提供自定义函数解析器。[事件与路由](docs/events-and-routing.md)
- VisCraft 采用独立的 DSL 和编辑内核，物料描述、设置器与出码的分工参考了 LowCode Engine。[概念对照](docs/lowcode-engine-alignment.md)
