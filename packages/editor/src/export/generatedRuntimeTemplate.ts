import projectRouterSource from "../../../core/src/runtime/projectRouter.ts?raw";
import eventExecutionSource from "../../../core/src/runtime/eventExecution.ts?raw";

/**
 * 独立工程使用的最小运行时，不依赖编辑器 Store、物料面板或 DSL 解释器。
 * 初始属性与事件在出码前已经校验；运行时命令再次校验 JSON、布局与方法参数，
 * 避免自定义代码绕过公共协议。物料各自的 propsSchema 不随源码打包。
 */
export const GENERATED_LOW_CODE_RUNTIME_SOURCE = `import {
  createElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefCallback,
  type ReactElement,
} from "react";

${projectRouterSource}
${eventExecutionSource}

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | JsonObject;

export interface JsonObject {
  readonly [key: string]: JsonValue;
}

export interface ComponentLayout {
  readonly mode: "absolute";
  readonly x: number;
  readonly y: number;
  readonly zIndex?: number;
  readonly opacity?: number;
  readonly width?: number;
  readonly height?: number;
}

export interface ComponentLayoutPatch {
  readonly x?: number;
  readonly y?: number;
  readonly zIndex?: number;
  readonly opacity?: number;
  readonly width?: number;
  readonly height?: number;
}

export type MaterialMethodParameterType =
  | "string"
  | "number"
  | "boolean"
  | "json";

export interface MaterialMethodParameter {
  readonly name: string;
  readonly label: string;
  readonly type: MaterialMethodParameterType;
  readonly required?: boolean;
}

export interface MaterialMethodConfig {
  readonly name: string;
  readonly label: string;
  readonly description: string;
  readonly parameters: readonly MaterialMethodParameter[];
  readonly returns: "void" | "json";
}

export interface RuntimeNodeState {
  readonly props: JsonObject;
  readonly layout?: ComponentLayout;
  readonly methods: readonly MaterialMethodConfig[];
}

export type RuntimeState = Readonly<Record<string, RuntimeNodeState>>;

export interface LowCodeComponentCommands {
  getProps(targetId: string): Readonly<JsonObject>;
  setProps(targetId: string, patch: JsonObject): void;
  toggleProp(targetId: string, property: string, value: JsonPrimitive): void;
  getLayout(targetId: string): Readonly<ComponentLayout>;
  setLayout(targetId: string, patch: ComponentLayoutPatch): void;
  toggleLayout(targetId: string, property: "zIndex", value: number): void;
  invoke(targetId: string, method: string, args: readonly JsonValue[]): unknown;
}

export interface LowCodeEventContext {
  readonly sourceId: string;
  readonly eventName: string;
  readonly components: LowCodeComponentCommands;
  readonly router: LowCodeRouter;
  readonly signal: AbortSignal;
}

export type CustomEventHandler = (
  event: unknown,
  context: LowCodeEventContext,
) => unknown;

export interface LowCodeRuntime {
  readonly runEvent: (context: LowCodeEventContext, steps: readonly (() => unknown)[]) => void | Promise<void>;
  readonly renderError: () => ReactElement | null;
  readonly components: LowCodeComponentCommands;
  readonly createEventContext: (
    sourceId: string,
    eventName: string,
  ) => LowCodeEventContext;
  readonly getProps: <TProps extends object>(targetId: string) => TProps;
  readonly getRef: <TInstance>(targetId: string) => RefCallback<TInstance>;
  readonly getStyle: (targetId: string) => CSSProperties;
  readonly getContentStyle: (targetId: string) => CSSProperties;
}

function isPlainObject(value: object): boolean {
  const prototype = Reflect.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isJsonValue(value: unknown, ancestors = new WeakSet<object>()): value is JsonValue {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value))
  ) {
    return true;
  }
  if (typeof value !== "object" || ancestors.has(value)) {
    return false;
  }
  if (!Array.isArray(value) && !isPlainObject(value)) {
    return false;
  }
  ancestors.add(value);
  try {
    // 用描述符读取数据，拒绝 getter、Symbol、隐藏属性与稀疏数组；不执行用户 getter。
    if (Array.isArray(value)) {
      for (let index = 0; index < value.length; index += 1) {
        const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
        if (descriptor === undefined || !("value" in descriptor) || !descriptor.enumerable ||
          !isJsonValue(descriptor.value, ancestors)) return false;
      }
      return Reflect.ownKeys(value).every((key) => key === "length" || (
        typeof key === "string" && /^(0|[1-9]\\d*)$/.test(key) && Number(key) < value.length
      ));
    }
    return Reflect.ownKeys(value).every((key) => {
      if (typeof key !== "string") return false;
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      return descriptor !== undefined && "value" in descriptor && descriptor.enumerable === true &&
        isJsonValue(descriptor.value, ancestors);
    });
  } finally {
    ancestors.delete(value);
  }
}

function isJsonObject(value: unknown): value is JsonObject {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    isJsonValue(value)
  );
}

function validateMethodArguments(
  method: MaterialMethodConfig,
  args: readonly unknown[],
): boolean {
  if (!Array.isArray(args) || !isJsonValue(args)) return false;
  const requiredCount = method.parameters.filter(
    (parameter) => parameter.required !== false,
  ).length;
  if (args.length < requiredCount || args.length > method.parameters.length) {
    return false;
  }
  return args.every((value, index) => {
    const parameter = method.parameters[index];
    if (parameter === undefined) {
      return false;
    }
    if (parameter.type === "json") {
      return isJsonValue(value);
    }
    if (parameter.type === "number") {
      return typeof value === "number" && Number.isFinite(value);
    }
    return typeof value === parameter.type;
  });
}

/** 与 core 的布局协议同步；出码运行时不引入 Zod。 */
function assertFiniteLayout(layout: ComponentLayout): void {
  const values = [layout.x, layout.y, layout.zIndex, layout.width, layout.height, layout.opacity];
  if (values.some((value) => value !== undefined && !Number.isFinite(value))) {
    throw new Error("组件布局必须使用有限数值");
  }
  if (layout.mode !== "absolute" || !Number.isFinite(layout.x) || !Number.isFinite(layout.y) ||
    layout.x < 0 || layout.x > 100_000 || layout.y < 0 || layout.y > 100_000 ||
    (layout.width ?? 1) <= 0 || (layout.width ?? 1) > 100_000 ||
    (layout.height ?? 1) <= 0 || (layout.height ?? 1) > 100_000 ||
    (layout.opacity ?? 1) < 0 || (layout.opacity ?? 1) > 1 ||
    !Number.isInteger(layout.zIndex ?? 0) || Math.abs(layout.zIndex ?? 0) > 9_999 ||
    Object.keys(layout).some((key) => !["mode", "x", "y", "zIndex", "width", "height", "opacity"].includes(key))) {
    throw new Error("组件布局超出合法范围");
  }
}

/**
 * 每次挂载建立独立运行态；切页卸载后丢弃覆盖值，再次进入恢复出码时的初始状态。
 * ref 保存命令的即时结果，保证同一事件中的后续步骤读取到前一步更新；state 触发渲染。
 */
export function useLowCodeRuntime(initialState: RuntimeState, routes: readonly ProjectRoute[] = []): LowCodeRuntime {
  const [router] = useState(() => createProjectRouter(routes));
  const [error, setError] = useState<string | null>(null);
  const lifetime = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => controller.abort();
  }, []);
  const initialStateRef = useRef(initialState);
  const stateRef = useRef(initialState);
  const instancesRef = useRef(new Map<string, unknown>());
  const instanceCallbacksRef = useRef(
    new Map<string, RefCallback<unknown>>(),
  );
  const [, setState] = useState(initialState);

  const readNode = useCallback((targetId: string): RuntimeNodeState => {
    const node = stateRef.current[targetId];
    if (!Object.hasOwn(stateRef.current, targetId) || node === undefined) {
      throw new Error("不存在的目标组件：" + targetId);
    }
    return node;
  }, []);

  const writeNode = useCallback(
    (targetId: string, node: RuntimeNodeState): void => {
      const nextState: RuntimeState = {
        ...stateRef.current,
        [targetId]: node,
      };
      stateRef.current = nextState;
      setState(nextState);
    },
    [],
  );

  const getProps = useCallback(
    (targetId: string): Readonly<JsonObject> => readNode(targetId).props,
    [readNode],
  );

  const setProps = useCallback(
    (targetId: string, patch: JsonObject): void => {
      if (!isJsonObject(patch)) {
        throw new Error("组件属性补丁必须是 JSON 对象");
      }
      const current = readNode(targetId);
      const props = { ...current.props, ...patch };
      if (!isJsonObject(props)) {
        throw new Error("组件属性更新结果不是 JSON 对象");
      }
      writeNode(targetId, { ...current, props });
    },
    [readNode, writeNode],
  );

  const toggleProp = useCallback(
    (targetId: string, property: string, value: JsonPrimitive): void => {
      const original = initialStateRef.current[targetId];
      const current = readNode(targetId);
      if (original === undefined || !Object.hasOwn(original.props, property)) {
        throw new Error("目标组件没有可切换属性：" + targetId + "." + property);
      }
      setProps(targetId, {
        [property]: Object.is(current.props[property], value)
          ? (original.props[property] ?? null)
          : value,
      });
    },
    [readNode, setProps],
  );

  const getLayout = useCallback(
    (targetId: string): Readonly<ComponentLayout> => {
      const layout = readNode(targetId).layout;
      if (layout === undefined) {
        throw new Error("目标组件没有布局：" + targetId);
      }
      return layout;
    },
    [readNode],
  );

  const setLayout = useCallback(
    (targetId: string, patch: ComponentLayoutPatch): void => {
      const current = readNode(targetId);
      const layout: ComponentLayout = { ...getLayout(targetId), ...patch };
      assertFiniteLayout(layout);
      writeNode(targetId, { ...current, layout: { ...layout, zIndex: layout.zIndex ?? 0 } });
    },
    [getLayout, readNode, writeNode],
  );

  const toggleLayout = useCallback(
    (targetId: string, property: "zIndex", value: number): void => {
      const original = initialStateRef.current[targetId]?.layout;
      if (original === undefined) {
        throw new Error("目标组件没有可切换布局：" + targetId);
      }
      const current = getLayout(targetId);
      setLayout(targetId, {
        [property]: current[property] === value ? (original[property] ?? 0) : value,
      });
    },
    [getLayout, setLayout],
  );

  const invoke = useCallback(
    (targetId: string, methodName: string, args: readonly JsonValue[]): unknown => {
      const node = readNode(targetId);
      const methodConfig = node.methods.find(
        (method) => method.name === methodName,
      );
      if (
        methodConfig === undefined ||
        !validateMethodArguments(methodConfig, args)
      ) {
        throw new Error("目标组件未声明方法：" + targetId + "." + methodName);
      }
      const instance = instancesRef.current.get(targetId);
      if (
        (typeof instance !== "object" || instance === null) &&
        typeof instance !== "function"
      ) {
        throw new Error("目标组件实例不可用：" + targetId);
      }
      const method: unknown = Reflect.get(instance, methodName);
      if (typeof method !== "function") {
        throw new Error("目标组件未实现方法：" + targetId + "." + methodName);
      }
      const result: unknown = Reflect.apply(method, instance, [...args]);
      if (methodConfig.returns === "json" && !isJsonValue(result)) {
        throw new Error("组件方法返回值不是 JSON：" + targetId + "." + methodName);
      }
      return result;
    },
    [readNode],
  );

  const components = useMemo<LowCodeComponentCommands>(
    () => ({
      getProps,
      setProps,
      toggleProp,
      getLayout,
      setLayout,
      toggleLayout,
      invoke,
    }),
    [getLayout, getProps, invoke, setLayout, setProps, toggleLayout, toggleProp],
  );

  const createEventContext = useCallback(
    (sourceId: string, eventName: string): LowCodeEventContext => {
      if (lifetime.current === null) throw new Error("页面事件尚未挂载");
      const signal = lifetime.current.signal;
      return Object.freeze({
        sourceId,
        eventName,
        components: guardEventCommands(components, signal),
        router: guardEventCommands(router, signal),
        signal,
      });
    },
    [components, router],
  );

  const runEvent = (context: LowCodeEventContext, steps: readonly (() => unknown)[]): void | Promise<void> => {
    const report = (cause: unknown): void => {
      if (!context.signal.aborted) setError(cause instanceof Error ? cause.message : String(cause));
    };
    try {
      return executeEventSteps(steps, context.sourceId, context.eventName, context.signal)?.catch(report);
    } catch (cause: unknown) {
      report(cause);
    }
  };

  const renderError = (): ReactElement | null => error === null ? null : createElement(
    "div",
    { role: "alert", style: { position: "relative", zIndex: 10000, padding: 12, color: "#a8071a", background: "#fff1f0" } },
    error,
    createElement("button", { type: "button", onClick: () => setError(null) }, "关闭错误"),
  );

  function getComponentProps<TProps extends object>(targetId: string): TProps {
    return components.getProps(targetId) as unknown as TProps;
  }

  function getRef<TInstance>(targetId: string): RefCallback<TInstance> {
    const existing = instanceCallbacksRef.current.get(targetId);
    if (existing !== undefined) {
      return existing as RefCallback<TInstance>;
    }
    const callback: RefCallback<unknown> = (instance) => {
      if (instance === null) {
        instancesRef.current.delete(targetId);
      } else {
        instancesRef.current.set(targetId, instance);
      }
    };
    instanceCallbacksRef.current.set(targetId, callback);
    return callback as RefCallback<TInstance>;
  }

  const getStyle = useCallback(
    (targetId: string): CSSProperties => {
      const layout = components.getLayout(targetId);
      return {
        position: "absolute",
        left: layout.x,
        top: layout.y,
        zIndex: layout.zIndex ?? 0,
        ...(layout.opacity === undefined ? {} : { opacity: layout.opacity }),
        ...(layout.width === undefined ? {} : { width: layout.width }),
        ...(layout.height === undefined ? {} : { height: layout.height }),
      };
    },
    [components],
  );

  const getContentStyle = (targetId: string): CSSProperties => {
    const node = readNode(targetId);
    const style = node.props.style;
    return {
      ...(typeof style === "object" && style !== null && !Array.isArray(style) ? style : {}),
      ...(node.layout?.height === undefined ? {} : { height: "100%" }),
    };
  };

  return {
    runEvent,
    renderError,
    components,
    createEventContext,
    getProps: getComponentProps,
    getRef,
    getStyle,
    getContentStyle,
  };
}
`;
