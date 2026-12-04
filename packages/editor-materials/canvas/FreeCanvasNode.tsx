/**
 * 编辑态物料的自由布局适配层：节点选择、拖动、八方向缩放及跨 iframe 手势。
 * 移动时只预览 DOM 样式；松手一次提交文档历史，取消或提交失败则恢复开始布局。
 */
import {
  type ComponentLayout,
  type MaterialResizeHandle,
} from "@low-code/core";
import {
  EDITOR_ROOT_NODE_ID,
  useEditorNode,
  useEditorStoreApi,
} from "@low-code/editor-engine";
import { getMaterialMeta } from "@low-code/materials";
import {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import { FreeCanvasControllerContext } from "./freeCanvasTypes";

const FALLBACK_LAYOUT: ComponentLayout = {
  mode: "absolute",
  x: 0,
  y: 0,
  zIndex: 0,
};
const MIN_NODE_SIZE = 24;

const RESIZE_DIRECTIONS = [
  "north-west",
  "north",
  "north-east",
  "east",
  "south-east",
  "south",
  "south-west",
  "west",
] as const;

type ResizeDirection = MaterialResizeHandle;

const RESIZE_CURSORS: Readonly<Record<ResizeDirection, string>> = {
  "north-west": "nwse-resize",
  north: "ns-resize",
  "north-east": "nesw-resize",
  east: "ew-resize",
  "south-east": "nwse-resize",
  south: "ns-resize",
  "south-west": "nesw-resize",
  west: "ew-resize",
};

export interface FreeCanvasNodeProps {
  readonly children: ReactNode;
}

interface GestureOptions {
  readonly cursor: string;
  readonly element: HTMLDivElement;
  readonly onFinish: () => void;
  readonly onCancel: () => void;
  readonly onMove: (event: Event, clientX: number, clientY: number) => void;
  readonly startEvent: PointerEvent;
}

interface NodeSizeLimits {
  readonly height: number;
  readonly width: number;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), Math.max(minimum, maximum));
}

function isResizeDirection(value: string): value is ResizeDirection {
  return RESIZE_DIRECTIONS.some((direction) => direction === value);
}

function findResizeDirection(
  event: PointerEvent,
  ownerWindow: Window & typeof globalThis,
): ResizeDirection | null {
  for (const target of event.composedPath()) {
    if (!(target instanceof ownerWindow.HTMLElement)) {
      continue;
    }
    const direction = target.dataset.freeCanvasResizeHandle;
    if (direction !== undefined && isResizeDirection(direction)) {
      return direction;
    }
  }
  return null;
}

/** 使用 iframe 内部 DOM 的逻辑像素测量直属子节点占用，防止缩小容器后裁掉现有内容。 */
function getNodeSizeLimits(
  element: HTMLDivElement,
  ownerWindow: Window & typeof globalThis,
): NodeSizeLimits {
  const elementRect = element.getBoundingClientRect();
  let minimumWidth = MIN_NODE_SIZE;
  let minimumHeight = MIN_NODE_SIZE;

  for (const descendant of element.querySelectorAll<HTMLElement>(
    "[data-free-canvas-node-id]",
  )) {
    const parentNode = descendant.parentElement?.closest(
      "[data-free-canvas-node-id]",
    );
    if (parentNode !== element) {
      continue;
    }
    const childRect = descendant.getBoundingClientRect();
    minimumWidth = Math.max(minimumWidth, childRect.right - elementRect.left);
    minimumHeight = Math.max(minimumHeight, childRect.bottom - elementRect.top);
  }

  const first = element.firstElementChild;
  const content = first?.classList.contains("free-canvas-node__content") ? first.firstElementChild : first;
  if (content != null) {
    const contentStyle = ownerWindow.getComputedStyle(content);
    const contentMinimumWidth = Number.parseFloat(contentStyle.minWidth);
    const contentMinimumHeight = Number.parseFloat(contentStyle.minHeight);
    if (Number.isFinite(contentMinimumWidth)) {
      minimumWidth = Math.max(minimumWidth, contentMinimumWidth);
    }
    if (Number.isFinite(contentMinimumHeight)) {
      minimumHeight = Math.max(minimumHeight, contentMinimumHeight);
    }
  }

  return {
    height: Math.ceil(minimumHeight),
    width: Math.ceil(minimumWidth),
  };
}

/**
 * 同时接收 iframe 和父文档的手势，把父文档屏幕坐标反算为 iframe 逻辑坐标。
 * 返回的取消函数用于 ref 更换及卸载；所有结束路径先移除监听/遮罩，再提交或回滚。
 */
