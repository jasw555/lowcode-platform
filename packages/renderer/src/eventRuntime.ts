import { createProjectRouter, executeEventSteps, guardEventCommands, eventBindingSchema, getEventSteps } from "@low-code/core";
import type {
  ComponentLayoutPatch,
  EventBinding,
  EventStep,
  JsonObject,
  JsonValue,
  LowCodeComponentCommands,
  LowCodeCustomEventHandler,
  LowCodeEventContext,
  LowCodeRouter,
  ToggleComponentStateActionArgs,
} from "@low-code/core";

export type RendererErrorCode =
  | "INVALID_PAGE_SCHEMA"
  | "UNKNOWN_MATERIAL"
  | "MISSING_MATERIAL_META"
  | "INVALID_MATERIAL_META"
  | "INVALID_MATERIAL_PROPS"
  | "UNKNOWN_EVENT"
  | "INVALID_EVENT_BINDING"
  | "INVALID_COMPONENT_METHOD"
  | "EVENT_RUNTIME_UNAVAILABLE";

export interface RendererErrorContext {
  readonly nodeId?: string;
  readonly targetNodeId?: string;
  readonly componentName?: string;
  readonly eventName?: string;
  readonly methodName?: string;
}

export class RendererError extends Error {
  public readonly code: RendererErrorCode;
  public readonly context: RendererErrorContext;

  public constructor(
    code: RendererErrorCode,
    message: string,
    context: RendererErrorContext = {},
  ) {
    super(message);
    this.name = "RendererError";
    this.code = code;
    this.context = context;
  }
}

export interface CustomCodeDescriptor {
  readonly source: string;
  readonly sourceId: string;
  readonly eventName: string;
}

/**
 * 自定义源码由宿主解析为函数；Renderer 自身不使用 eval/new Function。
 * 未提供解析器时在触发事件时报错；预览宿主负责原生模块加载，导出则使用静态函数。
 */
export type CustomCodeResolver = (
  descriptor: CustomCodeDescriptor,
) => LowCodeCustomEventHandler | undefined;

/** 可替换的宿主能力；组件写入与方法调用统一走命令上下文，不暴露设计态 Store。 */
export interface EventRuntime {
  readonly alert: (message: string) => void;
  readonly components?: LowCodeComponentCommands;
  readonly resolveCustomCode?: CustomCodeResolver;
  readonly router?: LowCodeRouter;
  readonly getSignal?: () => AbortSignal;
  readonly onError?: (error: Error) => void;
  readonly setComponentLayout?: (
    targetId: string,
    patch: ComponentLayoutPatch,
  ) => void;
  readonly invokeComponentMethod?: (
    targetId: string,
    method: string,
    args: readonly JsonValue[],
  ) => void;
  /** @deprecated 使用 components.setProps；该钩子仅用于宿主观测。 */
  readonly setComponentProps?: (
    targetId: string,
    props: JsonObject,
  ) => void;
  /** @deprecated 使用 components.toggleProp/toggleLayout；该钩子仅用于宿主观测。 */
  readonly toggleComponentState?: (
    args: ToggleComponentStateActionArgs,
  ) => void;
}

export type RuntimeEventHandler = (
  ...args: readonly unknown[]
) => unknown;

export const browserEventRuntime: EventRuntime = Object.freeze({
  alert(message: string): void {
    if (typeof globalThis.alert !== "function") {
      throw new RendererError(
        "EVENT_RUNTIME_UNAVAILABLE",
        "当前运行环境不支持 alert 事件。",
      );
    }

    globalThis.alert(message);
  },
});

function requireComponents(
  runtime: EventRuntime,
  context: RendererErrorContext,
  targetId?: string,
): LowCodeComponentCommands {
  if (runtime.components !== undefined) {
    return runtime.components;
  }
  throw new RendererError(
    "EVENT_RUNTIME_UNAVAILABLE",
    "当前运行环境没有提供组件命令上下文。",
    {
      ...context,
      ...(targetId === undefined ? {} : { targetNodeId: targetId }),
    },
  );
}

function createLowCodeContext(
  runtime: EventRuntime,
  context: RendererErrorContext,
): LowCodeEventContext {
  const signal = runtime.getSignal?.() ?? new AbortController().signal;
  return Object.freeze({
    sourceId: context.nodeId ?? "<unknown>",
    eventName: context.eventName ?? "<unknown>",
    components: guardEventCommands(requireComponents(runtime, context), signal),
    router: guardEventCommands(runtime.router ?? createProjectRouter([]), signal),
    signal,
  });
}

