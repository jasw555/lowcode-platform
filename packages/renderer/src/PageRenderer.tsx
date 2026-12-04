import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ReactElement } from "react";
import {
  getEventSteps,
  findJsonValueIssue,
  pageSchemaSchema,
  safeValidatePageSchema,
} from "@low-code/core";
import type {
  ComponentSchema,
  PageSchema,
  PageSchemaValidationIssue,
} from "@low-code/core";

import {
  ComponentCommandRuntime,
  type ComponentCommandObservers,
} from "./componentCommandRuntime";
import {
  type MaterialRuntimeMetaRegistry,
  type MaterialRuntimeRegistry,
} from "./runtimeTypes";
import {
  defaultMaterialRuntimeMetaRegistry,
  defaultMaterialRuntimeRegistry,
  RenderNode,
} from "./RenderNode";
import { browserEventRuntime, RendererError } from "./eventRuntime";
import type { EventRuntime } from "./eventRuntime";

/** 运行态依赖通过注册表与事件宿主注入，不读取编辑器选择、拖拽或历史状态。 */
export interface PageRendererProps {
  readonly page: PageSchema;
  readonly registry?: MaterialRuntimeRegistry;
  readonly metaRegistry?: MaterialRuntimeMetaRegistry;
  readonly eventRuntime?: EventRuntime;
}

/**
 * 先完成 DSL 校验再构造命令运行态，防止无效输入在索引阶段产生不可定位的异常。
 * 命令仅更新本次页面挂载的覆盖值；源 DSL 保持设计值，供重新预览或切页后恢复。
 */
export function PageRenderer({
  page,
  registry = defaultMaterialRuntimeRegistry,
  metaRegistry = defaultMaterialRuntimeMetaRegistry,
  eventRuntime = browserEventRuntime,
}: PageRendererProps): ReactElement {
  const [error, setError] = useState<string | null>(null);
  const lifetime = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => controller.abort();
  }, [page]);
  const runtimePage = useMemo(
    () => validateRuntimePage(page, metaRegistry),
    [metaRegistry, page],
  );
  const observers = useMemo<ComponentCommandObservers>(
    () => ({
      ...(eventRuntime.setComponentLayout === undefined
        ? {}
        : { setComponentLayout: eventRuntime.setComponentLayout }),
      ...(eventRuntime.setComponentProps === undefined
        ? {}
        : { setComponentProps: eventRuntime.setComponentProps }),
      ...(eventRuntime.toggleComponentState === undefined
        ? {}
        : { toggleComponentState: eventRuntime.toggleComponentState }),
      ...(eventRuntime.invokeComponentMethod === undefined
        ? {}
        : { invokeComponentMethod: eventRuntime.invokeComponentMethod }),
    }),
    [
      eventRuntime.invokeComponentMethod,
      eventRuntime.setComponentLayout,
      eventRuntime.setComponentProps,
      eventRuntime.toggleComponentState,
    ],
  );
  const commandRuntime = useMemo(
    () => new ComponentCommandRuntime(runtimePage, metaRegistry, observers),
    [metaRegistry, observers, runtimePage],
  );
  const snapshot = useSyncExternalStore(
    commandRuntime.subscribe,
    commandRuntime.getSnapshot,
    commandRuntime.getSnapshot,
  );
  const pageEventRuntime = useMemo<EventRuntime>(
    () => ({
      ...eventRuntime,
      components: commandRuntime,
      getSignal: (): AbortSignal => {
        if (lifetime.current === null) throw new Error("页面事件尚未挂载");
        return lifetime.current.signal;
      },
      onError: (cause: Error): void => {
        setError(cause.message);
        eventRuntime.onError?.(cause);
      },
    }),
    [commandRuntime, eventRuntime],
  );

  return (
    <main
      data-low-code-page-id={runtimePage.id}
      style={{
        background: "#ffffff",
        height: runtimePage.canvas.height,
        isolation: "isolate",
        overflow: "hidden",
        position: "relative",
        width: runtimePage.canvas.width,
      }}
    >
      {error === null ? null : (
        <div role="alert" style={{ position: "relative", zIndex: 10_000, background: "#fff1f0", color: "#a8071a", padding: 12 }}>
          {error} <button type="button" onClick={() => setError(null)}>关闭错误</button>
        </div>
      )}
      {runtimePage.components.map((node) => (
        <RenderNode
          key={node.id}
          commandRuntime={commandRuntime}
          eventRuntime={pageEventRuntime}
          layoutOverrides={snapshot.layouts}
          metaRegistry={metaRegistry}
          node={node}
          propsOverrides={snapshot.props}
          registry={registry}
        />
      ))}
    </main>
  );
}

