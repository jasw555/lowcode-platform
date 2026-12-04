import { createElement } from "react";
import type { CSSProperties, ReactElement } from "react";
import { materialMetaRegistry, prodRegistry } from "@low-code/materials/runtime";
import type {
  ComponentSchema,
  JsonObject,
  MaterialEventConfig,
} from "@low-code/core";
import type { ComponentCommandRuntime } from "./componentCommandRuntime";
import {
  browserEventRuntime,
  createEventHandler,
  RendererError,
} from "./eventRuntime";
import type { EventRuntime } from "./eventRuntime";
import type {
  ComponentLayoutOverrideRegistry,
  ComponentPropsOverrideRegistry,
  MaterialRuntimeMetaRegistry,
  MaterialRuntimeRegistry,
  RuntimeMaterialMeta,
} from "./runtimeTypes";

export const defaultMaterialRuntimeRegistry: MaterialRuntimeRegistry = prodRegistry;

export const defaultMaterialRuntimeMetaRegistry: MaterialRuntimeMetaRegistry =
  materialMetaRegistry;

export interface RenderNodeProps {
  readonly node: ComponentSchema;
  readonly registry?: MaterialRuntimeRegistry;
  readonly metaRegistry?: MaterialRuntimeMetaRegistry;
  readonly eventRuntime?: EventRuntime;
  readonly commandRuntime?: ComponentCommandRuntime;
  readonly propsOverrides?: ComponentPropsOverrideRegistry;
  readonly layoutOverrides?: ComponentLayoutOverrideRegistry;
}

export function RenderNode({
  node,
  registry = defaultMaterialRuntimeRegistry,
  metaRegistry = defaultMaterialRuntimeMetaRegistry,
  eventRuntime = browserEventRuntime,
  commandRuntime,
  propsOverrides,
  layoutOverrides,
}: RenderNodeProps): ReactElement {
  const Component = registry[node.componentName];

  if (Component === undefined) {
    throw new RendererError(
      "UNKNOWN_MATERIAL",
      `节点 ${node.id} 引用了未注册物料 ${node.componentName}。`,
      { nodeId: node.id, componentName: node.componentName },
    );
  }

  const meta = metaRegistry[node.componentName];

  if (meta === undefined) {
    throw new RendererError(
      "MISSING_MATERIAL_META",
      `物料 ${node.componentName} 缺少运行时 Meta。`,
      { nodeId: node.id, componentName: node.componentName },
    );
  }

  assertRuntimeMeta(meta, node);

  if (!meta.nestingRules.canHaveChildren && node.children.length > 0) {
    throw new RendererError(
      "INVALID_PAGE_SCHEMA",
      `叶子物料 ${node.componentName} 的节点 ${node.id} 不能包含子节点。`,
      { nodeId: node.id, componentName: node.componentName },
    );
  }

  const layout = layoutOverrides?.get(node.id) ?? node.layout;
  const parsedProps = parseMaterialProps(meta, node, propsOverrides?.get(node.id) ?? node.props);
  const componentProps = {
    ...parsedProps,
    // 明确高度时让原生交互区域填满设计边界，透明热区不会只剩按钮默认的 36px 高度。
    ...(layout?.height === undefined ? {} : { style: {
      ...(isRecord(parsedProps.style) ? parsedProps.style : {}), height: "100%",
    } }),
    ...createEventProps(meta.eventsConfig, node, eventRuntime),
    ...(commandRuntime === undefined
      ? {}
      : { ref: commandRuntime.getInstanceRef(node.id) }),
  };
  const children = node.children.map((child) =>
    createElement(RenderNode, {
      key: child.id,
      node: child,
      registry,
      metaRegistry,
      eventRuntime,
      ...(commandRuntime === undefined ? {} : { commandRuntime }),
      ...(propsOverrides === undefined ? {} : { propsOverrides }),
      ...(layoutOverrides === undefined ? {} : { layoutOverrides }),
    }),
  );

  const component = createElement(Component, componentProps, ...children);
  if (layout === undefined) {
    return component;
  }

  const style: CSSProperties = {
    position: "absolute",
    left: layout.x,
    top: layout.y,
    zIndex: layout.zIndex ?? 0,
    ...(layout.opacity === undefined ? {} : { opacity: layout.opacity }),
    ...(layout.width === undefined ? {} : { width: layout.width }),
    ...(layout.height === undefined ? {} : { height: layout.height }),
  };

  return createElement(
    "div",
    {
      "data-low-code-node-id": node.id,
      style,
    },
    component,
  );
}

function parseMaterialProps(
  meta: RuntimeMaterialMeta,
  node: ComponentSchema,
  props: JsonObject,
): Record<string, unknown> {
  const result = meta.propsSchema.safeParse(props);

  if (!isSafeParseResult(result)) {
    throw new RendererError(
      "INVALID_MATERIAL_META",
      `物料 ${node.componentName} 的 propsSchema 返回了无效结果。`,
      { nodeId: node.id, componentName: node.componentName },
    );
  }

  if (!result.success) {
    throw new RendererError(
      "INVALID_MATERIAL_PROPS",
      `节点 ${node.id} 的 ${node.componentName} 属性无效：${formatSchemaError(result.error)}`,
      { nodeId: node.id, componentName: node.componentName },
    );
  }

  if (!isRecord(result.data)) {
    throw new RendererError(
      "INVALID_MATERIAL_META",
      `物料 ${node.componentName} 的 propsSchema 必须输出普通对象。`,
      { nodeId: node.id, componentName: node.componentName },
    );
  }

  return result.data;
}

function createEventProps(
  configs: readonly MaterialEventConfig[],
  node: ComponentSchema,
  runtime: EventRuntime,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  const configByName = new Map(
    configs.map((config) => [config.eventName, config]),
  );

  for (const [eventName, binding] of Object.entries(node.events ?? {})) {
    const config = configByName.get(eventName);

    if (config === undefined) {
      throw new RendererError(
        "UNKNOWN_EVENT",
        `节点 ${node.id} 的物料 ${node.componentName} 不支持事件 ${eventName}。`,
        {
          nodeId: node.id,
          componentName: node.componentName,
          eventName,
        },
      );
    }

    result[config.propName] = createEventHandler(binding, runtime, {
      nodeId: node.id,
      componentName: node.componentName,
      eventName,
    });
  }

  return result;
}

function assertRuntimeMeta(
  meta: RuntimeMaterialMeta,
  node: ComponentSchema,
): void {
  if (
    !isRecord(meta) ||
    !isRecord(meta.propsSchema) ||
    typeof meta.propsSchema.safeParse !== "function" ||
    !Array.isArray(meta.eventsConfig) ||
    !isRecord(meta.nestingRules) ||
    typeof meta.nestingRules.canHaveChildren !== "boolean" ||
    !Array.isArray(meta.methods)
  ) {
    throw new RendererError(
      "INVALID_MATERIAL_META",
      `物料 ${node.componentName} 的运行时 Meta 无效。`,
      { nodeId: node.id, componentName: node.componentName },
    );
  }
}

interface SafeParseSuccess {
  readonly success: true;
  readonly data: unknown;
}

interface SafeParseFailure {
  readonly success: false;
  readonly error: unknown;
}

type SafeParseResult = SafeParseSuccess | SafeParseFailure;

function isSafeParseResult(value: unknown): value is SafeParseResult {
  return (
    isRecord(value) &&
    (value.success === true
      ? "data" in value
      : value.success === false && "error" in value)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatSchemaError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (isRecord(error) && typeof error.message === "string") {
    return error.message;
  }

  return String(error);
}
