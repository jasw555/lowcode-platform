import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useProjectImport } from "../hooks/useProjectImport";

function deferredFile(): { file: Pick<Blob, "text">; resolve: (source: string) => void; reject: (error: Error) => void } {
  let resolve: (source: string) => void = (): void => undefined;
  let reject: (error: Error) => void = (): void => undefined;
  const pending = new Promise<string>((resolvePromise, rejectPromise): void => { resolve = resolvePromise; reject = rejectPromise; });
  return { file: { text: (): Promise<string> => pending }, resolve, reject };
}

afterEach(cleanup);

describe("异步项目导入顺序", () => {
  it("后选文件先完成时只提交最新选择，旧文件迟到不会覆盖", async () => {
    const callbacks = { onImport: vi.fn(), onSuccess: vi.fn(), onError: vi.fn() };
    const { result } = renderHook(() => useProjectImport(callbacks));
    const old = deferredFile();
    const latest = deferredFile();
    const oldRun = result.current(old.file);
    const latestRun = result.current(latest.file);
    await act(async (): Promise<void> => { latest.resolve('{"id":"latest"}'); await latestRun; });
    await act(async (): Promise<void> => { old.resolve('{"id":"old"}'); await oldRun; });
    expect(callbacks.onImport).toHaveBeenCalledExactlyOnceWith({ id: "latest" });
    expect(callbacks.onSuccess).toHaveBeenCalledOnce();
    expect(callbacks.onError).not.toHaveBeenCalled();
  });

  it("切页卸载后忽略尚未完成的读取和错误", async () => {
    const callbacks = { onImport: vi.fn(), onSuccess: vi.fn(), onError: vi.fn() };
    const { result, unmount } = renderHook(() => useProjectImport(callbacks));
    const pending = deferredFile();
    const run = result.current(pending.file);
    unmount();
    pending.reject(new Error("卸载后的读取失败"));
    await run;
    expect(callbacks.onImport).not.toHaveBeenCalled();
    expect(callbacks.onError).not.toHaveBeenCalled();
  });

  it("最新选择无效时报告错误，同时废弃先前仍在读取的文件", async () => {
    const callbacks = { onImport: vi.fn(), onSuccess: vi.fn(), onError: vi.fn() };
    const { result } = renderHook(() => useProjectImport(callbacks));
    const old = deferredFile();
    const oldRun = result.current(old.file);
    await result.current({ text: (): Promise<string> => Promise.resolve("invalid JSON") });
    old.resolve('{"id":"old"}');
    await oldRun;
    expect(callbacks.onImport).not.toHaveBeenCalled();
    expect(callbacks.onError).toHaveBeenCalledOnce();
    expect(callbacks.onSuccess).not.toHaveBeenCalled();
  });

  it("同步项目校验拒绝时不报告成功", async () => {
    const error = new Error("页面路由重复");
    const callbacks = { onImport: vi.fn((): never => { throw error; }), onSuccess: vi.fn(), onError: vi.fn() };
    const { result } = renderHook(() => useProjectImport(callbacks));
    await result.current({ text: (): Promise<string> => Promise.resolve("{}") });
    expect(callbacks.onError).toHaveBeenCalledExactlyOnceWith(error);
    expect(callbacks.onSuccess).not.toHaveBeenCalled();
  });
});
