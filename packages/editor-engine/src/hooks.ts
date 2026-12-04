import { useContext, useMemo, useSyncExternalStore } from "react";

import { EditorNodeContext, EditorStoreContext } from "./context";
import type { EditorSnapshot, EditorStore, NodeModel } from "./types";

/** 取得所属 EditorProvider 的操作入口；此 Hook 本身不订阅，适用于事件回调内提交修改。 */
export function useEditorStoreApi(): EditorStore {
  const store = useContext(EditorStoreContext);
  if (store === null) {
    throw new Error("编辑器 Hook 必须在 EditorProvider 内使用");
  }
  return store;
}

/** 订阅整个会话的已提交快照；需要跟随选择、历史状态或节点树变化的面板使用此入口。 */
export function useEditorSnapshot(): EditorSnapshot {
  const store = useEditorStoreApi();
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}

/**
 * 按 EditorNodeProvider 的 ID 订阅单个节点，其他节点和选择变化不会改变其稳定快照。
 * 删除通知可能先于组件卸载，因此保留固定退出快照，避免卸载阶段抛错或返回不稳定新对象。
 */
export function useEditorNode(): NodeModel {
  const store = useEditorStoreApi();
  const id = useContext(EditorNodeContext);
  if (id === null) {
    throw new Error("节点 Hook 必须在 EditorNodeProvider 内使用");
  }
  const getNode = useMemo((): (() => NodeModel) => {
    // 删除通知先于 React 卸载时，提供固定快照供剩余生命周期读取。
    const fallback: NodeModel = store.getSnapshot().nodes.get(id) ?? Object.freeze({
      id,
      componentName: "",
      displayName: "",
      parentId: null,
      childIds: Object.freeze([]),
      props: Object.freeze({}),
      events: Object.freeze({}),
      layout: null,
      dom: null,
      isDeletable: false,
    });
    return (): NodeModel => store.getSnapshot().nodes.get(id) ?? fallback;
  }, [store, id]);
  return useSyncExternalStore(store.subscribe, getNode, getNode);
}
