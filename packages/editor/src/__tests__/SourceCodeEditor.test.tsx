import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

import { SourceCodeEditor } from "../components/SourceCodeEditor";

interface MockModel {
  dispose: Mock<() => void>;
  getValue: () => string;
  setValue: Mock<(source: string) => void>;
  updateOptions: Mock<() => void>;
}

interface MockEditor {
  dispose: Mock<() => void>;
  getModel: () => MockModel;
  saveViewState: Mock<() => null>;
  restoreViewState: Mock<() => void>;
  updateOptions: Mock<() => void>;
}

const runtime = vi.hoisted(() => ({
  createModel: vi.fn<(source: string, language: string) => MockModel>(),
  create: vi.fn<(container: HTMLElement, options: { model: MockModel }) => MockEditor>(),
}));

vi.mock("../components/sourceEditorRuntime", () => ({ editor: runtime }));

beforeEach((): void => {
  runtime.createModel.mockImplementation((source: string): MockModel => {
    let value = source;
    return {
      dispose: vi.fn<() => void>(),
      getValue: (): string => value,
      setValue: vi.fn<(source: string) => void>((nextSource: string): void => { value = nextSource; }),
      updateOptions: vi.fn<() => void>(),
    };
  });
  runtime.create.mockImplementation((_container: HTMLElement, options: { model: MockModel }): MockEditor => ({
    dispose: vi.fn<() => void>(),
    getModel: (): MockModel => options.model,
    saveViewState: vi.fn<() => null>(() => null),
    restoreViewState: vi.fn<() => void>(),
    updateOptions: vi.fn<() => void>(),
  }));
});

afterEach((): void => {
  cleanup();
  vi.clearAllMocks();
});

function sessionAt(index: number): { model: MockModel; instance: MockEditor } {
  const model = runtime.createModel.mock.results[index]?.value;
  const instance = runtime.create.mock.results[index]?.value;
  if (model === undefined || instance === undefined) {
    throw new Error(`缺少第 ${index + 1} 个源码编辑器实例`);
  }
  return { model, instance };
}

describe("源码编辑器生命周期", (): void => {
  it("重复应用同一份模板可覆盖本地编辑，普通重渲染保留当前输入", async (): Promise<void> => {
    const template = '(event, ctx) => ctx.router.navigateTo("details")';
    const onWordWrapChange = vi.fn<(wordWrap: boolean) => void>();
    const view = render(<SourceCodeEditor language="javascript" source={template} sourceRevision={0} readOnly={false} wordWrap onWordWrapChange={onWordWrapChange} />);
    await waitFor((): void => { expect(runtime.create).toHaveBeenCalledTimes(1); });
    const { model } = sessionAt(0);
    model.setValue("() => { /* 用户尚未完成的输入 */");
    view.rerender(<SourceCodeEditor language="javascript" source={template} sourceRevision={0} readOnly={false} wordWrap={false} onWordWrapChange={onWordWrapChange} />);
    expect(model.getValue()).toContain("用户尚未完成的输入");

    view.rerender(<SourceCodeEditor language="javascript" source={template} sourceRevision={1} readOnly={false} wordWrap={false} onWordWrapChange={onWordWrapChange} />);
    expect(model.getValue()).toBe(template);
    expect(runtime.create).toHaveBeenCalledTimes(1);
  });

  it("源码更新复用现有编辑器和模型，并反映最新画布内容", async (): Promise<void> => {
    const onWordWrapChange = vi.fn<(wordWrap: boolean) => void>();
    const view = render(<SourceCodeEditor language="typescript" source="const title = '初始';" wordWrap onWordWrapChange={onWordWrapChange} />);
    await waitFor((): void => { expect(runtime.create).toHaveBeenCalledTimes(1); });
    const { model, instance } = sessionAt(0);
    expect(model.getValue()).toBe("const title = '初始';");

    view.rerender(<SourceCodeEditor language="typescript" source="const title = '已更新';" wordWrap onWordWrapChange={onWordWrapChange} />);
    expect(model.getValue()).toBe("const title = '已更新';");
    expect(runtime.create).toHaveBeenCalledTimes(1);
    expect(runtime.createModel).toHaveBeenCalledTimes(1);
    expect(instance.dispose).not.toHaveBeenCalled();
    expect(model.dispose).not.toHaveBeenCalled();
  });

  it("切换源码语言时释放旧资源，卸载时释放当前编辑器和模型", async (): Promise<void> => {
    const onWordWrapChange = vi.fn<(wordWrap: boolean) => void>();
    const view = render(<SourceCodeEditor language="typescript" source="export function App() {}" wordWrap onWordWrapChange={onWordWrapChange} />);
    await waitFor((): void => { expect(runtime.create).toHaveBeenCalledTimes(1); });
    const previous = sessionAt(0);
    const jsonSource = '{"title":"画布源码"}';

    view.rerender(<SourceCodeEditor language="json" source={jsonSource} wordWrap onWordWrapChange={onWordWrapChange} />);
    expect(previous.instance.dispose).toHaveBeenCalledTimes(1);
    expect(previous.model.dispose).toHaveBeenCalledTimes(1);
    expect(runtime.create).toHaveBeenCalledTimes(2);
    expect(runtime.createModel.mock.calls[1]?.[1]).toBe("json");
    const current = sessionAt(1);
    expect(current.model.getValue()).toBe(jsonSource);
    expect(current.instance.dispose).not.toHaveBeenCalled();
    expect(current.model.dispose).not.toHaveBeenCalled();

    view.unmount();
    expect(current.instance.dispose).toHaveBeenCalledTimes(1);
    expect(current.model.dispose).toHaveBeenCalledTimes(1);
    expect(previous.instance.dispose).toHaveBeenCalledTimes(1);
    expect(previous.model.dispose).toHaveBeenCalledTimes(1);
  });

  it("运行时异步加载期间发生源码更新，初始化后显示最新内容", async (): Promise<void> => {
    const onWordWrapChange = vi.fn<(wordWrap: boolean) => void>();
    const view = render(<SourceCodeEditor language="json" source='{"title":"旧画布"}' wordWrap onWordWrapChange={onWordWrapChange} />);
    expect(runtime.create).not.toHaveBeenCalled();
    view.rerender(<SourceCodeEditor language="json" source='{"title":"新画布"}' wordWrap onWordWrapChange={onWordWrapChange} />);

    await waitFor((): void => { expect(runtime.create).toHaveBeenCalledTimes(1); });
    expect(sessionAt(0).model.getValue()).toBe('{"title":"新画布"}');
  });

  it("加载完成前已卸载时不创建编辑器或遗留模型", async (): Promise<void> => {
    const view = render(<SourceCodeEditor language="json" source="{}" wordWrap onWordWrapChange={vi.fn<(wordWrap: boolean) => void>()} />);
    view.unmount();
    await vi.dynamicImportSettled();

    expect(runtime.create).not.toHaveBeenCalled();
    expect(runtime.createModel).not.toHaveBeenCalled();
  });
});
