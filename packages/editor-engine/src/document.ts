import {
  getEventSteps,
  validatePageSchema,
  type ComponentLayout,
  type ComponentSchema,
  type EventBinding,
  type EventStep,
  type MaterialMeta,
  type PageSchema,
} from "@low-code/core";

import { EDITOR_ROOT_NODE_ID } from "./types";

/** 深冻结已校验的无环 JSON 文档；冻结过的共享分支直接复用，避免每次编辑重新遍历整棵树。 */
export function freezeDocument<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.values(value).forEach((child: unknown): void => {
      freezeDocument(child);
    });
    Object.freeze(value);
  }
  return value;
}

export function findComponent(
  nodes: readonly ComponentSchema[],
  id: string,
): ComponentSchema | undefined {
  for (const node of nodes) {
    if (node.id === id) {
      return node;
    }
    const descendant = findComponent(node.children, id);
    if (descendant !== undefined) {
      return descendant;
    }
  }
  return undefined;
}

/** 仅复制通向目标节点的祖先路径；未变化的兄弟分支保留引用，支撑节点级订阅。 */
export function updateComponent(
  nodes: ComponentSchema[],
  id: string,
  updater: (node: ComponentSchema) => ComponentSchema,
): ComponentSchema[] {
  let changed = false;
  const result = nodes.map((node: ComponentSchema): ComponentSchema => {
    let next = node;
    if (node.id === id) {
      next = updater(node);
    } else {
      const children = updateComponent(node.children, id, updater);
      if (children !== node.children) {
        next = { ...node, children };
      }
    }
    changed ||= next !== node;
    return next;
  });
  return changed ? result : nodes;
}

function normalizeChildren(
  nodes: ComponentSchema[],
  registry: Readonly<Record<string, MaterialMeta>>,
  availableWidth: number,
  availableHeight?: number,
): ComponentSchema[] {
  let x = 24;
  let y = 24;
  let rowHeight = 0;
  return nodes.map((node: ComponentSchema): ComponentSchema => {
    if (node.id === EDITOR_ROOT_NODE_ID) {
      throw new Error("业务组件 ID 不能使用保留值 ROOT");
    }
    const material = registry[node.componentName];
    if (material === undefined) {
      throw new Error(`未注册物料 ${node.componentName}`);
    }
    let layout = node.layout;
    // 已有布局保持原值，只有旧协议中缺失布局的节点才参与自动排布。
    if (layout === undefined) {
      const width = Math.min(
        material.defaultLayout.width ?? 160,
        Math.max(1, availableWidth - 48),
      );
      const height = material.defaultLayout.height ?? 48;
      if (x > 24 && x + width > availableWidth - 24) {
        x = 24;
        y += rowHeight + 16;
        rowHeight = 0;
      }
      if (availableHeight !== undefined && y + height > availableHeight - 24) {
        throw new Error(
          `可用区域 ${availableWidth} × ${availableHeight} 无法容纳缺少 layout 的节点 ${node.id}`,
        );
      }
      layout = {
        mode: "absolute",
        x,
        y,
        zIndex: 0,
        ...material.defaultLayout,
        width,
      };
      x += width + 16;
      rowHeight = Math.max(rowHeight, height);
    }
    return {
      ...node,
      layout,
      children: normalizeChildren(
        node.children,
        registry,
        layout.width ?? material.defaultLayout.width ?? availableWidth,
        layout.height ?? material.defaultLayout.height,
      ),
    };
  });
}

/**
 * 导入单页时补齐旧节点缺失的布局，并校验补齐后的父子边界。
 * 已有布局保持原值；新布局按行排布且保留间距，不用迁移过程悄悄移动已设计的组件。
 */
export function normalizePage(
  page: PageSchema,
  registry: Readonly<Record<string, MaterialMeta>>,
): PageSchema {
  const validated = validatePageSchema(page, registry);
  const normalized = {
    ...validated,
    components: normalizeChildren(
      validated.components,
      registry,
      validated.canvas.width,
      validated.canvas.height,
    ),
  };
  return freezeDocument(structuredClone(validatePageSchema(normalized, registry)));
}

