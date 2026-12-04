import "./preview.css";

import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";

import { PreviewApp, PreviewError } from "./PreviewApp";
import { readProjectPreviewSnapshot } from "./previewPageRepository";

async function loadPreview(): Promise<ReactNode> {
  try {
    const token = new URLSearchParams(window.location.search).get("token");
    if (token === null) {
      throw new Error("预览链接缺少令牌");
    }
    const project = await readProjectPreviewSnapshot(token);
    document.title = `${project.title} - 项目预览`;
    return <PreviewApp project={project} />;
  } catch (error: unknown) {
    const message = error instanceof Error || error instanceof DOMException ? error.message : "未知错误";
    return <PreviewError message={message} />;
  }
}

const rootElement = document.getElementById("root");
if (rootElement === null) {
  throw new Error("无法找到预览页挂载节点 #root");
}

const root = createRoot(rootElement);
root.render(<p role="status">正在加载预览…</p>);
void loadPreview().then((content: ReactNode): void => {
  root.render(<StrictMode>{content}</StrictMode>);
});
