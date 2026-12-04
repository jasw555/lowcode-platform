import { EventExecutionError, getEventSteps, type ComponentSchema, type LowCodeCustomEventHandler, type ProjectSchema } from "@low-code/core";
import type { CustomCodeResolver } from "@low-code/renderer";

interface FunctionModule {
  readonly default: LowCodeCustomEventHandler;
}

function isFunctionModule(value: unknown): value is FunctionModule {
  return typeof value === "object" && value !== null && "default" in value && typeof value.default === "function";
}

export interface PreviewCodeRuntime {
  readonly prepare: (project: ProjectSchema) => Promise<void>;
  readonly resolveCustomCode: CustomCodeResolver;
}

/** 在展示页面前加载函数，使首次点击仍同步接收到 React 事件的 currentTarget。 */
export function createPreviewCodeRuntime(): PreviewCodeRuntime {
  const cache = new Map<string, Promise<LowCodeCustomEventHandler>>();
  const handlers = new Map<string, LowCodeCustomEventHandler>();
  const load = (source: string): Promise<LowCodeCustomEventHandler> => {
    const existing = cache.get(source);
    if (existing !== undefined) return existing;
    const url = URL.createObjectURL(new Blob([`export default (${source}\n);`], { type: "text/javascript" }));
    const pending = import(/* @vite-ignore */ url).then((module: unknown) => {
      if (!isFunctionModule(module)) throw new Error("自定义事件必须是函数表达式或箭头函数");
      handlers.set(source, module.default);
      return module.default;
    }).finally(() => URL.revokeObjectURL(url));
    cache.set(source, pending);
    return pending;
  };
  return {
    resolveCustomCode: ({ source }) => handlers.get(source),
    async prepare(project: ProjectSchema): Promise<void> {
      const pending: Promise<unknown>[] = [];
      const visit = (node: ComponentSchema): void => {
        for (const [eventName, binding] of Object.entries(node.events ?? {})) {
          getEventSteps(binding).forEach((step, index) => {
            if (step.kind !== "customCode") return;
            pending.push(load(step.source).catch((cause: unknown): never => {
              throw new EventExecutionError(node.id, eventName, index, cause);
            }));
          });
        }
        node.children.forEach(visit);
      };
      project.pages.forEach(({ page }) => page.components.forEach(visit));
      await Promise.all(pending);
    },
  };
}
