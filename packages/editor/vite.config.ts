import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  // 平台深链接回退到 index.html；preview.html 仍作为独立生产渲染入口。
  appType: "spa",
  input: {
    editor: "index.html",
    preview: "preview.html",
  },
  plugins: [react()],
  resolve: {
    alias: {
      // Monaco 0.56 的 exports 仅映射 JS，显式解析按需编辑器需要的图标字体样式。
      "monaco-editor/codicon.css": fileURLToPath(new URL(
        "./base/browser/ui/codicons/codicon/codicon.css",
        import.meta.resolve("monaco-editor"),
      )),
    },
  },
  server: {
    port: 5173,
    strictPort: true
  },
  build: {
    sourcemap: true,
    rolldownOptions: {
      output: {
        // Monaco 存在跨模块的静态初始化，拆块后必须保持源码执行顺序。
        strictExecutionOrder: true,
        codeSplitting: {
          groups: [
            {
              // 图表仅在物料挂载时加载，控制单块大小并与基础预览入口隔离。
              name: "echarts-runtime",
              test: /node_modules[\\/](?:echarts|zrender)[\\/]/,
              priority: 85,
              entriesAware: true,
              maxSize: 700_000,
            },
            {
              // 合并已经共享的运行代码与预加载兼容脚本，减少小块请求及重复压缩开销。
              // 排除物料总入口；编辑器 UI 与 Babel/Monaco 仍由各自分组隔离。
              name: "low-code-runtime",
              test: /^(?!.*\?raw).*(?:packages[\\/](?:(?:core|renderer)[\\/]|materials[\\/](?!index\.ts$)|editor[\\/]src[\\/]preview[\\/]previewPageRepository\.ts$)|vite[\\/]modulepreload-polyfill)/,
              priority: 90,
              entriesAware: false
            },
            {
              name: "monaco-runtime",
              test: /node_modules[\\/]monaco-editor[\\/]/,
              priority: 80,
              entriesAware: true,
              // 按压缩前的模块体积拆分，确保源码按需加载且单个产物低于 500 KB。
              maxSize: 1_200_000
            },
            {
              name: "export-babel-types",
              test:
                /node_modules[\\/]@babel[\\/](?:types|helper-(?:string-parser|validator-identifier))[\\/]/,
              priority: 70,
              includeDependenciesRecursively: true
            },
            {
              name: "export-babel-generator",
              test: /node_modules[\\/]@babel[\\/]generator[\\/]/,
              priority: 60,
              includeDependenciesRecursively: true
            },
            {
              name: "export-babel-parser",
              test: /node_modules[\\/]@babel[\\/]parser[\\/]/,
              priority: 50,
              includeDependenciesRecursively: true
            },
            {
              name: "rc-runtime",
              test:
                /node_modules[\\/](?:@rc-component[\\/][^\\/]+|rc-[^\\/]+)[\\/]/,
              priority: 40,
              entriesAware: true
            },
            {
              name: "antd-runtime",
              test:
                /node_modules[\\/](?:antd|@ant-design[\\/][^\\/]+)[\\/]/,
              priority: 30,
              entriesAware: true
            }
          ]
        }
      }
    }
  }
});
