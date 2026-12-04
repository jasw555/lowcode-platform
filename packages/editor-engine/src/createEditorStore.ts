import {
  isJsonObject,
  validatePageSchema,
  type ComponentLayout,
  type ComponentSchema,
  type EventBinding,
  type MaterialMeta,
  type PageCanvas,
  type PageSchema,
} from "@low-code/core";

import {
  collectNodeIds,
  defaultNodeLayout,
  deleteComponents,
  findComponent,
  normalizePage,
  reconcilePage,
  updateComponent,
} from "./document";
import { createNodeModels } from "./snapshot";
import {
  EDITOR_ROOT_NODE_ID,
  type AddNodeOptions,
  type EditorSnapshot,
  type EditorStore,
  type MutationOptions,
} from "./types";

const HISTORY_LIMIT = 100;

interface HistoryMerge {
  readonly key: string;
  readonly timestamp: number;
  readonly throttleMs: number;
}

function mergeOptions(
  id: string,
  operation: string,
  options?: MutationOptions,
): HistoryMerge | null {
  if (options?.throttleMs === undefined || options.throttleMs <= 0) {
    return null;
  }
  return {
    key: `${id}:${operation}:${options.historyKey ?? "default"}`,
    timestamp: Date.now(),
    throttleMs: options.throttleMs,
  };
}

/**
 * 为单页创建独立编辑会话：所有节点写入先校验后发布，失败时保留原文档、选择和历史分支。
 * registry 应在会话期间保持不变；页面切换由宿主保存并切换 Store，不在此处混合多页历史。
 */
