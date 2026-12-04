/**
 * 浏览器原生物料拖放协议与投放区注册。
 * 自定义 MIME 携带组件名，text/plain 前缀兼容受限浏览器；坐标采用投放区所在文档的逻辑像素。
 */
import { useCallback, useContext, useEffect, useRef } from "react";

import { FreeCanvasControllerContext } from "./freeCanvasTypes";

export const MATERIAL_DRAG_MIME = "application/x-low-code-material";
const MATERIAL_TEXT_PREFIX = "low-code-material:";

/** 同时写入自定义 MIME 和带前缀的文本后备格式，不把普通外部文本误识别为物料。 */
export function writeMaterialDragData(
  dataTransfer: DataTransfer,
  componentName: string,
): void {
  dataTransfer.effectAllowed = "copy";
  dataTransfer.setData(MATERIAL_DRAG_MIME, componentName);
  dataTransfer.setData("text/plain", `${MATERIAL_TEXT_PREFIX}${componentName}`);
}

function hasMaterialDragData(dataTransfer: DataTransfer): boolean {
  const types = Array.from(dataTransfer.types);
  return types.includes(MATERIAL_DRAG_MIME) || types.includes("text/plain");
}

function readMaterialDragData(dataTransfer: DataTransfer): string | null {
  if (!hasMaterialDragData(dataTransfer)) {
    return null;
  }
  const customValue = dataTransfer.getData(MATERIAL_DRAG_MIME).trim();
  if (customValue.length > 0) {
    return customValue;
  }
  const textValue = dataTransfer.getData("text/plain").trim();
  return textValue.startsWith(MATERIAL_TEXT_PREFIX)
    ? textValue.slice(MATERIAL_TEXT_PREFIX.length).trim() || null
    : null;
}

/** 用 callback ref 绑定投放节点；容器更换或卸载时对称移除原生监听，避免旧节点继续接收拖放。 */
export function useMaterialDropZone(
  parentId: string,
): (element: HTMLElement | null) => void {
  const controller = useContext(FreeCanvasControllerContext);
  const detachRef = useRef<() => void>(() => undefined);

  const attach = useCallback(
    (element: HTMLElement | null): void => {
      detachRef.current();
      detachRef.current = () => undefined;
      if (element === null || controller === null) {
        return;
      }

      element.dataset.freeCanvasDropZone = parentId;

      const handleDragOver = (event: DragEvent): void => {
        if (
          event.dataTransfer === null ||
          !hasMaterialDragData(event.dataTransfer)
        ) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = "copy";
      };

      const handleDrop = (event: DragEvent): void => {
        if (event.dataTransfer === null) {
          return;
        }
        const componentName = readMaterialDragData(event.dataTransfer);
        if (componentName === null) {
          return;
        }

        event.preventDefault();
        event.stopPropagation();
        // 原生 drop 已处于 iframe 内部坐标系，边框和滚动修正后就是该定位区的逻辑坐标。
        const bounds = element.getBoundingClientRect();
        controller.dropMaterial({
          componentName,
          parentId,
          availableWidth: element.clientWidth,
          availableHeight: element.clientHeight,
          x: Math.max(
            0,
            event.clientX - bounds.left + element.scrollLeft - element.clientLeft,
          ),
          y: Math.max(
            0,
            event.clientY - bounds.top + element.scrollTop - element.clientTop,
          ),
        });
      };

      element.addEventListener("dragover", handleDragOver);
      element.addEventListener("drop", handleDrop);
      detachRef.current = () => {
        delete element.dataset.freeCanvasDropZone;
        element.removeEventListener("dragover", handleDragOver);
        element.removeEventListener("drop", handleDrop);
      };
    },
    [controller, parentId],
  );

  useEffect(
    () => () => {
      detachRef.current();
    },
    [],
  );

  return attach;
}
