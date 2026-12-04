/**
 * 注册 iframe 内的根画布 DOM，同时为最外层物料提供投放区。
 * 空白点击清除选择；子物料的冒泡点击不能清除其自身选择。
 */
import {
  EDITOR_ROOT_NODE_ID,
  useEditorStoreApi,
} from "@low-code/editor-engine";
import { useMaterialDropZone } from "@low-code/editor-materials";
import { useCallback, type ReactNode } from "react";

export interface CanvasRootProps {
  readonly children?: ReactNode;
}

export function CanvasRoot({ children }: CanvasRootProps): React.JSX.Element {
  const store = useEditorStoreApi();
  const attachDropZone = useMaterialDropZone(EDITOR_ROOT_NODE_ID);
  const attach = useCallback(
    (element: HTMLElement | null): void => {
      store.registerDom(EDITOR_ROOT_NODE_ID, element);
      attachDropZone(element);
    },
    [attachDropZone, store],
  );

  return (
    <main
      ref={attach}
      className="editor-canvas-root"
      data-testid="canvas-root"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) store.selectNode();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) store.selectNode();
      }}
    >
      {children}
    </main>
  );
}
