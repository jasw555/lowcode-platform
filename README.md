# VisCraft

VisCraft 是在浏览器中运行的可视化页面编辑器。把表单、表格或图表放到画布上，为组件绑定事件，再将整个多页项目导出为可独立运行的 React + TypeScript 工程。

![VisCraft 编辑器中的柱状图、表格和组件属性](docs/images/editor.png)

## 本地运行

使用 Node.js 24（24.11 或更高的 24.x 版本）和 pnpm 11.24.0。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

打开 [localhost:5173](http://localhost:5173)。本地账号为 `admin`，密码为 `123456`，登录表单已预填。登录状态保存在标签页的 sessionStorage 中。项目保存在当前浏览器，清除站点数据前可用「导出 DSL」备份。

## 编辑一个项目

1. 在工作区新建项目或打开已有项目。左侧可以添加页面，并为每页设置名称和路径。
2. 从物料库拖入组件，在画布中移动、缩放或嵌套。点击物料或按回车可将它添加到画布根层。按住空格拖动画布，从标尺拖出参考线。
3. 在属性栏调整位置、尺寸、样式和事件。图表接受 ECharts option 的 JSON 配置。表单的选项、表格的列和行也可以直接编辑 JSON。
4. 点击「预览」在新窗口中操作作品。需要继续搭建时导出 DSL，需要接手代码时导出源码，解压后运行 `pnpm install` 和 `pnpm dev`。

桌面编辑器将物料库、画布和属性栏并排显示。拖动分隔线可调整两侧面板宽度。同一次编辑会话中，切页会保留各页的撤销记录，组件可以通过事件跳转到同一项目的其他页面。

## 内置物料

| 类别 | 组件 |
| --- | --- |
| 基础与布局 | 按钮、文本、容器、卡片、分割线 |
| 表单 | 输入框、多行文本、数字输入、下拉选择、复选框、开关、日期选择 |
| 数据与图表 | 标签、统计数值、表格、柱状图、折线图、饼图 |
| 反馈与媒体 | 提示信息、进度条、图片 |

## 构建与测试

| 命令 | 用途 |
| --- | --- |
| `pnpm build` / `pnpm preview` | 构建并在本地查看生产版本 |
| `pnpm lint` / `pnpm typecheck` | 检查代码和各工作区包的类型 |
| `pnpm test` | 运行单元、组件和预览打包测试 |
| `pnpm test:export-build` | 在临时目录中安装并构建单页、多页和全物料导出工程 |
| `pnpm test:e2e` | 在 Chromium、Firefox、WebKit 中验证编辑、预览和导出 |

首次运行浏览器测试前执行 `pnpm exec playwright install chromium firefox webkit`。部署生产版本时，将 `packages/editor/dist` 作为站点根目录，保留 `preview.html`，并让 `/login`、`/workspace`、`/editor/*` 回退到 `index.html`。

## 开发文档

- [架构与源码入口](ARCHITECTURE.md)
- [添加物料和属性设置器](docs/material-development-spec.md)
- [组件事件与页面路由](docs/events-and-routing.md)

本地账号用于打开浏览器工作区。需要多人访问控制的部署应接入服务端认证和存储。项目可包含自定义 JavaScript，预览或运行导出工程前应确认来源可信。
