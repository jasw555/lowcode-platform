import { describe, expect, it, vi } from "vitest";
import type {
  ComponentLayout,
  LowCodeComponentCommands,
  LowCodeEventContext,
} from "@low-code/core";
import { EventExecutionError } from "@low-code/core";
import { createEventHandler, RendererError } from "../eventRuntime";

function createComponentCommands(
  overrides: Partial<LowCodeComponentCommands> = {},
): LowCodeComponentCommands {
  return {
    getLayout: vi.fn(
      (): Readonly<ComponentLayout> => ({
        mode: "absolute",
        x: 0,
        y: 0,
      }),
    ),
    getProps: vi.fn(() => ({})),
    invoke: vi.fn(),
    setLayout: vi.fn(),
    setProps: vi.fn(),
    toggleLayout: vi.fn(),
    toggleProp: vi.fn(),
    ...overrides,
  };
}

describe("createEventHandler", () => {
  it("执行结构化 alert action", () => {
    const alert = vi.fn();
    const handler = createEventHandler(
      {
        kind: "action",
        action: "alert",
        args: { message: "Hello" },
      },
      { alert },
    );

    handler();

    expect(alert).toHaveBeenCalledOnce();
    expect(alert).toHaveBeenCalledWith("Hello");
  });

  it("未接入函数解析器时明确报错，不再静默跳过", () => {
    const alert = vi.fn();
    const handler = createEventHandler(
      {
        kind: "customCode",
        source: "() => alert('不应执行')",
      },
      { alert },
    );

    expect(() => handler()).toThrow("未启用自定义函数执行");
    expect(alert).not.toHaveBeenCalled();
  });

  it("按顺序执行动作序列并向自定义函数注入受控上下文", async () => {
    const calls: string[] = [];
    const components = createComponentCommands({
      setProps: (targetId, patch): void => {
        calls.push(`set:${targetId}:${String(patch.text)}`);
      },
    });
    const resolveCustomCode = vi.fn(() =>
      async (
        _event: unknown,
        context: LowCodeEventContext,
      ): Promise<void> => {
        calls.push(`${context.sourceId}:${context.eventName}`);
        context.components.setProps("text-1", { text: "自定义函数" });
      },
    );
    const handler = createEventHandler(
      {
        kind: "sequence",
        actions: [
          {
            kind: "action",
            action: "setComponentProps",
            args: { targetId: "text-1", props: { text: "结构化动作" } },
          },
          { kind: "customCode", source: "(_event, ctx) => undefined" },
        ],
      },
      { alert: vi.fn(), components, resolveCustomCode },
      { nodeId: "button-1", eventName: "click" },
    );

    await handler({ type: "click" });

    expect(calls).toEqual([
      "set:text-1:结构化动作",
      "button-1:click",
      "set:text-1:自定义函数",
    ]);
    expect(resolveCustomCode).toHaveBeenCalledWith({
      eventName: "click",
      source: "(_event, ctx) => undefined",
      sourceId: "button-1",
    });
  });

  it("统一分发布局修改和组件方法调用", () => {
    const components = createComponentCommands();
    const handler = createEventHandler(
      {
        kind: "sequence",
        actions: [
          {
            kind: "action",
            action: "setComponentLayout",
            args: { targetId: "text-1", layout: { width: 320 } },
          },
          {
            kind: "action",
            action: "invokeComponentMethod",
            args: {
              targetId: "button-2",
              method: "focus",
              arguments: [],
            },
          },
        ],
      },
      { alert: vi.fn(), components },
    );

    void handler();

    expect(components.setLayout).toHaveBeenCalledWith("text-1", {
      width: 320,
    });
    expect(components.invoke).toHaveBeenCalledWith("button-2", "focus", []);
  });

  it("异步自定义步骤完成前不会执行后续动作", async () => {
    const deferred = Promise.withResolvers<void>();
    const alert = vi.fn();
    const handler = createEventHandler({
      kind: "sequence",
      actions: [
        { kind: "customCode", source: "async () => undefined" },
        { kind: "action", action: "alert", args: { message: "已完成" } },
      ],
    }, {
      alert,
      components: createComponentCommands(),
      resolveCustomCode: () => (): Promise<void> => deferred.promise,
    });
    const pending = handler();
    expect(alert).not.toHaveBeenCalled();
    deferred.resolve();
    await pending;
    expect(alert).toHaveBeenCalledWith("已完成");
  });

  it("异步自定义步骤拒绝时向宿主传播原错误并停止后续动作", async () => {
    const error = new Error("请求失败");
    const alert = vi.fn();
    const handler = createEventHandler({
      kind: "sequence",
      actions: [
        { kind: "customCode", source: "async () => undefined" },
        { kind: "action", action: "alert", args: { message: "不应执行" } },
      ],
    }, {
      alert,
      components: createComponentCommands(),
      resolveCustomCode: () => (): Promise<void> => Promise.reject(error),
    });
    await expect(handler()).rejects.toMatchObject({ cause: error, stepIndex: 0 });
    expect(alert).not.toHaveBeenCalled();
  });

  it("执行结构化组件属性联动 action", () => {
    const alert = vi.fn();
    const setComponentProps = vi.fn();
    const handler = createEventHandler(
      {
        kind: "action",
        action: "setComponentProps",
        args: {
          targetId: "text-1",
          props: { text: "联动后的文本" },
        },
      },
      { alert, setComponentProps },
    );

    handler();

    expect(setComponentProps).toHaveBeenCalledOnce();
    expect(setComponentProps).toHaveBeenCalledWith("text-1", {
      text: "联动后的文本",
    });
    expect(alert).not.toHaveBeenCalled();
  });

  it("执行结构化组件状态切换 action", () => {
    const toggleComponentState = vi.fn();
    const args = {
      targetId: "container-1",
      source: "props" as const,
      property: "backgroundColor",
      value: "#FF0000",
    };
    const handler = createEventHandler(
      {
        kind: "action",
        action: "toggleComponentState",
        args,
      },
      { alert: vi.fn(), toggleComponentState },
    );

    handler();

    expect(toggleComponentState).toHaveBeenCalledOnce();
    expect(toggleComponentState).toHaveBeenCalledWith(args);
  });

  it("在宿主未提供组件联动能力时给出明确错误", () => {
    const handler = createEventHandler(
      {
        kind: "action",
        action: "setComponentProps",
        args: { targetId: "text-1", props: { text: "新文本" } },
      },
      { alert: vi.fn() },
      { nodeId: "button-1", eventName: "click" },
    );

    expect(() => handler()).toThrowError(EventExecutionError);
    try {
      handler();
    } catch (error: unknown) {
      expect(error).toMatchObject({ cause: {
        code: "EVENT_RUNTIME_UNAVAILABLE",
        context: {
          nodeId: "button-1",
          eventName: "click",
          targetNodeId: "text-1",
        },
      } });
    }
  });

  it("在宿主未提供状态切换能力时给出明确错误", () => {
    const handler = createEventHandler(
      {
        kind: "action",
        action: "toggleComponentState",
        args: {
          targetId: "text-1",
          source: "layout",
          property: "zIndex",
          value: 8,
        },
      },
      { alert: vi.fn() },
      { nodeId: "button-1", eventName: "click" },
    );

    expect(() => handler()).toThrowError(EventExecutionError);
  });

  it("拒绝非法事件协议", () => {
    expect(() =>
      createEventHandler({ kind: "action", action: "unknown", args: {} }),
    ).toThrowError(RendererError);

    try {
      createEventHandler({ kind: "action", action: "unknown", args: {} });
    } catch (error: unknown) {
      expect(error).toMatchObject({ code: "INVALID_EVENT_BINDING" });
    }
  });
});
