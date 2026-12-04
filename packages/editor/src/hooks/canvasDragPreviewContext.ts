import type { CanvasNodeDragBounds } from "@low-code/editor-materials";
import { createContext } from "react";

/** 独立于文档与撤销栈，只有辅助线订阅逐帧拖动预览。 */
export const CanvasDragPreviewContext = createContext<CanvasNodeDragBounds | null>(null);
