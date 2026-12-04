import {
  componentLayoutSchema,
  isJsonObject,
  isJsonValue,
  validateMaterialMethodArguments,
} from "@low-code/core";
import type {
  ComponentLayout,
  ComponentLayoutPatch,
  ComponentSchema,
  JsonObject,
  JsonPrimitive,
  JsonValue,
  LowCodeComponentCommands,
  PageSchema,
  ToggleComponentStateActionArgs,
} from "@low-code/core";

import { RendererError } from "./eventRuntime";
import type {
  ComponentLayoutOverrideRegistry,
  ComponentPropsOverrideRegistry,
  MaterialRuntimeMetaRegistry,
  RuntimeMaterialMeta,
} from "./runtimeTypes";

/** 宿主观测钩子，在命令成功提交后调用；不承担状态写入，避免重复执行联动。 */
export interface ComponentCommandObservers {
  readonly setComponentLayout?: (
    targetId: string,
    patch: ComponentLayoutPatch,
  ) => void;
  readonly setComponentProps?: (targetId: string, patch: JsonObject) => void;
  readonly toggleComponentState?: (
    args: ToggleComponentStateActionArgs,
  ) => void;
  readonly invokeComponentMethod?: (
    targetId: string,
    method: string,
    args: readonly JsonValue[],
  ) => void;
}

/** 不可变快照供 useSyncExternalStore 订阅；一次提交同时替换对象并递增版本。 */
export interface ComponentCommandSnapshot {
  readonly revision: number;
  readonly layouts: ComponentLayoutOverrideRegistry;
  readonly props: ComponentPropsOverrideRegistry;
}

type ComponentInstanceRef = (instance: unknown) => void;

function createNodeIndex(page: PageSchema): ReadonlyMap<string, ComponentSchema> {
  const index = new Map<string, ComponentSchema>();
  const pending = [...page.components];
  while (pending.length > 0) {
    const node = pending.pop();
    if (node === undefined) {
      continue;
    }
    if (index.has(node.id)) {
      throw new RendererError(
        "INVALID_PAGE_SCHEMA",
        `页面 DSL 包含重复节点 ID：${node.id}。`,
        { nodeId: node.id, componentName: node.componentName },
      );
    }
    index.set(node.id, node);
    pending.push(...node.children);
  }
  return index;
}

function isSafeParseResult(
  value: unknown,
): value is { readonly success: boolean; readonly data?: unknown } {
  return (
    typeof value === "object" &&
    value !== null &&
    "success" in value &&
    typeof value.success === "boolean"
  );
}

/**
 * 单页运行时的命令边界。节点索引保存设计值，Map 仅保存本次运行的属性/布局覆盖值，
 * 不写回 DSL 或编辑器历史；因此 toggle 可以恢复设计值，重新挂载也自然重置状态。
 * 实例 ref 与状态快照分开保存，方法只允许调用物料 Meta 明确声明且参数合法的成员。
 */
export class ComponentCommandRuntime implements LowCodeComponentCommands {
  private readonly listeners = new Set<() => void>();
  private readonly instances = new Map<string, unknown>();
  private readonly instanceRefs = new Map<string, ComponentInstanceRef>();
  private readonly nodeIndex: ReadonlyMap<string, ComponentSchema>;
  private snapshot: ComponentCommandSnapshot = {
    revision: 0,
    layouts: new Map(),
    props: new Map(),
  };

  public constructor(
    page: PageSchema,
    private readonly metaRegistry: MaterialRuntimeMetaRegistry,
    private readonly observers: ComponentCommandObservers = {},
  ) {
    this.nodeIndex = createNodeIndex(page);
  }

  public readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  public readonly getSnapshot = (): ComponentCommandSnapshot => this.snapshot;

  public getProps(targetId: string): Readonly<JsonObject> {
    const target = this.requireNode(targetId);
    return this.snapshot.props.get(targetId) ?? target.props;
  }

  public setProps(targetId: string, patch: JsonObject): void {
    this.updateProps(targetId, patch);
    this.observers.setComponentProps?.(targetId, patch);
  }

  private updateProps(targetId: string, patch: JsonObject): void {
    const target = this.requireNode(targetId);
    const meta = this.requireMeta(target);
    if (!isJsonObject(patch)) {
      throw new RendererError(
        "INVALID_EVENT_BINDING",
        `组件 ${targetId} 的属性补丁必须是严格 JSON 对象。`,
        { nodeId: targetId, componentName: target.componentName },
      );
    }
    const result = meta.propsSchema.safeParse({
      ...this.getProps(targetId),
      ...patch,
    });
    if (!isSafeParseResult(result) || !result.success || !isJsonObject(result.data)) {
      throw new RendererError(
        "INVALID_EVENT_BINDING",
        `组件命令为目标组件 ${targetId} 生成了非法属性。`,
        { nodeId: targetId, componentName: target.componentName },
      );
    }

    const props = new Map(this.snapshot.props);
    props.set(targetId, result.data);
    this.commit({ props });
  }

  public toggleProp(
    targetId: string,
    property: string,
    value: JsonPrimitive,
  ): void {
    const target = this.requireNode(targetId);
    const originalValue = target.props[property];
    if (!Object.hasOwn(target.props, property) || originalValue === undefined) {
      throw new RendererError(
        "INVALID_EVENT_BINDING",
        `组件命令引用了目标组件 ${targetId} 的无效属性 ${property}。`,
        { nodeId: targetId, componentName: target.componentName },
      );
    }
    const currentValue = this.getProps(targetId)[property];
    this.updateProps(targetId, {
      [property]: Object.is(currentValue, value) ? originalValue : value,
    });
    this.observers.toggleComponentState?.({
      targetId,
      source: "props",
      property,
      value,
    });
  }

