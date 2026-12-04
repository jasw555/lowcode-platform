// @vitest-environment jsdom

import { createProjectFromPage, type ProjectSchema } from "@low-code/core";
import { IDBFactory, IDBKeyRange, IDBObjectStore } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readPreviewRecord } from "../preview/previewSnapshotDatabase";

import {
  PREVIEW_SNAPSHOT_TTL_MS,
  PREVIEW_STORAGE_PREFIX,
  createPreviewSnapshot,
  createProjectPreviewSnapshot,
  readPreviewSnapshot,
  readProjectPreviewSnapshot,
} from "../preview/previewPageRepository";
import { createNestedPage } from "./testPages";

describe("页面预览快照仓库", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal("indexedDB", new IDBFactory());
    vi.stubGlobal("IDBKeyRange", IDBKeyRange);
  });

  afterEach((): void => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it("localStorage 配额耗尽时仍能保存和读取预览，且保留项目草稿", async (): Promise<void> => {
    window.localStorage.setItem("low-code:project:v1", "原始草稿");
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation((): never => {
      throw new DOMException("存储配额已满", "QuotaExceededError");
    });
    try {
      const project = createProjectFromPage(createNestedPage());
      const token = await createProjectPreviewSnapshot(project);
      expect(await readProjectPreviewSnapshot(token)).toEqual(project);
      expect(window.localStorage.getItem("low-code:project:v1")).toBe("原始草稿");
    } finally {
      write.mockRestore();
    }
  });

  it("用独立 token 保存并恢复完整 PageSchema", async (): Promise<void> => {
    const page = createNestedPage();
    const token = await createPreviewSnapshot(page, 1_000);

    expect(await readPreviewRecord(`${PREVIEW_STORAGE_PREFIX}${token}`)).toBeDefined();
    expect(window.localStorage.getItem(`${PREVIEW_STORAGE_PREFIX}${token}`)).toBeNull();
    expect(await readPreviewSnapshot(token, 2_000)).toEqual(page);
  });

  it("拒绝并清理过期快照", async (): Promise<void> => {
    const token = await createPreviewSnapshot(
      createNestedPage(),
      1_000,
    );

    await expect(
      readPreviewSnapshot(
        token,
        1_000 + PREVIEW_SNAPSHOT_TTL_MS + 1,
      ),
    ).rejects.toThrow(/已过期/);
    expect(await readPreviewRecord(`${PREVIEW_STORAGE_PREFIX}${token}`)).toBeUndefined();
  });

  it("拒绝任意 localStorage key 和损坏快照", async (): Promise<void> => {
    await expect(readPreviewSnapshot("not-a-token")).rejects.toThrow(/令牌格式无效/);

    const token = crypto.randomUUID();
    window.localStorage.setItem(
      `${PREVIEW_STORAGE_PREFIX}${token}`,
      JSON.stringify({ createdAt: 1_000, page: { schemaVersion: 2 } }),
    );
    await expect(readPreviewSnapshot(token, 2_000)).rejects.toThrow(
      /PageSchema 校验失败/,
    );
    expect(window.localStorage.getItem(`${PREVIEW_STORAGE_PREFIX}${token}`)).toBeNull();
  });

  it("多页快照保存所有页面与导航路由，后续读取保持独立", async (): Promise<void> => {
    const page = createNestedPage();
    const project: ProjectSchema = {
      ...createProjectFromPage(page),
      pages: [
        { path: "/", page },
        { path: "/about", page: { ...page, id: "about", title: "关于我们" } },
      ],
    };
    const token = await createProjectPreviewSnapshot(project, 1_000);
    await createProjectPreviewSnapshot({ ...project, title: "后续修改" }, 1_500);

    expect(await readProjectPreviewSnapshot(token, 2_000)).toEqual(project);
  });

  it("新预览入口兼容已有的单页快照", async (): Promise<void> => {
    const page = createNestedPage();
    const token = crypto.randomUUID();
    window.localStorage.setItem(`${PREVIEW_STORAGE_PREFIX}${token}`, JSON.stringify({ createdAt: 1_000, page }));

    expect((await readProjectPreviewSnapshot(token, 2_000)).pages).toEqual([
      { path: "/", page },
    ]);
  });

  it("多页快照复用过期清理，过期后提示重新预览", async (): Promise<void> => {
    const token = await createProjectPreviewSnapshot(
      createProjectFromPage(createNestedPage()), 1_000,
    );
    await expect(readProjectPreviewSnapshot(
      token, 1_000 + PREVIEW_SNAPSHOT_TTL_MS + 1,
    )).rejects.toThrow(/已过期/);
    expect(await readPreviewRecord(`${PREVIEW_STORAGE_PREFIX}${token}`)).toBeUndefined();
  });

  it("拒绝并清理含重复路由的项目快照", async (): Promise<void> => {
    const page = createNestedPage();
    const token = crypto.randomUUID();
    window.localStorage.setItem(`${PREVIEW_STORAGE_PREFIX}${token}`, JSON.stringify({
      createdAt: 1_000,
      project: {
        ...createProjectFromPage(page),
        pages: [{ path: "/", page }, { path: "/", page: { ...page, id: "other" } }],
      },
    }));
    await expect(readProjectPreviewSnapshot(token, 2_000)).rejects.toThrow();
    expect(window.localStorage.getItem(`${PREVIEW_STORAGE_PREFIX}${token}`)).toBeNull();
  });

  it("创建预览只清理过期快照，保留有效预览及项目草稿", async (): Promise<void> => {
    const project = createProjectFromPage(createNestedPage());
    const expired = await createProjectPreviewSnapshot(project, 1_000);
    const valid = await createProjectPreviewSnapshot(project, 2_000);
    const legacyExpired = `${PREVIEW_STORAGE_PREFIX}${crypto.randomUUID()}`;
    const legacyValid = `${PREVIEW_STORAGE_PREFIX}${crypto.randomUUID()}`;
    window.localStorage.setItem(legacyExpired, JSON.stringify({ createdAt: 1_000, project }));
    window.localStorage.setItem(legacyValid, JSON.stringify({ createdAt: 2_000, project }));
    window.localStorage.setItem("low-code:project:v1", "项目草稿");
    const now = PREVIEW_SNAPSHOT_TTL_MS + 2_000;
    const current = await createProjectPreviewSnapshot(project, now);
    expect(await readPreviewRecord(`${PREVIEW_STORAGE_PREFIX}${expired}`)).toBeUndefined();
    expect(await readProjectPreviewSnapshot(valid, now)).toEqual(project);
    expect(await readProjectPreviewSnapshot(current, now)).toEqual(project);
    expect(window.localStorage.getItem(legacyExpired)).toBeNull();
    expect(window.localStorage.getItem(legacyValid)).not.toBeNull();
    expect(window.localStorage.getItem("low-code:project:v1")).toBe("项目草稿");
  });

  it("写入请求成功后事务回滚时，不能返回可用预览令牌", async (): Promise<void> => {
    const token = crypto.randomUUID();
    vi.spyOn(crypto, "randomUUID").mockReturnValue(token);
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (
      this: IDBObjectStore, value: unknown, key?: IDBValidKey,
    ): IDBRequest<IDBValidKey> {
      const request = put.call(this, value, key);
      request.addEventListener("success", (): void => this.transaction.abort());
      return request;
    });
    await expect(createProjectPreviewSnapshot(createProjectFromPage(createNestedPage()))).rejects.toThrow(/取消/);
    expect(await readPreviewRecord(`${PREVIEW_STORAGE_PREFIX}${token}`)).toBeUndefined();
  });
});
