/**
 * 在独立 iframe 中渲染编辑画布，并把外层视口的缩放、滚动、平移与标尺连接起来。
 * iframe 内仍使用 DSL 逻辑像素；只有外层壳与 iframe transform 使用屏幕缩放尺寸。
 */
import createCache, { type EmotionCache } from "@emotion/cache";
import { CacheProvider } from "@emotion/react";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState
} from "react";
import { createPortal } from "react-dom";

import canvasCss from "../styles/canvas.css?inline";
import { useCanvasMetrics } from "../hooks/useCanvasMetrics";
import { useCanvasPan } from "../hooks/useCanvasPan";
import { CANVAS_VIEW_PADDING, getFitCanvasZoom } from "../utils/canvasViewport";
import { CanvasRulers } from "./CanvasRulers";

const FRAME_DOCUMENT = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <style id="canvas-base-style"></style>
  </head>
  <body><div id="canvas-root"></div></body>
</html>`;

export interface PreviewFrameProps {
  children: ReactNode;
  fitRequest: number;
  height: number;
  onZoomChange: (zoom: number) => void;
  pageId: string;
  projectId: string;
  width: number;
  zoom: number;
}

interface FrameTarget {
  cache: EmotionCache;
  root: HTMLElement;
}

/** 管理 iframe 的 portal 和 Emotion 样式生命周期；重新载入时替换旧文档目标。 */
export function PreviewFrame({
  children,
  fitRequest,
  height,
  onZoomChange,
  pageId,
  projectId,
  width,
  zoom,
}: PreviewFrameProps): ReactNode {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const handledFitRequest = useRef(fitRequest);
  const [target, setTarget] = useState<FrameTarget | null>(null);
  const { offset, reset: resetPan } = useCanvasPan({ stageRef, iframeRef, frameDocument: target?.root.ownerDocument ?? null });
  const metrics = useCanvasMetrics({ workspaceRef, stageRef, iframeRef });
  // 使用整数居中位置，避免缩放后的 iframe 落在半像素坐标上。
  const centerX = Math.max(0, Math.floor((metrics.stageWidth - CANVAS_VIEW_PADDING * 2 - width * zoom) / 2));

  useEffect(() => {
    if (handledFitRequest.current === fitRequest || metrics.stageWidth === 0 || metrics.stageHeight === 0) return;
    // 等布局尺寸稳定后再消费请求；同一编号只执行一次，避免测量更新反复覆盖用户缩放。
    const animationFrame = requestAnimationFrame(() => {
      handledFitRequest.current = fitRequest;
      resetPan();
      stageRef.current?.scrollTo(0, 0);
      onZoomChange(getFitCanvasZoom(width, height, metrics.stageWidth, metrics.stageHeight));
    });
    return () => cancelAnimationFrame(animationFrame);
  }, [fitRequest, width, height, metrics.stageWidth, metrics.stageHeight, resetPan, onZoomChange]);

  const handleLoad = useCallback((): void => {
    const iframe = iframeRef.current;
    const frameDocument = iframe?.contentDocument;
    const root = frameDocument?.getElementById("canvas-root");
    const styleElement = frameDocument?.getElementById("canvas-base-style");

    if (
      frameDocument === undefined ||
      frameDocument === null ||
      root === undefined ||
      root === null ||
      styleElement === undefined ||
      styleElement === null
    ) {
      setTarget(null);
      return;
    }

    styleElement.textContent = canvasCss;
    // 样式必须插入 iframe 的 head，不能污染编辑器外层文档。
    const cache = createCache({
      key: "low-code-canvas",
      container: frameDocument.head,
      prepend: true
    });

    setTarget({ cache, root });
  }, []);

  useEffect(
    () => () => {
      target?.cache.sheet.flush();
    },
    [target],
  );

  useEffect(() => {
    const frameDocument = iframeRef.current?.contentDocument;
    const stage = stageRef.current;
    if (
      target === null ||
      frameDocument === null ||
      frameDocument === undefined ||
      stage === null
    ) {
      return;
    }

    const handleWheel = (event: WheelEvent): void => {
      if (event.ctrlKey) {
        return;
      }

      // wheel 的像素、行、页三种单位统一换成外层滚动像素；iframe 自身不滚动。
      const unit =
        event.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? 16
          : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? stage.clientHeight
            : 1;
      const horizontalDelta =
        event.shiftKey && event.deltaX === 0 ? event.deltaY : event.deltaX;
      const verticalDelta = event.shiftKey ? 0 : event.deltaY;
      const previousLeft = stage.scrollLeft;
      const previousTop = stage.scrollTop;

      stage.scrollLeft += horizontalDelta * unit;
      stage.scrollTop += verticalDelta * unit;
      if (
        stage.scrollLeft !== previousLeft ||
        stage.scrollTop !== previousTop
      ) {
        event.preventDefault();
      }
    };

    frameDocument.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      frameDocument.removeEventListener("wheel", handleWheel);
    };
  }, [target]);

  return (
    <div ref={workspaceRef} className="canvas-workspace" data-testid="canvas-workspace">
      <div ref={stageRef} className="canvas-stage" data-testid="canvas-stage">
        <div
          className="canvas-frame-shell"
          data-testid="canvas-frame-shell"
          style={{ height: height * zoom, width: width * zoom, left: centerX, transform: `translate(${offset.x}px, ${offset.y}px)` }}
        >
          <iframe
            ref={iframeRef}
            className="preview-frame"
            data-canvas-height={height}
            data-canvas-width={width}
            data-canvas-zoom={zoom}
            data-testid="preview-frame"
            height={height}
            onLoad={handleLoad}
            scrolling="no"
            srcDoc={FRAME_DOCUMENT}
            style={{ height, transform: `scale(${zoom})`, width }}
            title="低代码页面画布"
          />
        </div>
      </div>
      <CanvasRulers
        height={height}
        width={width}
        zoom={zoom}
        projectId={projectId}
        pageId={pageId}
        originX={metrics.originX}
        originY={metrics.originY}
        viewportWidth={metrics.viewportWidth}
        viewportHeight={metrics.viewportHeight}
      />
      {target === null
        ? null
        : createPortal(
            <CacheProvider value={target.cache}>{children}</CacheProvider>,
            target.root
          )}
    </div>
  );
}
