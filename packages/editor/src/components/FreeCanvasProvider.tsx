/**
 * 将编辑物料包的投放请求适配为文档 Store 命令。
 * 实际内容区与 DSL 父边界取交集，避免边框、minHeight 或尚未挂载的 DOM 放宽合法范围。
 */
import type { MaterialDefaultLayout } from "@low-code/core";
import { EDITOR_ROOT_NODE_ID, useEditorStoreApi } from "@low-code/editor-engine";
import {
  FreeCanvasControllerProvider,
  materialDefinitions,
  type CanvasNodeDragBounds,
  type FreeCanvasController,
  type MaterialDropRequest,
} from "@low-code/editor-materials";
import { getMaterialMeta } from "@low-code/materials";
import { useCallback, useMemo, useState, type ReactNode } from "react";

import { useEditorStore } from "../hooks/useEditorStore";
import { CanvasDragPreviewContext } from "../hooks/canvasDragPreviewContext";

export interface FreeCanvasProviderProps {
  readonly children: ReactNode;
}

/** 由物料元数据填充默认布局，只在校验成功后新增节点；失败集中反馈到编辑器错误区。 */
export function FreeCanvasProvider({
  children,
}: FreeCanvasProviderProps): React.JSX.Element {
  const store = useEditorStoreApi();
  const setError = useEditorStore((state) => state.setError);
  const [dragBounds, setDragBounds] = useState<CanvasNodeDragBounds | null>(null);

  const dropMaterial = useCallback(
    ({ componentName, parentId, x, y, availableWidth, availableHeight }: MaterialDropRequest): void => {
      try {
        const definition = materialDefinitions.find(
          ({ meta }) => meta.componentName === componentName,
        );
        if (definition === undefined) {
          throw new Error(`未注册物料 ${componentName}`);
        }
        const snapshot = store.getSnapshot();
        const parent = snapshot.nodes.get(parentId);
        if (parent === undefined) {
          throw new Error(`父节点 ${parentId} 不存在`);
        }
        const defaults: MaterialDefaultLayout = definition.meta.defaultLayout;
        // clientWidth/clientHeight 已是 iframe 内的逻辑尺寸，不再除以外层缩放比例。
        const parentDefaults = getMaterialMeta(parent.componentName)?.defaultLayout;
        const documentWidth = parentId === EDITOR_ROOT_NODE_ID ? snapshot.page.canvas.width : parent.layout?.width ?? parentDefaults?.width ?? Number.MAX_SAFE_INTEGER;
        const documentHeight = parentId === EDITOR_ROOT_NODE_ID ? snapshot.page.canvas.height : parent.layout?.height ?? parentDefaults?.height ?? Number.MAX_SAFE_INTEGER;
        const contentWidth = availableWidth ?? parent.dom?.clientWidth ?? documentWidth;
        const contentHeight = availableHeight ?? parent.dom?.clientHeight ?? documentHeight;
        const maxX = Math.floor(Math.max(0, Math.min(documentWidth, contentWidth) - (defaults.width ?? 0)));
        const maxY = Math.floor(Math.max(0, Math.min(documentHeight, contentHeight) - (defaults.height ?? 48)));
        store.addNode({
          componentName,
          parentId,
          layout: {
            mode: "absolute",
            ...defaults,
            x: Math.round(Math.min(Math.max(0, x), maxX)),
            y: Math.round(Math.min(Math.max(0, y), maxY)),
            zIndex: 0,
          },
        });
        setError(null);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : "未知错误";
        setError(`物料放置失败：${message}`);
      }
    },
    [store, setError],
  );

  const controller = useMemo<FreeCanvasController>(
    () => ({ dropMaterial, reportError: setError, onNodeDrag: setDragBounds }),
    [dropMaterial, setError],
  );

  return (
    <FreeCanvasControllerProvider value={controller}>
      <CanvasDragPreviewContext.Provider value={dragBounds}>
        {children}
      </CanvasDragPreviewContext.Provider>
    </FreeCanvasControllerProvider>
  );
}
