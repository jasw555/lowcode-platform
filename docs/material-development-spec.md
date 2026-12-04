# 添加物料和属性设置器

一个物料由生产组件、Meta 和编辑态包装组成。预览和导出工程使用同一个生产组件。下面以按钮为例，容器还需要把子节点传入实际的投放区域。

## 1. 实现生产组件

在 `packages/materials/basic/<名称>/prod.tsx` 定义组件及 Props。组件接收普通 React 属性和事件，按 Meta 中的声明转发 ref。例如按钮的 `focus` 方法需要拿到原生 button，容器需要把 ref 交给内容区。

导出器逐文件复制生产源码。把物料需要的第三方库和版本填入 `exportConfig.dependencies`，文件内的 import 在生成的工程中也必须可解析。React 和 React DOM 由工程模板提供。[按钮实现](../packages/materials/basic/Button/prod.tsx) · [容器实现](../packages/materials/basic/Container/prod.tsx)

## 2. 声明 Meta

在同目录的 `meta.ts` 定义 `metaVersion: 2`，用 `satisfies MaterialMeta<...>` 检查字段。可复用现有物料的能力和布局默认值。[按钮 Meta](../packages/materials/basic/Button/meta.ts) · [共用默认值](../packages/materials/metaDefaults.ts)

| 字段 | 用途 |
| --- | --- |
| `componentName`、`title`、`category`、`description` | 组件名写入 DSL，其他字段供物料库展示、分组和搜索 |
| `defaultProps`、`propsSchema` | 定义初始值和允许写入的属性。默认值应为可序列化的 JSON，并能通过校验 |
| `propsConfig` | 将属性名、字段标签、选项等配置交给对应 Setter |
| `defaultLayout`、`capabilities`、`nestingRules`、`editorBehaviors` | 指定初始尺寸、是否可调整大小、允许的父子关系和编辑操作 |
| `eventsConfig`、`methods` | 将语义事件映射到 React 回调，声明其他组件可调用的方法 |
| `exportConfig` | 提供导出名、文件名、生产源码和第三方依赖。生产源码用 `?raw` 导入 |

在运行态注册表中登记生产组件和 Meta，并从包入口导出新增的类型与定义。注册时会检查重复名称、无效默认值、嵌套引用和设置器字段。[运行态注册表](../packages/materials/runtime.ts) · [包入口](../packages/materials/index.ts)

## 3. 接入编辑器

在 `packages/editor-materials/basic/<名称>/dev.tsx` 中用 `FreeCanvasNode` 包裹生产组件。它负责选择、拖动和缩放。允许投放子节点的物料通过 `useMaterialDropZone(id)` 注册内容区。把编辑态组件加入 `devResolver` 和 `materialDefinitions`。后者的 `renderEditor` 负责解析属性和传入子节点。[容器包装](../packages/editor-materials/basic/Container/dev.tsx) · [编辑态注册表](../packages/editor-materials/registry.ts)

设置器接收 `value` 和 `onChange`。枚举、数值、颜色、开关、图片和 JSON 都有现成控件。JSON 输入在失焦或按 Ctrl/⌘ + Enter 时提交，Esc 放弃草稿。新的设置器在注册表登记后即可在 `propsConfig` 中引用。[设置器注册表](../packages/editor-materials/setters/registry.ts)

## 4. 验证

```sh
pnpm --filter @low-code/materials test
pnpm --filter @low-code/editor-materials test
pnpm typecheck
pnpm test:export-build
```

在画布中添加物料，修改一个属性并撤销，再在预览中操作对应控件。带事件或 ref 方法的组件还应覆盖事件参数和方法目标。图表、图片等外部资源需要在组件卸载时释放。[运行态物料测试](../packages/materials/__tests__) · [编辑态物料测试](../packages/editor-materials/__tests__)
