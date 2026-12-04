export const GENERATED_VERSIONS = {
  react: "19.2.8",
  reactDom: "19.2.8",
  reactTypes: "19.2.18",
  reactDomTypes: "19.2.5",
  typescript: "5.9.3",
  vite: "8.2.2",
  viteReact: "6.1.0"
} as const;

export function createPackageJson(
  packageName: string,
  materialDependencies: Readonly<Record<string, string>>
): string {
  return `${JSON.stringify(
    {
      name: packageName,
      version: "0.1.0",
      private: true,
      type: "module",
      packageManager: "pnpm@11.24.0",
      scripts: {
        dev: "vite",
        build: "tsc --noEmit && vite build",
        preview: "vite preview"
      },
      dependencies: {
        react: GENERATED_VERSIONS.react,
        "react-dom": GENERATED_VERSIONS.reactDom,
        ...materialDependencies
      },
      devDependencies: {
        "@types/react": GENERATED_VERSIONS.reactTypes,
        "@types/react-dom": GENERATED_VERSIONS.reactDomTypes,
        "@vitejs/plugin-react": GENERATED_VERSIONS.viteReact,
        typescript: GENERATED_VERSIONS.typescript,
        vite: GENERATED_VERSIONS.vite
      }
    },
    null,
    2
  )}\n`;
}

export const INDEX_HTML = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>页面预览</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`;

export const VITE_CONFIG = `import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()]
});
`;

export const TSCONFIG = `{
  "compilerOptions": {
    "target": "ES2022",
    "useDefineForClassFields": true,
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "jsx": "react-jsx",
    "strict": true,
    "noEmit": true,
    "isolatedModules": true,
    "skipLibCheck": true
  },
  "include": ["src", "vite.config.ts"]
}
`;

export const MAIN_SOURCE = `import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./App";
import "./styles.css";

const rootElement = document.getElementById("root");

if (rootElement === null) {
  throw new Error("Missing #root element");
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>
);
`;

export const GLOBAL_STYLES = `:root {
  font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  color: #172033;
  background: #ffffff;
}

* {
  box-sizing: border-box;
}

html,
body,
#root {
  min-height: 100%;
  margin: 0;
}
`;

export const README = `# 页面工程

使用 React、TypeScript 和 Vite。页面组件在 \`src/App.tsx\`，物料源码在 \`src/components/\`。

\`\`\`sh
pnpm install
pnpm dev
\`\`\`

运行 \`pnpm build\` 检查类型并生成 \`dist/\`，用 \`pnpm preview\` 查看构建结果。
`;

export const MULTI_PAGE_STYLES = `.project-shell {
  min-height: 100vh;
  background: #f5f7fb;
}

.project-not-found a { color: #1677ff; }

.project-content {
  overflow: auto;
}

.project-not-found {
  padding: 64px 24px;
  text-align: center;
}
`;

export const MULTI_PAGE_README = `# 多页工程

页面位于 \`src/Page1.tsx\`、\`src/Page2.tsx\` 等文件，路由表位于 \`src/App.tsx\`，使用到的物料源码位于 \`src/components/\`。

\`\`\`sh
pnpm install
pnpm dev
\`\`\`

运行 \`pnpm build\` 检查类型并生成 \`dist/\`，用 \`pnpm preview\` 查看构建结果。

页面使用 Hash 路由，例如 \`/#/about\`。打开站点根地址时进入第一页。组件事件可以通过 \`ctx.router.navigateTo(pageId)\` 跳转，切页后交互状态重新初始化。路由、组件命令和异步事件的实现在 \`src/lowCodeRuntime.ts\`。
`;