function reuseValue<T>(before: T, after: T): T {
  return JSON.stringify(before) === JSON.stringify(after) ? before : after;
}

function reconcileChildren(
  before: ComponentSchema[],
  after: ComponentSchema[],
): ComponentSchema[] {
  const previous = new Map(before.map(
    (node: ComponentSchema): [string, ComponentSchema] => [node.id, node],
  ));
  const result = after.map((node: ComponentSchema): ComponentSchema => {
    const old = previous.get(node.id);
    if (old === undefined) {
      return node;
    }
    const props = reuseValue(old.props, node.props);
    const events = reuseValue(old.events, node.events);
    const layout = reuseValue(old.layout, node.layout);
    const children = reconcileChildren(old.children, node.children);
    if (
      old.componentName === node.componentName &&
      props === old.props &&
      events === old.events &&
      layout === old.layout &&
      children === old.children
    ) {
      return old;
    }
    return {
      ...node,
      props,
      children,
      ...(events === undefined ? {} : { events }),
      ...(layout === undefined ? {} : { layout }),
    };
  });
  const unchanged = before.length === result.length && before.every(
    (node: ComponentSchema, index: number): boolean => node === result[index],
  );
  return unchanged ? before : result;
}

/** 复用校验后仍等值的属性、事件和节点；完全空操作返回旧页面，使快照和历史保持稳定。 */
export function reconcilePage(before: PageSchema, after: PageSchema): PageSchema {
  const components = reconcileChildren(before.components, after.components);
  const canvas = reuseValue(before.canvas, after.canvas);
  if (
    components === before.components &&
    canvas === before.canvas &&
    before.title === after.title
  ) {
    return before;
  }
  return freezeDocument({ ...after, components, canvas });
}

export function collectNodeIds(node: ComponentSchema, target: Set<string>): void {
  target.add(node.id);
  node.children.forEach((child: ComponentSchema): void => {
    collectNodeIds(child, target);
  });
}

function removeEventReferences(
  events: Readonly<Record<string, EventBinding>> | undefined,
  removedIds: ReadonlySet<string>,
): Readonly<Record<string, EventBinding>> | undefined {
  if (events === undefined) {
    return undefined;
  }
  let changed = false;
  const result: Record<string, EventBinding> = {};
  for (const [name, binding] of Object.entries(events)) {
    // 只清理协议中显式声明的 targetId；customCode 为不透明源码，不能用字符串替换猜测引用。
    const steps = getEventSteps(binding);
    const retained = steps.filter((step: EventStep): boolean => !(
      step.kind === "action" &&
      "targetId" in step.args &&
      removedIds.has(step.args.targetId)
    ));
    if (retained.length === steps.length) {
      result[name] = binding;
    } else {
      changed = true;
      if (retained.length > 0) {
        result[name] = { kind: "sequence", actions: retained };
      }
    }
  }
  return changed ? result : events;
}

/** 同次递归删除目标子树及其他节点的结构化事件引用，便于用一条历史完整撤销。 */
export function deleteComponents(
  nodes: ComponentSchema[],
  removedIds: ReadonlySet<string>,
): ComponentSchema[] {
  const result = nodes
    .filter((node: ComponentSchema): boolean => !removedIds.has(node.id))
    .map((node: ComponentSchema): ComponentSchema => {
      const children = deleteComponents(node.children, removedIds);
      const events = removeEventReferences(node.events, removedIds);
      if (children === node.children && events === node.events) {
        return node;
      }
      return { ...node, children, ...(events === undefined ? {} : { events }) };
    });
  const unchanged = result.length === nodes.length && result.every(
    (node: ComponentSchema, index: number): boolean => node === nodes[index],
  );
  return unchanged ? nodes : result;
}

export function defaultNodeLayout(material: MaterialMeta): ComponentLayout {
  return { mode: "absolute", x: 24, y: 24, zIndex: 0, ...material.defaultLayout };
}