  public getLayout(targetId: string): Readonly<ComponentLayout> {
    const target = this.requireNode(targetId);
    const layout = this.snapshot.layouts.get(targetId) ?? target.layout;
    if (layout === undefined) {
      throw new RendererError(
        "INVALID_EVENT_BINDING",
        `组件 ${targetId} 没有可修改的布局。`,
        { nodeId: targetId, componentName: target.componentName },
      );
    }
    return layout;
  }

  public setLayout(targetId: string, patch: ComponentLayoutPatch): void {
    this.updateLayout(targetId, patch);
    this.observers.setComponentLayout?.(targetId, patch);
  }

  private updateLayout(targetId: string, patch: ComponentLayoutPatch): void {
    const target = this.requireNode(targetId);
    const result = componentLayoutSchema.safeParse({
      ...this.getLayout(targetId),
      ...patch,
    });
    if (!result.success) {
      throw new RendererError(
        "INVALID_EVENT_BINDING",
        `组件命令为目标组件 ${targetId} 生成了非法布局。`,
        { nodeId: targetId, componentName: target.componentName },
      );
    }
    const layouts = new Map(this.snapshot.layouts);
    layouts.set(targetId, result.data);
    this.commit({ layouts });
  }

  public toggleLayout(
    targetId: string,
    property: "zIndex",
    value: number,
  ): void {
    const target = this.requireNode(targetId);
    const originalLayout = target.layout;
    if (originalLayout === undefined) {
      this.getLayout(targetId);
      return;
    }
    const currentLayout = this.getLayout(targetId);
    this.updateLayout(targetId, {
      [property]:
        currentLayout[property] === value
          ? (originalLayout[property] ?? 0)
          : value,
    });
    this.observers.toggleComponentState?.({
      targetId,
      source: "layout",
      property,
      value,
    });
  }

  /** 先校验方法声明与参数，再以真实实例为 this 调用；json 返回值也需通过序列化校验。 */
  public invoke(
    targetId: string,
    methodName: string,
    args: readonly JsonValue[],
  ): unknown {
    const target = this.requireNode(targetId);
    const meta = this.requireMeta(target);
    const methodConfig = meta.methods.find((method) => method.name === methodName);
    if (
      methodConfig === undefined ||
      !validateMaterialMethodArguments(methodConfig, args)
    ) {
      throw new RendererError(
        "INVALID_COMPONENT_METHOD",
        `组件 ${targetId} 未声明方法 ${methodName}，或调用参数不合法。`,
        {
          nodeId: targetId,
          componentName: target.componentName,
          methodName,
        },
      );
    }

    const instance = this.instances.get(targetId);
    if (
      (typeof instance !== "object" || instance === null) &&
      typeof instance !== "function"
    ) {
      throw new RendererError(
        "EVENT_RUNTIME_UNAVAILABLE",
        `组件 ${targetId} 尚未提供可调用实例。`,
        { nodeId: targetId, componentName: target.componentName, methodName },
      );
    }
    const method: unknown = Reflect.get(instance, methodName);
    if (typeof method !== "function") {
      throw new RendererError(
        "INVALID_COMPONENT_METHOD",
        `组件 ${targetId} 没有实现已声明方法 ${methodName}。`,
        { nodeId: targetId, componentName: target.componentName, methodName },
      );
    }

    const result: unknown = Reflect.apply(method, instance, [...args]);
    if (methodConfig.returns === "json" && !isJsonValue(result)) {
      throw new RendererError(
        "INVALID_COMPONENT_METHOD",
        `组件 ${targetId} 的方法 ${methodName} 返回值不是 JSON。`,
        { nodeId: targetId, componentName: target.componentName, methodName },
      );
    }
    this.observers.invokeComponentMethod?.(targetId, methodName, args);
    return result;
  }

  /** 每个节点复用稳定 ref，避免普通重渲染引发卸载/重绑；null 表示实例已离开当前页。 */
  public getInstanceRef(targetId: string): ComponentInstanceRef {
    const existing = this.instanceRefs.get(targetId);
    if (existing !== undefined) {
      return existing;
    }
    const ref: ComponentInstanceRef = (instance) => {
      if (instance === null || instance === undefined) {
        this.instances.delete(targetId);
      } else {
        this.instances.set(targetId, instance);
      }
    };
    this.instanceRefs.set(targetId, ref);
    return ref;
  }

  private requireNode(targetId: string): ComponentSchema {
    const target = this.nodeIndex.get(targetId);
    if (target === undefined) {
      throw new RendererError(
        "INVALID_EVENT_BINDING",
        `组件命令引用了不存在的目标组件 ${targetId}。`,
        { targetNodeId: targetId },
      );
    }
    return target;
  }

  private requireMeta(target: ComponentSchema): RuntimeMaterialMeta {
    const meta = this.metaRegistry[target.componentName];
    if (meta === undefined) {
      throw new RendererError(
        "MISSING_MATERIAL_META",
        `目标物料 ${target.componentName} 缺少运行时 Meta。`,
        { nodeId: target.id, componentName: target.componentName },
      );
    }
    return meta;
  }

  private commit(
    patch: Partial<Pick<ComponentCommandSnapshot, "layouts" | "props">>,
  ): void {
    this.snapshot = {
      revision: this.snapshot.revision + 1,
      layouts: patch.layouts ?? this.snapshot.layouts,
      props: patch.props ?? this.snapshot.props,
    };
    this.listeners.forEach((listener) => listener());
  }
}
