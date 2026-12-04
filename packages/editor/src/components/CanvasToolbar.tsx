import { ExpandOutlined, ZoomInOutlined, ZoomOutOutlined } from "@ant-design/icons";
import { PAGE_CANVAS_LIMITS, type PageCanvas } from "@low-code/core";
import { EDITOR_ROOT_NODE_ID, useEditorSnapshot } from "@low-code/editor-engine";
import { Button, InputNumber, Space, Tooltip } from "antd";
import { useCallback, useState, type ReactNode } from "react";
import { useEditorEngine } from "../engine/editorEngine";
import { useEditorStore } from "../hooks/useEditorStore";
import { MAX_CANVAS_ZOOM, MIN_CANVAS_ZOOM } from "../utils/canvasViewport";
import { CanvasZoomControl } from "./CanvasZoomControl";

/** 顶部工具栏中的画布操作组，统一处理尺寸校验与缩放状态。 */
export function CanvasToolbar(): ReactNode {
  const { document } = useEditorEngine();
  const { page: pageSchema } = useEditorSnapshot();
  const [canvasInputVersion, setCanvasInputVersion] = useState(0);
  const canvasZoom = useEditorStore((state) => state.canvasZoom);
  const setCanvasZoom = useEditorStore((state) => state.setCanvasZoom);
  const requestCanvasFit = useEditorStore((state) => state.requestCanvasFit);
  const setError = useEditorStore((state) => state.setError);
  const setCanvasSize = document.setCanvasSize;

  const getMinimumCanvasSize = useCallback((): PageCanvas => {
    const root = document.getNode(EDITOR_ROOT_NODE_ID);
    if (root === undefined) {
      throw new Error("编辑器根节点不存在");
    }
    let minimumWidth: number = PAGE_CANVAS_LIMITS.minWidth;
    let minimumHeight: number = PAGE_CANVAS_LIMITS.minHeight;

    for (const nodeId of root.childIds) {
      const node = document.getNode(nodeId);
      if (node === undefined) {
        continue;
      }
      const layout = node.layout;
      if (layout === null) {
        continue;
      }

      const nodeWidth =
        layout.width ?? node.dom?.offsetWidth ?? 1;
      const nodeHeight =
        layout.height ?? node.dom?.offsetHeight ?? 1;
      minimumWidth = Math.max(
        minimumWidth,
        Math.ceil(layout.x + nodeWidth),
      );
      minimumHeight = Math.max(
        minimumHeight,
        Math.ceil(layout.y + nodeHeight),
      );
    }

    return { height: minimumHeight, width: minimumWidth };
  }, [document]);

  const updateCanvasSize = useCallback(
    (nextCanvas: PageCanvas): void => {
      const minimum = getMinimumCanvasSize();
      const widthIsTooSmall =
        nextCanvas.width !== pageSchema.canvas.width &&
        nextCanvas.width < minimum.width;
      const heightIsTooSmall =
        nextCanvas.height !== pageSchema.canvas.height &&
        nextCanvas.height < minimum.height;

      if (widthIsTooSmall || heightIsTooSmall) {
        const messageText = `画布不能小于当前内容范围 ${minimum.width} × ${minimum.height}`;
        setError(messageText);
        setCanvasInputVersion((version) => version + 1);
        return;
      }

      setError(null);
      setCanvasSize(nextCanvas);
    },
    [getMinimumCanvasSize, pageSchema.canvas, setCanvasSize, setError],
  );

  return (
    <div className="canvas-toolbar" role="toolbar" aria-label="画布工具栏">
      <Space.Compact key={`canvas-size-${canvasInputVersion}`}>
        <InputNumber
          aria-label="画布宽度"
          max={PAGE_CANVAS_LIMITS.maxWidth}
          min={PAGE_CANVAS_LIMITS.minWidth}
          onChange={(width) => {
            if (width !== null) {
              updateCanvasSize({ ...pageSchema.canvas, width });
            }
          }}
          precision={0}
          prefix="宽"
          value={pageSchema.canvas.width}
        />
        <InputNumber
          aria-label="画布高度"
          max={PAGE_CANVAS_LIMITS.maxHeight}
          min={PAGE_CANVAS_LIMITS.minHeight}
          onChange={(height) => {
            if (height !== null) {
              updateCanvasSize({ ...pageSchema.canvas, height });
            }
          }}
          precision={0}
          prefix="高"
          value={pageSchema.canvas.height}
        />
      </Space.Compact>
      <Space.Compact>
        <Tooltip title="缩小画布">
          <Button
            aria-label="缩小画布"
            disabled={canvasZoom <= MIN_CANVAS_ZOOM}
            icon={<ZoomOutOutlined />}
            onClick={() => setCanvasZoom(canvasZoom - 0.25)}
          />
        </Tooltip>
        <CanvasZoomControl zoom={canvasZoom} onChange={setCanvasZoom} />
        <Tooltip title="放大画布">
          <Button
            aria-label="放大画布"
            disabled={canvasZoom >= MAX_CANVAS_ZOOM}
            icon={<ZoomInOutlined />}
            onClick={() => setCanvasZoom(canvasZoom + 0.25)}
          />
        </Tooltip>
      </Space.Compact>
      <Tooltip title="缩放并归位画布；按住空格拖动画布">
        <Button aria-label="适应窗口" icon={<ExpandOutlined />} onClick={requestCanvasFit}>
          适应窗口
        </Button>
      </Tooltip>
    </div>
  );
}