function executeStructuredStep(
  step: Exclude<EventStep, { readonly kind: "customCode" }>,
  runtime: EventRuntime,
  context: RendererErrorContext,
): void {
  if (step.action === "navigatePage") {
    if (runtime.router === undefined) throw new Error("当前运行环境没有提供页面路由");
    runtime.router.navigateTo(step.args.pageId, { replace: step.args.replace ?? false });
    return;
  }
  if (step.action === "alert") {
    runtime.alert(step.args.message);
    return;
  }

  if (step.action === "setComponentProps") {
    if (runtime.components === undefined && runtime.setComponentProps !== undefined) {
      runtime.setComponentProps(step.args.targetId, step.args.props);
      return;
    }
    requireComponents(runtime, context, step.args.targetId).setProps(
      step.args.targetId,
      step.args.props,
    );
    return;
  }

  if (step.action === "setComponentLayout") {
    requireComponents(runtime, context, step.args.targetId).setLayout(
      step.args.targetId,
      step.args.layout,
    );
    return;
  }

  if (step.action === "invokeComponentMethod") {
    requireComponents(runtime, context, step.args.targetId).invoke(
      step.args.targetId,
      step.args.method,
      step.args.arguments,
    );
    return;
  }

  if (runtime.components === undefined && runtime.toggleComponentState !== undefined) {
    runtime.toggleComponentState(step.args);
    return;
  }
  const components = requireComponents(runtime, context, step.args.targetId);
  if (step.args.source === "props") {
    components.toggleProp(
      step.args.targetId,
      step.args.property,
      step.args.value,
    );
  } else {
    components.toggleLayout(
      step.args.targetId,
      step.args.property,
      step.args.value,
    );
  }
}

function createCustomCodeHandler(
  step: Extract<EventStep, { readonly kind: "customCode" }>,
  runtime: EventRuntime,
  context: RendererErrorContext,
): RuntimeEventHandler {
  if (runtime.resolveCustomCode === undefined) {
    return (): never => { throw new Error("当前运行环境未启用自定义函数执行"); };
  }
  const sourceId = context.nodeId ?? "<unknown>";
  const eventName = context.eventName ?? "<unknown>";
  const handler = runtime.resolveCustomCode({
    source: step.source,
    sourceId,
    eventName,
  });
  if (handler === undefined) {
    return (): never => { throw new Error("自定义函数未能解析，请检查函数源码"); };
  }
  return (event: unknown): unknown =>
    handler(event, createLowCodeContext(runtime, context));
}

function createStepHandler(
  step: EventStep,
  runtime: EventRuntime,
  context: RendererErrorContext,
): RuntimeEventHandler {
  if (step.kind === "customCode") {
    return createCustomCodeHandler(step, runtime, context);
  }
  return (): void => executeStructuredStep(step, runtime, context);
}

/**
 * 将协议事件转换为可绑定处理器；所有写操作统一进入 components 命令层。
 * 同步步骤在当前事件内依次完成；遇到 Promise 后串行等待，拒绝或抛错会停止后续步骤。
 * 返回 Promise 的错误交给调用宿主处理，不把失败动作当作成功继续执行。
 */
export function createEventHandler(
  binding: unknown,
  runtime: EventRuntime = browserEventRuntime,
  context: RendererErrorContext = {},
): RuntimeEventHandler {
  const result = eventBindingSchema.safeParse(binding);

  if (!result.success) {
    throw new RendererError(
      "INVALID_EVENT_BINDING",
      `节点 ${context.nodeId ?? "<unknown>"} 的事件 ${context.eventName ?? "<unknown>"} 配置无效：${result.error.message}`,
      context,
    );
  }

  return createValidatedEventHandler(result.data, runtime, context);
}

function createValidatedEventHandler(
  binding: EventBinding,
  runtime: EventRuntime,
  context: RendererErrorContext,
): RuntimeEventHandler {
  const handlers = getEventSteps(binding).map((step) =>
    createStepHandler(step, runtime, context),
  );
  return (...args: readonly unknown[]): void | Promise<void> => {
    const report = (error: unknown): void => {
      if (runtime.onError === undefined) throw error;
      runtime.onError(error instanceof Error ? error : new Error(String(error)));
    };
    try {
      const pending = executeEventSteps(
        handlers.map((handler) => () => handler(...args)),
        context.nodeId ?? "<unknown>",
        context.eventName ?? "<unknown>",
        runtime.getSignal?.(),
      );
      return pending?.catch(report);
    } catch (error: unknown) {
      report(error);
    }
  };
}
