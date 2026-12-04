# 与 LowCode Engine 的概念对照

VisCraft 参考了 LowCode Engine 对物料、编排、渲染与出码的分工。项目使用自己的 JSON 协议和编辑内核。已有 LowCode Engine 物料接入时，需要适配 VisCraft 的 MaterialMeta、属性设置器和导出配置。

| 概念 | VisCraft 中的实现 |
| --- | --- |
| 搭建协议 | ProjectSchema 组织页面和路由，PageSchema 保存画布、节点、属性和事件 |
| 编排 | 每页一个 EditorStore，处理节点操作、选择、撤销和事务 |
| 物料描述 | MaterialMeta 声明默认值、属性校验、设置器、事件、方法和嵌套规则 |
| 设置器 | 编辑态控件把修改提交给当前节点，预览只使用生产组件 |
| 渲染 | ProjectRenderer 解析 Hash 路由，PageRenderer 调用物料注册表渲染组件树 |
| 出码 | 收集所用物料，通过 Babel 生成 JSX，然后打包独立的 Vite 工程 |

包之间的依赖、文件入口和本地存储方式见[项目架构](../ARCHITECTURE.md)。上游的原始设计见 [LowCode Engine 设计概述](https://github.com/alibaba/lowcode-engine/blob/main/docs/docs/guide/design/summary.md)。