function startCrossFrameGesture({
  cursor,
  element,
  onFinish,
  onCancel,
  onMove,
  startEvent,
}: GestureOptions): () => void {
  const ownerDocument = element.ownerDocument;
  const ownerWindow = ownerDocument.defaultView;
  if (ownerWindow === null) {
    return () => undefined;
  }

  const pointerId = startEvent.pointerId;
  const frameElement = ownerWindow.frameElement;
  const parentDocument = frameElement?.ownerDocument ?? null;
  const parentBody = parentDocument?.body ?? null;
  const dragSurface = parentDocument?.createElement("div") ?? null;
  if (dragSurface !== null && parentBody !== null) {
    dragSurface.dataset.freeCanvasDragSurface = "";
    Object.assign(dragSurface.style, {
      background: "transparent",
      cursor,
      inset: "0",
      position: "fixed",
      touchAction: "none",
      zIndex: "2147483647",
    });
    parentBody.append(dragSurface);
  }

  let finished = false;

  const toFramePoint = (
    clientX: number,
    clientY: number,
  ): { readonly x: number; readonly y: number } | null => {
    if (frameElement === null) {
      return null;
    }
    const frameRect = frameElement.getBoundingClientRect();
    const scaleX = frameRect.width / Math.max(1, frameElement.clientWidth);
    const scaleY = frameRect.height / Math.max(1, frameElement.clientHeight);
    return {
      x: (clientX - frameRect.left) / scaleX,
      y: (clientY - frameRect.top) / scaleY,
    };
  };

  const handlePointerMove = (event: PointerEvent): void => {
    if (event.pointerId === pointerId) {
      onMove(event, event.clientX, event.clientY);
    }
  };

  const handleParentPointerMove = (event: PointerEvent): void => {
    if (event.pointerId !== pointerId) {
      return;
    }
    const point = toFramePoint(event.clientX, event.clientY);
    if (point !== null) {
      onMove(event, point.x, point.y);
    }
  };

  const handleMouseMove = (event: MouseEvent): void => {
    onMove(event, event.clientX, event.clientY);
  };

  const handleParentMouseMove = (event: MouseEvent): void => {
    const point = toFramePoint(event.clientX, event.clientY);
    if (point !== null) {
      onMove(event, point.x, point.y);
    }
  };

  const cleanup = (commit: boolean): void => {
    if (finished) {
      return;
    }
    finished = true;
    ownerDocument.removeEventListener("pointermove", handlePointerMove);
    ownerDocument.removeEventListener("pointerup", finishPointer);
    ownerDocument.removeEventListener("pointercancel", cancelPointer);
    ownerDocument.removeEventListener("mousemove", handleMouseMove);
    ownerDocument.removeEventListener("mouseup", finishMouse);
    parentDocument?.removeEventListener("pointermove", handleParentPointerMove);
    parentDocument?.removeEventListener("pointerup", finishPointer);
    parentDocument?.removeEventListener("pointercancel", cancelPointer);
    parentDocument?.removeEventListener("mousemove", handleParentMouseMove);
    parentDocument?.removeEventListener("mouseup", finishMouse);
    element.removeEventListener("lostpointercapture", handleLostPointerCapture);
    ownerWindow.removeEventListener("blur", cancel);
    parentDocument?.defaultView?.removeEventListener("blur", handleParentWindowBlur);
    ownerDocument.removeEventListener("keydown", handleKeyDown, true);
    parentDocument?.removeEventListener("keydown", handleKeyDown, true);
    dragSurface?.remove();
    try {
      if (element.hasPointerCapture(pointerId)) {
        element.releasePointerCapture(pointerId);
      }
    } catch {
      // iframe 或测试环境可能不支持指针捕获。
    }
    if (commit) {
      onFinish();
    } else {
      onCancel();
    }
  };

  const cancel = (): void => cleanup(false);
  const handleParentWindowBlur = (): void => {
    // 焦点进入 iframe 也会触发父 window 的 blur；此时父文档仍有焦点，应继续当前手势。
    // 仅切换浏览器标签/窗口等真正离开整份文档的情况，才释放遮罩并回滚预览。
    if (parentDocument?.hasFocus() !== true) cancel();
  };
  const updateReleasePoint = (event: MouseEvent): void => {
    // 最终松手位置可能没有对应 move 事件，必须在统一提交前补齐最后一次预览。
    const point = event.currentTarget === parentDocument
      ? toFramePoint(event.clientX, event.clientY)
      : { x: event.clientX, y: event.clientY };
    if (point !== null) onMove(event, point.x, point.y);
  };
  const finishMouse = (event: MouseEvent): void => {
    if (event.button !== 0) return;
    updateReleasePoint(event);
    cleanup(true);
  };

  const finishPointer = (event: PointerEvent): void => {
    if (event.pointerId === pointerId) {
      updateReleasePoint(event);
      cleanup(true);
    }
  };

  const cancelPointer = (event: PointerEvent): void => {
    if (event.pointerId === pointerId) {
      cancel();
    }
  };
  const handleLostPointerCapture = cancelPointer;
  const handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    cancel();
  };

  ownerDocument.addEventListener("pointermove", handlePointerMove);
  ownerDocument.addEventListener("pointerup", finishPointer);
  ownerDocument.addEventListener("pointercancel", cancelPointer);
  ownerDocument.addEventListener("mousemove", handleMouseMove);
  ownerDocument.addEventListener("mouseup", finishMouse);
  parentDocument?.addEventListener("pointermove", handleParentPointerMove);
  parentDocument?.addEventListener("pointerup", finishPointer);
  parentDocument?.addEventListener("pointercancel", cancelPointer);
  parentDocument?.addEventListener("mousemove", handleParentMouseMove);
  parentDocument?.addEventListener("mouseup", finishMouse);
  element.addEventListener("lostpointercapture", handleLostPointerCapture);
  ownerWindow.addEventListener("blur", cancel);
  parentDocument?.defaultView?.addEventListener("blur", handleParentWindowBlur);
  ownerDocument.addEventListener("keydown", handleKeyDown, true);
  parentDocument?.addEventListener("keydown", handleKeyDown, true);
  try {
    element.setPointerCapture(pointerId);
  } catch {
    // 父、子文档监听仍可在不支持指针捕获时完成手势。
  }

  return cancel;
}

