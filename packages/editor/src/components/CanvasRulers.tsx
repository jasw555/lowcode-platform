/**
 * 画布像素标尺及仅供编辑辅助的参考线。
 * 参考线位置保存为逻辑像素，渲染时用 origin + position × zoom 换成工作区屏幕坐标；
 * 拖动草稿不改 DSL、不进入节点历史，松手通过边界检查后才单独持久化。
 */
import { useEffect, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, MouseEvent, PointerEvent, ReactElement } from "react";
import {
  CANVAS_RULER_SIZE,
  createRulerTicks,
  loadCanvasGuides,
  saveCanvasGuides,
  type CanvasGuide,
  type CanvasGuideAxis,
  type RulerTick,
} from "../utils/canvasRulers";
import "../styles/canvasRulers.css";
import { CanvasDragGuides } from "./CanvasDragGuides";

export interface CanvasRulersProps {
  readonly width: number;
  readonly height: number;
  readonly zoom: number;
  readonly originX: number;
  readonly originY: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly projectId: string;
  readonly pageId: string;
}

interface GuideDrag {
  readonly guide: CanvasGuide;
  readonly pointerId: number;
  readonly grabOffset: number;
}

interface GuidePointerCapture {
  readonly target: Element;
  readonly pointerId: number;
}

/** 捕获可能被浏览器自动释放，也可能随 iframe/节点卸载消失，因此释放操作必须可重复调用。 */
function releaseGuidePointer(capture: GuidePointerCapture | null): void {
  try {
    if (capture?.target.hasPointerCapture?.(capture.pointerId)) {
      capture.target.releasePointerCapture(capture.pointerId);
    }
  } catch {
    // 节点已卸载或浏览器已取消指针时，无需继续释放。
  }
}

const GUIDE_HELP = "从顶部拖出水平参考线，从左侧拖出垂直参考线；拖动调整位置，双击或按 Delete 删除，Escape 取消，拖出画布删除。参考线按页面保存。";

