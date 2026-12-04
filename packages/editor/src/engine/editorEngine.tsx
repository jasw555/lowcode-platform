import {
  useEditorSnapshot,
  useEditorStoreApi,
  type EditorStore,
  type NodeModel,
} from "@low-code/editor-engine";
import { useMemo } from "react";

export type { NodeModel } from "@low-code/editor-engine";

export interface DocumentModel extends EditorStore {
  readonly nodes: ReadonlyMap<string, NodeModel>;
  readonly selectedNodeId: string | null;
  getNode(nodeId: string): NodeModel | undefined;
}

export interface History {
  readonly canRedo: boolean;
  readonly canUndo: boolean;
  redo(): void;
  undo(): void;
}

export interface EditorEngine {
  readonly document: DocumentModel;
  readonly history: History;
}

/**
 * 向面板提供内核的只读渲染快照与原始命令，不再维护第二份组件树。
 * getNode 在事件执行时读取实时快照，避免快速编辑中使用上一帧的属性或布局。
 */
export function useEditorEngine(): EditorEngine {
  const store = useEditorStoreApi();
  const snapshot = useEditorSnapshot();

  return useMemo<EditorEngine>(() => ({
    document: {
      ...store,
      nodes: snapshot.nodes,
      selectedNodeId: snapshot.selectedNodeId,
      getNode(nodeId: string): NodeModel | undefined {
        return store.getSnapshot().nodes.get(nodeId);
      },
    },
    history: {
      canRedo: snapshot.canRedo,
      canUndo: snapshot.canUndo,
      redo: store.redo,
      undo: store.undo,
    },
  }), [snapshot, store]);
}
