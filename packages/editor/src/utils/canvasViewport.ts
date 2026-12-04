/**
 * 画布视口的缩放限制与跨文档键盘目标识别。
 * 这些工具不访问编辑器 Store；缩放只影响视图，保持文档中的节点坐标不变。
 */
export interface CanvasPoint {
  readonly x: number;
  readonly y: number;
}

export const CANVAS_VIEW_PADDING = 28;
export const MIN_CANVAS_ZOOM = 0.01;
export const MAX_CANVAS_ZOOM = 2;

/** 按可用宽高中的较小比例完整容纳画布，预留四周留白；小画布最多保持 100%。 */
export function getFitCanvasZoom(
  width: number,
  height: number,
  viewportWidth: number,
  viewportHeight: number,
): number {
  const availableWidth = Math.max(1, viewportWidth - CANVAS_VIEW_PADDING * 2);
  const availableHeight = Math.max(1, viewportHeight - CANVAS_VIEW_PADDING * 2);
  return Math.max(MIN_CANVAS_ZOOM, Math.min(1, availableWidth / width, availableHeight / height));
}

/** 不使用外层 instanceof Element，兼容由 iframe 创建的 DOM 实例。 */
function isElement(target: EventTarget | null): target is Element {
  return target !== null && "nodeType" in target && target.nodeType === 1 && "closest" in target;
}

/** 输入区域的空格应输入文字，不应切换画布平移模式；同时识别编辑器内嵌代码区。 */
export function isCanvasTextInput(target: EventTarget | null): boolean {
  return isElement(target) && target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], .monaco-editor') !== null;
}

/** 保留按钮、链接和选择控件的原生键盘激活语义，包括它们内部的图标元素。 */
export function isCanvasKeyboardControl(target: EventTarget | null): boolean {
  return isElement(target) && target.closest('button, a[href], [role="button"], [role="checkbox"], [role="radio"], [role="switch"], [role="tab"]') !== null;
}
