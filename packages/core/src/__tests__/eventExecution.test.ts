import { describe, expect, it, vi } from "vitest";
import { executeEventSteps, guardEventCommands } from "../runtime/eventExecution";

describe("统一事件执行", (): void => {
  it("等待异步步骤完成后继续，并忽略普通函数的返回值", async (): Promise<void> => {
    const calls: number[] = [];
    await executeEventSteps([
      () => calls.push(1),
      async () => { await Promise.resolve(); calls.push(2); },
      () => calls.push(3),
    ], "button", "click");
    expect(calls).toEqual([1, 2, 3]);
  });

  it("异步错误保留原因及准确步骤编号，后续动作不执行", async (): Promise<void> => {
    const cause = new Error("请求失败");
    const after = vi.fn();
    await expect(executeEventSteps([() => {}, () => Promise.reject(cause), after], "save", "click"))
      .rejects.toMatchObject({ sourceId: "save", eventName: "click", stepIndex: 1, cause });
    expect(after).not.toHaveBeenCalled();
  });

  it("页面取消后停止序列，阻断旧函数捕获的组件和路由命令", async (): Promise<void> => {
    const controller = new AbortController();
    const update = vi.fn();
    const commands = guardEventCommands(Object.freeze({ update }), controller.signal);
    const pending = executeEventSteps([
      async () => { await Promise.resolve(); commands.update(); },
      update,
    ], "save", "click", controller.signal);
    controller.abort();
    await expect(pending).resolves.toBeUndefined();
    expect(update).not.toHaveBeenCalled();
    expect(() => commands.update()).toThrow("页面已离开");
  });

  it("命令包装保留实例方法接收者与动态 getter，禁止覆盖接口", (): void => {
    const state = { value: 1, get current(): number { return this.value; }, read(): number { return this.value; } };
    const commands = guardEventCommands(state, new AbortController().signal);
    state.value = 2;
    expect(commands.read()).toBe(2);
    expect(commands.current).toBe(2);
    expect(Reflect.set(commands, "read", () => 0)).toBe(false);
  });
});