function validateRuntimePage(page: PageSchema, metaRegistry: MaterialRuntimeMetaRegistry): PageSchema {
  const validation = safeValidatePageSchema(page, metaRegistry);
  if (validation.success) return validation.data;

  const jsonIssue = findJsonValueIssue(page);
  if (jsonIssue !== null) {
    throw new RendererError("INVALID_PAGE_SCHEMA", `页面 DSL 无效：${jsonIssue.message}`);
  }
  const structuralResult = pageSchemaSchema.safeParse(page);
  if (!structuralResult.success) {
    throw new RendererError("INVALID_PAGE_SCHEMA", `页面 DSL 无效：${structuralResult.error.message}`);
  }
  assertEventTargetsExist(structuralResult.data);
  throw createValidationError(structuralResult.data, validation.issues);
}

function createValidationError(
  page: PageSchema,
  issues: readonly PageSchemaValidationIssue[],
): RendererError {
  const issue = issues[0];
  if (issue === undefined) {
    return new RendererError("INVALID_PAGE_SCHEMA", "页面 DSL 语义校验失败。");
  }
  const node = findIssueNode(page, issue.path);
  const eventName = readPathValueAfter(issue.path, "events");
  const context = {
    ...(node === undefined
      ? {}
      : { nodeId: node.id, componentName: node.componentName }),
    ...(eventName === undefined ? {} : { eventName }),
  };
  const code =
    issue.code === "unknown_material"
      ? "UNKNOWN_MATERIAL"
      : issue.code === "unknown_event"
        ? "UNKNOWN_EVENT"
        : issue.code === "invalid_props"
          ? "INVALID_MATERIAL_PROPS"
          : issue.code === "invalid_event_method"
            ? "INVALID_COMPONENT_METHOD"
            : issue.code === "invalid_event_props" ||
                issue.code === "invalid_event_target"
              ? "INVALID_EVENT_BINDING"
              : "INVALID_PAGE_SCHEMA";
  return new RendererError(code, `页面 DSL 语义校验失败：${issue.message}`, context);
}

function findIssueNode(
  page: PageSchema,
  path: readonly (number | string)[],
): ComponentSchema | undefined {
  let children = page.components;
  let node: ComponentSchema | undefined;
  for (let index = 0; index < path.length - 1; index += 1) {
    const segment = path[index];
    const childIndex = path[index + 1];
    if (
      (segment === "components" || segment === "children") &&
      typeof childIndex === "number"
    ) {
      node = children[childIndex];
      if (node === undefined) {
        return undefined;
      }
      children = node.children;
      index += 1;
    }
  }
  return node;
}

function readPathValueAfter(
  path: readonly (number | string)[],
  key: string,
): string | undefined {
  const index = path.lastIndexOf(key);
  const value = index < 0 ? undefined : path[index + 1];
  return typeof value === "string" ? value : undefined;
}

function createNodeIndex(page: PageSchema): ReadonlyMap<string, ComponentSchema> {
  const index = new Map<string, ComponentSchema>();
  const pending = [...page.components];
  while (pending.length > 0) {
    const node = pending.pop();
    if (node === undefined) {
      continue;
    }
    if (!index.has(node.id)) {
      index.set(node.id, node);
    }
    pending.push(...node.children);
  }
  return index;
}

function assertEventTargetsExist(page: PageSchema): void {
  const nodeIndex = createNodeIndex(page);
  const pending = [...page.components];
  while (pending.length > 0) {
    const node = pending.pop();
    if (node === undefined) {
      continue;
    }
    for (const binding of Object.values(node.events ?? {})) {
      for (const step of getEventSteps(binding)) {
        if (
          step.kind === "action" &&
          step.action !== "alert" &&
          step.action !== "navigatePage" &&
          !nodeIndex.has(step.args.targetId)
        ) {
          throw new RendererError(
            "INVALID_EVENT_BINDING",
            `联动事件引用了不存在的目标组件 ${step.args.targetId}。`,
            {
              nodeId: node.id,
              componentName: node.componentName,
              targetNodeId: step.args.targetId,
            },
          );
        }
      }
    }
    pending.push(...node.children);
  }
}