/** 八方向缩放统一约束到父边界与内容最小尺寸，西/北侧缩放同时修正位置保持对边固定。 */
function resizeLayout(
  direction: ResizeDirection,
  startLayout: ComponentLayout,
  startWidth: number,
  startHeight: number,
  deltaX: number,
  deltaY: number,
  parentWidth: number,
  parentHeight: number,
  minimum: NodeSizeLimits,
): ComponentLayout {
  const changesWest = direction === "west" || direction.endsWith("-west");
  const changesEast = direction === "east" || direction.endsWith("-east");
  const changesNorth = direction === "north" || direction.startsWith("north-");
  const changesSouth = direction === "south" || direction.startsWith("south-");
  let width = startWidth;
  let height = startHeight;
  let x = startLayout.x;
  let y = startLayout.y;

  if (changesEast) {
    width = clamp(
      startWidth + deltaX,
      minimum.width,
      parentWidth - startLayout.x,
    );
  } else if (changesWest) {
    width = clamp(
      startWidth - deltaX,
      minimum.width,
      startLayout.x + startWidth,
    );
    x = startLayout.x + startWidth - width;
  }

  if (changesSouth) {
    height = clamp(
      startHeight + deltaY,
      minimum.height,
      parentHeight - startLayout.y,
    );
  } else if (changesNorth) {
    height = clamp(
      startHeight - deltaY,
      minimum.height,
      startLayout.y + startHeight,
    );
    y = startLayout.y + startHeight - height;
  }

  const roundedX = changesWest ? Math.round(x) : x;
  const roundedY = changesNorth ? Math.round(y) : y;
  const roundedWidth = changesWest || changesEast
    ? Math.min(Math.round(width), Math.floor(parentWidth - roundedX))
    : width;
  const roundedHeight = changesNorth || changesSouth
    ? Math.min(Math.round(height), Math.floor(parentHeight - roundedY))
    : height;
  if (roundedWidth < minimum.width || roundedHeight < minimum.height) {
    return startLayout;
  }

  return {
    ...startLayout,
    x: roundedX,
    y: roundedY,
    width: roundedWidth,
    height: roundedHeight,
  };
}