function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** 页面级参考线会话：ref 保存同步手势事实，state 只负责渲染草稿和已提交位置。 */
function PageCanvasRulers({ width, height, zoom, originX, originY, viewportWidth, viewportHeight, projectId, pageId }: CanvasRulersProps): ReactElement {
  const rootRef = useRef<HTMLDivElement>(null);
  const captureTargetRef = useRef<GuidePointerCapture | null>(null);
  const dragRef = useRef<GuideDrag | null>(null);
  const [guides, setGuides] = useState<CanvasGuide[]>((): CanvasGuide[] => {
    const storage = browserStorage();
    return storage === null ? [] : loadCanvasGuides(storage, projectId, pageId);
  });
  const [drag, setDrag] = useState<GuideDrag | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const isDragging = drag !== null;

  useEffect((): void => {
    const storage = browserStorage();
    if (storage !== null) saveCanvasGuides(storage, projectId, pageId, guides);
  }, [guides, projectId, pageId]);

  useEffect((): (() => void) | undefined => {
    if (!isDragging) return undefined;
    function cancelAbandonedGesture(event: Event): void {
      if ("pointerId" in event && event.pointerId !== dragRef.current?.pointerId) return;
      const capture = captureTargetRef.current;
      captureTargetRef.current = null;
      dragRef.current = null;
      releaseGuidePointer(capture);
      setDrag(null);
    }
    window.addEventListener("blur", cancelAbandonedGesture);
    window.addEventListener("pointerup", cancelAbandonedGesture);
    window.addEventListener("pointercancel", cancelAbandonedGesture);
    return (): void => {
      window.removeEventListener("blur", cancelAbandonedGesture);
      window.removeEventListener("pointerup", cancelAbandonedGesture);
      window.removeEventListener("pointercancel", cancelAbandonedGesture);
      const capture = captureTargetRef.current;
      captureTargetRef.current = null;
      releaseGuidePointer(capture);
    };
  }, [isDragging]);

  const horizontalTicks = createRulerTicks({ length: width, zoom, origin: originX, viewportLength: viewportWidth });
  const verticalTicks = createRulerTicks({ length: height, zoom, origin: originY, viewportLength: viewportHeight });
  const visibleGuides = drag === null ? guides : [...guides.filter((guide: CanvasGuide): boolean => guide.id !== drag.guide.id), drag.guide];

  function pointerPosition(event: PointerEvent<Element>): { x: number; y: number } {
    // 先从浏览器 client 坐标减去工作区原点，再反算逻辑像素；此处保留小数抓取偏移。
    const bounds = rootRef.current?.getBoundingClientRect();
    return {
      x: (event.clientX - (bounds?.left ?? 0) - originX) / zoom,
      y: (event.clientY - (bounds?.top ?? 0) - originY) / zoom,
    };
  }

  function releasePointer(): void {
    const capture = captureTargetRef.current;
    captureTargetRef.current = null;
    releaseGuidePointer(capture);
  }

  function startDrag(event: PointerEvent<Element>, axis: CanvasGuideAxis, existing?: CanvasGuide): void {
    if (event.button !== 0 || dragRef.current !== null || zoom <= 0 || (existing === undefined && guides.length >= 200)) return;
    event.preventDefault();
    event.stopPropagation();
    const position = pointerPosition(event);
    const axisPosition = axis === "horizontal" ? position.y : position.x;
    const guide: CanvasGuide = {
      id: existing?.id ?? `guide-${crypto.randomUUID()}`,
      axis,
      position: existing?.position ?? Math.round(axisPosition),
    };
    setSelectedId(guide.id);
    const nextDrag = { guide, pointerId: event.pointerId, grabOffset: existing === undefined ? 0 : axisPosition - existing.position };
    // 指针事件可能在 React 下一次提交前连续到达，手势事实必须同步可读。
    dragRef.current = nextDrag;
    setDrag(nextDrag);
    rootRef.current?.focus({ preventScroll: true });
    captureTargetRef.current = { target: event.currentTarget, pointerId: event.pointerId };
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // 指针捕获不可用时，透明手势层继续接收跨 iframe 拖动。
    }
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>): void {
    const activeDrag = dragRef.current;
    if (activeDrag === null || activeDrag.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const point = pointerPosition(event);
    const nextDrag = { ...activeDrag, guide: { ...activeDrag.guide, position: Math.round((activeDrag.guide.axis === "horizontal" ? point.y : point.x) - activeDrag.grabOffset) } };
    dragRef.current = nextDrag;
    setDrag(nextDrag);
  }

  function finishDrag(event: PointerEvent<HTMLDivElement>): void {
    const activeDrag = dragRef.current;
    if (activeDrag === null || activeDrag.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const point = pointerPosition(event);
    const updated = { ...activeDrag.guide, position: Math.round((activeDrag.guide.axis === "horizontal" ? point.y : point.x) - activeDrag.grabOffset) };
    const bounds = rootRef.current?.getBoundingClientRect();
    const viewportX = event.clientX - (bounds?.left ?? 0);
    const viewportY = event.clientY - (bounds?.top ?? 0);
    // 指针落点与线本体都必须合法：热区偏移可能让指针仍在画布内而线已越界。
    const insideCanvas = point.x >= 0 && point.x <= width && point.y >= 0 && point.y <= height
      && updated.position >= 0 && updated.position <= (updated.axis === "horizontal" ? height : width)
      && viewportX >= CANVAS_RULER_SIZE && viewportX <= viewportWidth
      && viewportY >= CANVAS_RULER_SIZE && viewportY <= viewportHeight;
    setGuides((previous: CanvasGuide[]): CanvasGuide[] => {
      const remaining = previous.filter((guide: CanvasGuide): boolean => guide.id !== updated.id);
      return insideCanvas ? [...remaining, updated] : remaining;
    });
    if (!insideCanvas) setSelectedId(null);
    dragRef.current = null;
    setDrag(null);
    releasePointer();
  }

  function cancelDrag(): void {
    dragRef.current = null;
    releasePointer();
    setDrag(null);
  }

  function cancelPointerDrag(event: PointerEvent<HTMLDivElement>): void {
    if (event.pointerId === dragRef.current?.pointerId) cancelDrag();
  }

  function removeGuide(id: string): void {
    setGuides((previous: CanvasGuide[]): CanvasGuide[] => previous.filter((guide: CanvasGuide): boolean => guide.id !== id));
    setSelectedId(null);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      cancelDrag();
      setSelectedId(null);
    } else if ((event.key === "Delete" || event.key === "Backspace") && selectedId !== null) {
      event.preventDefault();
      event.stopPropagation();
      cancelDrag();
      removeGuide(selectedId);
    }
  }

  function guideStyle(guide: CanvasGuide): CSSProperties {
    const left = Math.max(CANVAS_RULER_SIZE, originX);
    const top = Math.max(CANVAS_RULER_SIZE, originY);
    return guide.axis === "horizontal"
      ? { left, top: originY + guide.position * zoom - 5, width: Math.max(0, Math.min(viewportWidth, originX + width * zoom) - left), height: 11 }
      : { left: originX + guide.position * zoom - 5, top, width: 11, height: Math.max(0, Math.min(viewportHeight, originY + height * zoom) - top) };
  }

  return (
    <div ref={rootRef} className="canvas-rulers" data-canvas-rulers="true" tabIndex={-1} onKeyDown={handleKeyDown} onPointerMove={moveDrag} onPointerUp={finishDrag} onPointerCancel={cancelPointerDrag} onLostPointerCapture={cancelPointerDrag}>
      <svg className="canvas-rulers__ruler canvas-rulers__ruler--horizontal" data-testid="canvas-ruler-horizontal" width={Math.max(0, viewportWidth - CANVAS_RULER_SIZE)} height={CANVAS_RULER_SIZE} aria-label="水平标尺，拖出水平参考线" onPointerDown={(event: PointerEvent<SVGSVGElement>): void => startDrag(event, "horizontal")}>
        {horizontalTicks.map((tick: RulerTick): ReactElement => (
          <g key={tick.value} data-ruler-value={tick.value}>
            <line x1={tick.offset - CANVAS_RULER_SIZE + 0.5} x2={tick.offset - CANVAS_RULER_SIZE + 0.5} y1={tick.major ? 14 : 19} y2={24} />
            {tick.major ? <text x={tick.offset - CANVAS_RULER_SIZE + 3} y={10}>{tick.value}</text> : null}
          </g>
        ))}
      </svg>
      <svg className="canvas-rulers__ruler canvas-rulers__ruler--vertical" data-testid="canvas-ruler-vertical" width={CANVAS_RULER_SIZE} height={Math.max(0, viewportHeight - CANVAS_RULER_SIZE)} aria-label="垂直标尺，拖出垂直参考线" onPointerDown={(event: PointerEvent<SVGSVGElement>): void => startDrag(event, "vertical")}>
        {verticalTicks.map((tick: RulerTick): ReactElement => (
          <g key={tick.value} data-ruler-value={tick.value}>
            <line x1={tick.major ? 14 : 19} x2={24} y1={tick.offset - CANVAS_RULER_SIZE + 0.5} y2={tick.offset - CANVAS_RULER_SIZE + 0.5} />
            {tick.major ? <text transform={`translate(10 ${tick.offset - CANVAS_RULER_SIZE - 3}) rotate(-90)`}>{tick.value}</text> : null}
          </g>
        ))}
      </svg>
      <CanvasDragGuides zoom={zoom} originX={originX} originY={originY} viewportWidth={viewportWidth} viewportHeight={viewportHeight} />
      <button className="canvas-rulers__corner" type="button" title={GUIDE_HELP} aria-label={GUIDE_HELP}>px</button>
      <div className="canvas-rulers__guides">
        {visibleGuides.filter((guide: CanvasGuide): boolean => guide.position >= 0 && guide.position <= (guide.axis === "horizontal" ? height : width)).map((guide: CanvasGuide): ReactElement => (
          <button key={guide.id} className={`canvas-rulers__guide canvas-rulers__guide--${guide.axis}`} type="button" data-testid="canvas-guide" data-axis={guide.axis} data-position={guide.position} aria-label={`${guide.axis === "horizontal" ? "水平" : "垂直"}参考线 ${guide.position}px`} aria-pressed={selectedId === guide.id} title="拖动调整，双击或 Delete 删除" style={guideStyle(guide)} onFocus={(): void => setSelectedId(guide.id)} onPointerDown={(event: PointerEvent<HTMLButtonElement>): void => startDrag(event, guide.axis, guide)} onDoubleClick={(event: MouseEvent<HTMLButtonElement>): void => { event.preventDefault(); event.stopPropagation(); removeGuide(guide.id); }}>
            {selectedId === guide.id ? <span className="canvas-rulers__position">{guide.position} px</span> : null}
          </button>
        ))}
      </div>
      {drag === null ? null : <div className="canvas-rulers__gesture-mask" data-testid="canvas-guide-drag-mask" style={{ cursor: drag.guide.axis === "horizontal" ? "row-resize" : "col-resize" }} />}
    </div>
  );
}

/** 项目或页面切换时创建独立会话，取消旧页面草稿后从对应键恢复参考线。 */
export function CanvasRulers(props: CanvasRulersProps): ReactElement {
  return <PageCanvasRulers key={getPageKey(props)} {...props} />;
}

function getPageKey({ projectId, pageId }: CanvasRulersProps): string {
  return JSON.stringify([projectId, pageId]);
}
