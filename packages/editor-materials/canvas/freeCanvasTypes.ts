/**
 * 画布交互与宿主编辑器之间的最小桥接契约。
 * 物料包不直接依赖应用 Store，只报告投放请求和可读错误；父内容区尺寸是可选的测量提示。
 */
import { createContext } from "react";

export interface MaterialDropRequest {
  readonly componentName: string;
  readonly parentId: string;
  readonly x: number;
  readonly y: number;
  /** 实际定位内容区的未缩放尺寸；旧调用可省略，由宿主回退到文档边界。 */
  readonly availableWidth?: number;
  readonly availableHeight?: number;
}

export interface FreeCanvasController {
  readonly dropMaterial: (request: MaterialDropRequest) => void;
  readonly reportError?: (message: string) => void;
  readonly onNodeDrag?: (bounds: CanvasNodeDragBounds | null) => void;
}

/** 相对画布原点的逻辑像素；仅用于手势辅助显示，不写入文档。 */
export interface CanvasNodeDragBounds {
  readonly nodeId: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export const FreeCanvasControllerContext = createContext<FreeCanvasController | null>(
  null,
);