export function createEditorStore(
  initialPage: PageSchema,
  registry: Readonly<Record<string, MaterialMeta>>,
): EditorStore {
  let page = normalizePage(initialPage, registry);
  let selectedNodeId: string | null = null;
  let transactionDepth = 0;
  let lastMerge: HistoryMerge | null = null;
  const undoPages: ComponentSchema[][] = [];
  const redoPages: ComponentSchema[][] = [];
  const listeners = new Set<() => void>();
  const domRegistry = new Map<string, HTMLElement>();
  let snapshot: EditorSnapshot = Object.freeze({
    page,
    nodes: createNodeModels(page, registry, domRegistry),
    selectedNodeId,
    canUndo: false,
    canRedo: false,
  });

  const publish = (): void => {
    snapshot = Object.freeze({
      page,
      nodes: createNodeModels(page, registry, domRegistry, snapshot),
      selectedNodeId,
      canUndo: undoPages.length > 0,
      canRedo: redoPages.length > 0,
    });
    for (const id of domRegistry.keys()) {
      if (!snapshot.nodes.has(id)) {
        domRegistry.delete(id);
      }
    }
    // 固定本轮通知名单。直接遍历 Set 会把通知中重新订阅的回调再次执行，甚至无限循环。
    [...listeners].forEach((listener: () => void): void => {
      if (listeners.has(listener)) listener();
    });
  };

  const requireNode = (id: string): ComponentSchema => {
    const node = findComponent(page.components, id);
    if (node === undefined) {
      throw new Error(`节点 ${id} 不存在或不能执行该操作`);
    }
    return node;
  };

  const commit = (before: PageSchema, merge: HistoryMerge | null): void => {
    if (page === before) {
      return;
    }
    // 校验和引用复用必须先于历史栈写入，保证非法编辑不会清空重做分支或产生空历史。
    page = reconcilePage(before, validatePageSchema(page, registry));
    if (page.components !== before.components) {
      const canMerge =
        merge !== null &&
        lastMerge !== null &&
        merge.key === lastMerge.key &&
        merge.timestamp - lastMerge.timestamp <= merge.throttleMs;
      if (!canMerge) {
        undoPages.push(before.components);
        if (undoPages.length > HISTORY_LIMIT) {
          undoPages.shift();
        }
      }
      redoPages.length = 0;
      lastMerge = merge;
    } else if (page !== before) {
      lastMerge = null;
    }
    if (
      selectedNodeId !== null &&
      selectedNodeId !== EDITOR_ROOT_NODE_ID &&
      findComponent(page.components, selectedNodeId) === undefined
    ) {
      selectedNodeId = null;
    }
  };

  const apply = (callback: () => void, merge: HistoryMerge | null = null): void => {
    const before = page;
    const selectedBefore = selectedNodeId;
    const mergeBefore = lastMerge;
    const isOuter = transactionDepth === 0;
    transactionDepth += 1;
    try {
      callback();
      // 内层操作可以暂时违反父子布局约束，只有最外层事务结束时才校验完整文档并通知。
      if (isOuter) {
        commit(before, merge);
      }
    } catch (error: unknown) {
      // 每层都有自己的保存点：外层可以捕获内层失败后继续，但不会留下内层的选择或文档修改。
      page = before;
      selectedNodeId = selectedBefore;
      lastMerge = mergeBefore;
      throw error;
    } finally {
      transactionDepth -= 1;
    }
    if (isOuter && (page !== before || selectedBefore !== selectedNodeId)) {
      publish();
    }
  };

  const update = (
    id: string,
    updater: (node: ComponentSchema) => ComponentSchema,
  ): void => {
    requireNode(id);
    page = { ...page, components: updateComponent(page.components, id, updater) };
  };

  const travelHistory = (
    source: ComponentSchema[][],
    target: ComponentSchema[][],
  ): void => {
    if (transactionDepth > 0) {
      throw new Error("不能在文档事务中执行撤销或重做");
    }
    const components = source.at(-1);
    if (components === undefined) {
      return;
    }
    // 标题与画布大小不属于节点历史；恢复旧节点前须按当前画布重新校验，失败时不移动栈指针。
    const candidate = reconcilePage(
      page,
      validatePageSchema({ ...page, components }, registry),
    );
    target.push(page.components);
    source.pop();
    page = candidate;
    lastMerge = null;
    if (
      selectedNodeId !== null &&
      selectedNodeId !== EDITOR_ROOT_NODE_ID &&
      findComponent(page.components, selectedNodeId) === undefined
    ) {
      selectedNodeId = null;
    }
    publish();
  };

  const store: EditorStore = {
    getSnapshot: (): EditorSnapshot => snapshot,
    exportPage: (): PageSchema => structuredClone(page),
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return (): void => {
        listeners.delete(listener);
      };
    },
    addNode: (options: AddNodeOptions): string => {
      const id = `node-${globalThis.crypto.randomUUID()}`;
      apply((): void => {
        const material = registry[options.componentName];
        if (material === undefined) {
          throw new Error(`未注册物料 ${options.componentName}`);
        }
        const props = {
          ...structuredClone(material.defaultProps),
          ...structuredClone(options.props ?? {}),
        };
        if (!isJsonObject(props)) {
          throw new Error("组件属性必须是可序列化的 JSON 对象");
        }
        const node: ComponentSchema = {
          id,
          componentName: options.componentName,
          props,
          layout: structuredClone(options.layout ?? defaultNodeLayout(material)),
          children: [],
        };
        if (options.parentId === EDITOR_ROOT_NODE_ID) {
          page = { ...page, components: [...page.components, node] };
        } else {
          update(options.parentId, (parent: ComponentSchema): ComponentSchema => ({
            ...parent,
            children: [...parent.children, node],
          }));
        }
        if (options.select !== false) {
          selectedNodeId = id;
        }
      });
      return id;
    },
    deleteNode: (id: string): void => {
      apply((): void => {
        const node = requireNode(id);
        if (registry[node.componentName]?.editorBehaviors.deletable !== true) {
          throw new Error(`节点 ${id} 不允许删除`);
        }
        const removedIds = new Set<string>();
        collectNodeIds(node, removedIds);
        page = {
          ...page,
          components: deleteComponents(page.components, removedIds),
        };
        if (selectedNodeId !== null && removedIds.has(selectedNodeId)) {
          selectedNodeId = null;
        }
      });
    },
    setProps: (
      id: string,
      updater: (draft: Record<string, unknown>) => void,
      options?: MutationOptions,
    ): void => {
      apply((): void => {
        update(id, (node: ComponentSchema): ComponentSchema => {
          const draft: Record<string, unknown> = structuredClone(node.props);
          updater(draft);
          if (!isJsonObject(draft)) {
            throw new Error("组件属性必须是可序列化的 JSON 对象");
          }
          // updater 可能把外部对象写入草稿，提交时再复制一次以隔离调用方。
          return { ...node, props: structuredClone(draft) };
        });
      }, mergeOptions(id, "props", options));
    },
    setLayout: (id: string, layout: ComponentLayout, options?: MutationOptions): void => {
      apply((): void => {
        update(id, (node: ComponentSchema): ComponentSchema => ({
          ...node,
          layout: structuredClone(layout),
        }));
      }, mergeOptions(id, "layout", options));
    },
    setEvents: (
      id: string,
      events: Readonly<Record<string, EventBinding>>,
      options?: MutationOptions,
    ): void => {
      apply((): void => {
        update(id, (node: ComponentSchema): ComponentSchema => ({
          ...node,
          events: structuredClone(events),
        }));
      }, mergeOptions(id, "events", options));
    },
    selectNode: (id?: string): void => {
      apply((): void => {
        if (id !== undefined && id !== EDITOR_ROOT_NODE_ID) {
          requireNode(id);
        }
        if (selectedNodeId !== (id ?? null)) {
          lastMerge = null;
        }
        selectedNodeId = id ?? null;
      });
    },
    registerDom: (id: string, element: HTMLElement | null): void => {
      if (element === null) {
        domRegistry.delete(id);
      } else if (snapshot.nodes.has(id)) {
        domRegistry.set(id, element);
      }
    },
    setPageTitle: (title: string): void => {
      apply((): void => {
        page = { ...page, title };
      });
    },
    setCanvasSize: (canvas: PageCanvas): void => {
      apply((): void => {
        page = { ...page, canvas: { ...canvas } };
      });
    },
    undo: (): void => {
      travelHistory(undoPages, redoPages);
    },
    redo: (): void => {
      travelHistory(redoPages, undoPages);
    },
    transaction: (callback: () => void): void => {
      apply(callback);
    },
  };
  return Object.freeze(store);
}
