import { useContext, type ReactElement } from "react";
import { CanvasDragPreviewContext } from "../hooks/canvasDragPreviewContext";
import { CANVAS_RULER_SIZE } from "../utils/canvasRulers";

export interface CanvasDragGuidesProps {
  readonly zoom: number;
  readonly originX: number;
  readonly originY: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
}

/** 将组件四边投影到标尺；坐标标签始终显示画布逻辑像素。 */
export function CanvasDragGuides({ zoom, originX, originY, viewportWidth, viewportHeight }: CanvasDragGuidesProps): ReactElement | null {
  const bounds = useContext(CanvasDragPreviewContext);
  if (bounds === null) return null;
  const left = originX + bounds.x * zoom;
  const top = originY + bounds.y * zoom;
  const right = left + bounds.width * zoom;
  const bottom = top + bounds.height * zoom;
  const ruler = CANVAS_RULER_SIZE;
  const visibleX = left >= ruler && left < viewportWidth;
  const visibleY = top >= ruler && top < viewportHeight;

  return (
    <div className="canvas-drag-guides" data-testid="canvas-drag-guides" data-node-id={bounds.nodeId} aria-hidden="true">
      <svg width={viewportWidth} height={viewportHeight}>
        <defs><clipPath id="canvas-drag-guides-clip"><rect x={ruler} y={ruler} width={Math.max(0, viewportWidth - ruler)} height={Math.max(0, viewportHeight - ruler)} /></clipPath></defs>
        <g clipPath="url(#canvas-drag-guides-clip)">
          {[left, right].map((x: number, index: number): ReactElement => <line key={`x-${index}`} data-axis="x" x1={x} x2={x} y1={ruler} y2={Math.max(ruler, bottom)} />)}
          {[top, bottom].map((y: number, index: number): ReactElement => <line key={`y-${index}`} data-axis="y" x1={ruler} x2={Math.max(ruler, right)} y1={y} y2={y} />)}
        </g>
        <rect className="canvas-drag-guides__range" x={Math.max(ruler, left)} y={18} width={Math.max(0, right - Math.max(ruler, left))} height={6} />
        <rect className="canvas-drag-guides__range" x={18} y={Math.max(ruler, top)} width={6} height={Math.max(0, bottom - Math.max(ruler, top))} />
      </svg>
      {visibleX ? <span className="canvas-drag-guides__label canvas-drag-guides__label--x" style={{ left: Math.min(Math.max(ruler, left), Math.max(ruler, viewportWidth - 62)) }} data-testid="canvas-drag-x">{Math.round(bounds.x)} px</span> : null}
      {visibleY ? <span className="canvas-drag-guides__label canvas-drag-guides__label--y" style={{ top: Math.min(Math.max(ruler, top), Math.max(ruler, viewportHeight - 62)) }} data-testid="canvas-drag-y">{Math.round(bounds.y)} px</span> : null}
    </div>
  );
}
