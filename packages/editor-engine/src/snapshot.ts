import type { ComponentSchema, MaterialMeta, PageSchema } from "@low-code/core";

import { EDITOR_ROOT_NODE_ID, type EditorSnapshot, type NodeModel } from "./types";

const EMPTY_PROPS = Object.freeze({});
const EMPTY_EVENTS = Object.freeze({});

/**
 * 从不可变文档生成节点索引，并复用字段未变的 NodeModel，避免选择变化触发全部物料重渲染。
 * DOM 是会话级实时引用，不写入 DSL 或历史，也不因 ref 挂载/卸载而创建文档快照。
 */
export function createNodeModels(
  page: PageSchema,
  registry: Readonly<Record<string, MaterialMeta>>,
  domRegistry: ReadonlyMap<string, HTMLElement>,
  previous?: EditorSnapshot,
): ReadonlyMap<string, NodeModel> {
  const nodes = new Map<string, NodeModel>();
  const register = (node: Omit<NodeModel, "dom">): void => {
    const old = previous?.nodes.get(node.id);
    if (
      old !== undefined &&
      old.componentName === node.componentName &&
      old.parentId === node.parentId &&
      old.props === node.props &&
      old.events === node.events &&
      old.layout === node.layout &&
      old.childIds.length === node.childIds.length &&
      old.childIds.every((id: string, index: number): boolean => id === node.childIds[index])
    ) {
      nodes.set(node.id, old);
      return;
    }
    nodes.set(node.id, Object.freeze({
      ...node,
      childIds: Object.freeze([...node.childIds]),
      // 用 getter 读取注册表，已被复用的节点对象也能取得最新实例或卸载后的 null。
      get dom(): HTMLElement | null {
        return domRegistry.get(node.id) ?? null;
      },
    }));
  };
  const visit = (node: ComponentSchema, parentId: string): void => {
    const material = registry[node.componentName];
    if (material === undefined) {
      throw new Error(`未注册物料 ${node.componentName}`);
    }
    register({
      id: node.id,
      componentName: node.componentName,
      displayName: material.title,
      parentId,
      childIds: node.children.map((child: ComponentSchema): string => child.id),
      props: node.props,
      events: node.events ?? EMPTY_EVENTS,
      layout: node.layout ?? null,
      isDeletable: material.editorBehaviors.deletable,
    });
    node.children.forEach((child: ComponentSchema): void => {
      visit(child, node.id);
    });
  };
  register({
    id: EDITOR_ROOT_NODE_ID,
    componentName: "CanvasRoot",
    displayName: "页面画布",
    parentId: null,
    childIds: page.components.map((node: ComponentSchema): string => node.id),
    props: EMPTY_PROPS,
    events: EMPTY_EVENTS,
    layout: null,
    isDeletable: false,
  });
  page.components.forEach((node: ComponentSchema): void => {
    visit(node, EDITOR_ROOT_NODE_ID);
  });
  return nodes;
}
