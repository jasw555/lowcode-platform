/** 事件错误保留组件、事件及步骤编号，供预览与导出使用同一诊断格式。 */
export class EventExecutionError extends Error {
  public constructor(
    public readonly sourceId: string,
    public readonly eventName: string,
    public readonly stepIndex: number,
    cause: unknown,
  ) {
    const message = cause instanceof Error ? cause.message : String(cause);
    super(`组件 ${sourceId} · ${eventName} · 动作 ${stepIndex + 1}：${message}`, { cause });
    this.name = "EventExecutionError";
  }
}

export function assertEventActive(signal: AbortSignal): void {
  if (signal.aborted) throw new DOMException("页面已离开，事件已取消", "AbortError");
}

/** 事件捕获自己的 signal；异步回调不能操作已经卸载的页面或再次发起导航。 */
export function guardEventCommands<T extends object>(commands: T, signal: AbortSignal): T {
  return new Proxy({ ...commands }, {
    get(_target: T, property: string | symbol): unknown {
      const value: unknown = Reflect.get(commands, property);
      if (typeof value !== "function") return value;
      return (...args: readonly unknown[]): unknown => {
        assertEventActive(signal);
        const result: unknown = Reflect.apply(value, commands, args);
        return result;
      };
    },
    set(): boolean { return false; },
    defineProperty(): boolean { return false; },
    deleteProperty(): boolean { return false; },
  });
}

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return ((typeof value === "object" && value !== null) || typeof value === "function") &&
    typeof Reflect.get(value, "then") === "function";
}

/** 同步步骤立即执行；异步步骤完成后继续，失败或离开页面时停止后续动作。 */
export function executeEventSteps(
  steps: readonly (() => unknown)[],
  sourceId: string,
  eventName: string,
  signal?: AbortSignal,
): void | Promise<void> {
  const fail = (error: unknown, index: number): void => {
    if (signal?.aborted === true) return;
    throw new EventExecutionError(sourceId, eventName, index, error);
  };
  const run = (index: number): void | Promise<void> => {
    for (let current = index; current < steps.length; current += 1) {
      if (signal?.aborted === true) return;
      try {
        const result = steps[current]?.();
        if (isPromiseLike(result)) {
          return Promise.resolve(result).then(() => run(current + 1), (error: unknown) => fail(error, current));
        }
      } catch (error: unknown) {
        fail(error, current);
      }
    }
  };
  return run(0);
}