/** 用稳定原生监听承接节点手势，选择重渲染不会拆掉正在进行的拖动。 */
export function FreeCanvasNode({ children }: FreeCanvasNodeProps): React.JSX.Element {
  const store = useEditorStoreApi();
  const controller = useContext(FreeCanvasControllerContext);
  const reportErrorRef = useRef(controller?.reportError);
  const onNodeDragRef = useRef(controller?.onNodeDrag);
  const node = useEditorNode();
  const { id, componentName } = node;
  const layout = node.layout ?? FALLBACK_LAYOUT;
  const getSelected = useCallback(
    (): boolean => store.getSnapshot().selectedNodeId === id,
    [id, store],
  );
  const selected = useSyncExternalStore(store.subscribe, getSelected, getSelected);
  const meta = getMaterialMeta(componentName);
  const movable = meta?.capabilities.movable ?? false;
  const resizable = meta?.capabilities.resizable ?? false;
  const resizeDirections = meta?.editorBehaviors.resizeHandles ?? [];
  const capabilitiesRef = useRef({ movable, resizable });
  const layoutRef = useRef(layout);
  const detachRef = useRef<() => void>(() => undefined);
  const activeGestureCleanupRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    layoutRef.current = layout;
    capabilitiesRef.current = { movable, resizable };
    reportErrorRef.current = controller?.reportError;
    onNodeDragRef.current = controller?.onNodeDrag;
  }, [layout, movable, resizable, controller?.reportError, controller?.onNodeDrag]);

  const attach = useCallback(
    (element: HTMLDivElement | null): void => {
      activeGestureCleanupRef.current();
      detachRef.current();
      detachRef.current = () => undefined;
      if (element === null) {
        return;
      }

      store.registerDom(id, element);
      element.dataset.freeCanvasNodeId = id;

      const handleClick = (event: MouseEvent): void => {
        const ownerWindow = element.ownerDocument.defaultView;
        if (ownerWindow === null || event.button !== 0) {
          return;
        }
        const targetNode = event.composedPath().find(
          (target) => target instanceof ownerWindow.HTMLElement &&
            target.dataset.freeCanvasNodeId !== undefined,
        );
        if (targetNode === element) {
          store.selectNode(id);
        }
      };

      const handlePointerDown = (event: PointerEvent): void => {
        if (event.button !== 0) {
          return;
        }
        const ownerWindow = element.ownerDocument.defaultView;
        if (ownerWindow === null) {
          return;
        }
        const targetNode = event
          .composedPath()
          .find(
            (target) =>
              target instanceof ownerWindow.HTMLElement &&
              target.dataset.freeCanvasNodeId !== undefined,
          );
        if (targetNode !== element) {
          return;
        }

        const resizeDirection = findResizeDirection(event, ownerWindow);
        const capabilities = capabilitiesRef.current;
        if (
          (resizeDirection === null && !capabilities.movable) ||
          (resizeDirection !== null && !capabilities.resizable)
        ) {
          event.stopPropagation();
          store.selectNode(id);
          return;
        }
        if (event.pointerType !== "mouse" || resizeDirection !== null) {
          event.preventDefault();
        }
        event.stopPropagation();
        store.selectNode(id);

        // 外部命令可能刚更新 Store 而 React effect 尚未同步缓存；起点必须读取当前文档。
        const snapshot = store.getSnapshot();
        const startLayout = snapshot.nodes.get(id)?.layout ?? layoutRef.current;
        const startX = event.clientX;
        const startY = event.clientY;
        const startWidth = startLayout.width ?? element.offsetWidth;
        const startHeight = startLayout.height ?? element.offsetHeight;
        const parent = element.offsetParent ?? element.parentElement;
        const parentId = snapshot.nodes.get(id)?.parentId ?? EDITOR_ROOT_NODE_ID;
        const parentNode = snapshot.nodes.get(parentId);
        const parentDefaults = getMaterialMeta(parentNode?.componentName ?? "")?.defaultLayout;
        const parentBounds = parentId === EDITOR_ROOT_NODE_ID
          ? snapshot.page.canvas
          : {
              width: parentNode?.layout?.width ?? parentDefaults?.width,
              height: parentNode?.layout?.height ?? parentDefaults?.height,
            };
        const parentWidth = Math.min(
          parent?.clientWidth ?? Number.MAX_SAFE_INTEGER,
          parentBounds.width ?? Number.MAX_SAFE_INTEGER,
        );
        const parentHeight = Math.min(
          parent?.clientHeight ?? Number.MAX_SAFE_INTEGER,
          parentBounds.height ?? Number.MAX_SAFE_INTEGER,
        );
        const minimum = getNodeSizeLimits(element, ownerWindow);
        let animationFrame = 0;
        let changed = false;
        let pendingLayout: ComponentLayout | null = null;

        // 仅用 requestAnimationFrame 合并 DOM 预览，不在每个 move 事件中写文档或创建历史。
        const paint = (): void => {
          animationFrame = 0;
          if (pendingLayout === null) {
            return;
          }
          const nextLayout = pendingLayout;
          pendingLayout = null;
          layoutRef.current = nextLayout;
          element.style.left = `${nextLayout.x}px`;
          element.style.top = `${nextLayout.y}px`;
          if (nextLayout.width !== undefined) {
            element.style.width = `${nextLayout.width}px`;
          }
          if (nextLayout.height !== undefined) {
            element.style.height = `${nextLayout.height}px`;
          }
          if (resizeDirection === null && onNodeDragRef.current !== undefined) {
            // iframe 内的实际边界包含嵌套容器边框及滚动偏移，无需累加父布局。
            const bounds = element.getBoundingClientRect();
            onNodeDragRef.current({ nodeId: id, x: bounds.left, y: bounds.top, width: bounds.width, height: bounds.height });
          }
        };

        const queueLayout = (
          moveEvent: Event,
          clientX: number,
          clientY: number,
        ): void => {
          const deltaX = clientX - startX;
          const deltaY = clientY - startY;
          if (!changed && Math.hypot(deltaX, deltaY) < 3) {
            return;
          }
          changed = true;
          moveEvent.preventDefault();
          pendingLayout =
            resizeDirection === null
              ? {
                  ...startLayout,
                  x: clamp(
                    startLayout.x + deltaX,
                    0,
                    Math.floor(parentWidth - startWidth),
                  ),
                  y: clamp(
                    startLayout.y + deltaY,
                    0,
                    Math.floor(parentHeight - startHeight),
                  ),
                }
              : resizeLayout(
                  resizeDirection,
                  startLayout,
                  startWidth,
                  startHeight,
                  deltaX,
                  deltaY,
                  parentWidth,
                  parentHeight,
                  minimum,
                );
          if (animationFrame === 0) {
            animationFrame = ownerWindow.requestAnimationFrame(paint);
          }
        };

        // 未配置的宽高必须恢复为空样式，保留生产物料原有的内容自适应能力。
        const restore = (): void => {
          if (animationFrame !== 0) {
            ownerWindow.cancelAnimationFrame(animationFrame);
          }
          pendingLayout = startLayout;
          paint();
          element.style.width = startLayout.width === undefined ? "" : `${startLayout.width}px`;
          element.style.height = startLayout.height === undefined ? "" : `${startLayout.height}px`;
          onNodeDragRef.current?.(null);
          activeGestureCleanupRef.current = () => undefined;
        };

        const finish = (): void => {
          try {
            if (animationFrame !== 0) {
              ownerWindow.cancelAnimationFrame(animationFrame);
            }
            paint();
            if (changed) {
              store.setLayout(id, layoutRef.current);
            }
          } catch (cause: unknown) {
            restore();
            const message = cause instanceof Error ? cause.message : "未知错误";
            reportErrorRef.current?.(`布局修改失败：${message}`);
          } finally {
            onNodeDragRef.current?.(null);
            activeGestureCleanupRef.current = () => undefined;
          }
        };

        activeGestureCleanupRef.current();
        activeGestureCleanupRef.current = startCrossFrameGesture({
          cursor:
            resizeDirection === null
              ? "move"
              : RESIZE_CURSORS[resizeDirection],
          element,
          onCancel: restore,
          onFinish: finish,
          onMove: queueLayout,
          startEvent: event,
        });
      };

      element.addEventListener("pointerdown", handlePointerDown, true);
      // WebKit 在原生拖放后可能不派发 pointerdown，点击仍应完成选择。
      element.addEventListener("click", handleClick);
      detachRef.current = () => {
        activeGestureCleanupRef.current();
        delete element.dataset.freeCanvasNodeId;
        element.removeEventListener("pointerdown", handlePointerDown, true);
        element.removeEventListener("click", handleClick);
        store.registerDom(id, null);
      };
    },
    [id, store],
  );

  useEffect(
    () => () => {
      activeGestureCleanupRef.current();
      detachRef.current();
    },
    [],
  );

  const style: CSSProperties = {
    position: "absolute",
    left: layout.x,
    top: layout.y,
    zIndex: layout.zIndex ?? 0,
    ...(layout.width === undefined ? {} : { width: layout.width }),
    ...(layout.height === undefined ? {} : { height: layout.height }),
  };

  return (
    <div
      ref={attach}
      className={
        selected
          ? "free-canvas-node free-canvas-node--selected"
          : "free-canvas-node"
      }
      data-free-canvas-fixed-height={
        layout.height === undefined ? undefined : ""
      }
      style={style}
    >
      <div className="free-canvas-node__content" style={{ opacity: layout.opacity ?? 1 }}>
        {children}
      </div>
      {selected && resizable
        ? resizeDirections.map((direction) => (
            <span
              key={direction}
              aria-hidden="true"
              className="free-canvas-resize-handle"
              data-free-canvas-resize-handle={direction}
            />
          ))
        : null}
    </div>
  );
}
