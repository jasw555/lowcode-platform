// @vitest-environment jsdom

import { IDBFactory, IDBKeyRange, IDBObjectStore } from "fake-indexeddb";
import { PREVIEW_DATABASE_NAME, PREVIEW_OBJECT_STORE } from "../preview/previewSnapshotDatabase";
import { createProjectFromPage } from "@low-code/core";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useEditorStore } from "../hooks/useEditorStore";
import { usePagePreview } from "../hooks/usePagePreview";
import { createNestedPage } from "./testPages";

function snapshotKeys(): Promise<IDBValidKey[]> {
  return new Promise((resolve, reject): void => {
    const opening = indexedDB.open(PREVIEW_DATABASE_NAME, 1);
    opening.onerror = (): void => reject(opening.error);
    opening.onsuccess = (): void => {
      const database = opening.result;
      if (!database.objectStoreNames.contains(PREVIEW_OBJECT_STORE)) {
        database.close();
        resolve([]);
        return;
      }
      const request = database.transaction(PREVIEW_OBJECT_STORE).objectStore(PREVIEW_OBJECT_STORE).getAllKeys();
      request.onsuccess = (): void => { database.close(); resolve(request.result); };
      request.onerror = (): void => { database.close(); reject(request.error); };
    };
  });
}

beforeEach(() => {
  window.localStorage.clear();
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal("IDBKeyRange", IDBKeyRange);
  useEditorStore.getState().replaceProject(createProjectFromPage(createNestedPage()));
});

afterEach(() => {
  window.history.replaceState(null, "", "/");
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe("独立页面预览失败处理", () => {
  it("window.open 抛错也转为可见错误，并返回 false", async (): Promise<void> => {
    vi.stubGlobal("open", vi.fn(() => { throw new Error("窗口不可用"); }));
    const { result } = renderHook(usePagePreview);
    await act(async (): Promise<void> => { expect(await result.current.openPreview()).toBe(false); });
    expect(useEditorStore.getState().error).toContain("窗口不可用");
    expect(await snapshotKeys()).toHaveLength(0);
  });

  it("弹窗被拦截时不写快照", async (): Promise<void> => {
    vi.stubGlobal("open", vi.fn(() => null));
    const { result } = renderHook(usePagePreview);
    await act(async (): Promise<void> => { expect(await result.current.openPreview()).toBe(false); });
    expect(useEditorStore.getState().error).toContain("阻止了新窗口");
    expect(await snapshotKeys()).toHaveLength(0);
  });

  it("导航失败时删除本次快照、关闭空白窗口并保留原始原因", async (): Promise<void> => {
    const close = vi.fn(() => { throw new Error("关闭失败"); });
    vi.stubGlobal("open", vi.fn(() => ({
      close,
      opener: window,
      location: { replace: (): never => { throw new Error("导航失败"); } },
    })));
    const { result } = renderHook(usePagePreview);
    await act(async (): Promise<void> => { expect(await result.current.openPreview()).toBe(false); });
    expect(await snapshotKeys()).toHaveLength(0);
    expect(close).toHaveBeenCalledOnce();
    expect(useEditorStore.getState().error).toContain("导航失败");
  });

  it("成功导航保留完整项目快照、断开 opener 并清除旧错误", async (): Promise<void> => {
    window.history.replaceState(null, "", "/editor/project-id#/");
    const replace = vi.fn();
    const popup = { close: vi.fn(), opener: window, location: { replace } };
    vi.stubGlobal("open", vi.fn(() => popup));
    useEditorStore.getState().setError("旧错误");
    const { result } = renderHook(usePagePreview);
    await act(async (): Promise<void> => { expect(await result.current.openPreview()).toBe(true); });
    expect(await snapshotKeys()).toHaveLength(1);
    expect(popup.opener).toBeNull();
    expect(replace).toHaveBeenCalledWith(expect.stringMatching(/preview\.html\?token=.*#\/$/));
    expect(replace).toHaveBeenCalledWith(expect.stringContaining(`${window.location.origin}/preview.html?token=`));
    expect(useEditorStore.getState().error).toBeNull();
    expect(popup.close).not.toHaveBeenCalled();
  });

  it("存储失败或准备期间关闭窗口时，回收本次资源并提示原因", async (): Promise<void> => {
    const popup = { closed: false, close: vi.fn(), opener: window, location: { replace: vi.fn() } };
    vi.stubGlobal("open", vi.fn(() => popup));
    const put = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation((): never => {
      throw new DOMException("磁盘空间不足", "QuotaExceededError");
    });
    const { result } = renderHook(usePagePreview);
    await act(async (): Promise<void> => { expect(await result.current.openPreview()).toBe(false); });
    expect(useEditorStore.getState().error).toContain("磁盘空间不足");
    expect(popup.close).toHaveBeenCalledOnce();
    expect(popup.location.replace).not.toHaveBeenCalled();
    expect(await snapshotKeys()).toHaveLength(0);
    put.mockRestore();
    popup.closed = true;
    await act(async (): Promise<void> => { expect(await result.current.openPreview()).toBe(false); });
    expect(useEditorStore.getState().error).toContain("预览窗口已关闭");
    expect(await snapshotKeys()).toHaveLength(0);
  });

  it("先同步打开弹窗，异步存储期间切页不改变本次预览入口", async (): Promise<void> => {
    const page = createNestedPage();
    useEditorStore.getState().replaceProject({
      ...createProjectFromPage(page),
      pages: [{ path: "/", page }, { path: "/about", page: { ...page, id: "about", title: "关于" } }],
    });
    const popup = { close: vi.fn(), opener: window, location: { replace: vi.fn() } };
    const open = vi.fn(() => popup);
    vi.stubGlobal("open", open);
    const { result } = renderHook(usePagePreview);
    await act(async (): Promise<void> => {
      const pending = result.current.openPreview();
      expect(open).toHaveBeenCalledOnce();
      expect(popup.location.replace).not.toHaveBeenCalled();
      useEditorStore.getState().activatePage("about");
      expect(await pending).toBe(true);
    });
    expect(popup.location.replace).toHaveBeenCalledWith(expect.stringMatching(/#\/$/));
  });
});
