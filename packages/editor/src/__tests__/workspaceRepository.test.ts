import { createProjectFromPage } from "@low-code/core";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { createWorkspaceProject, deleteWorkspaceProject, loadWorkspaceProjects } from "../features/workspace/workspaceRepository";
import { readProjectCatalog, PROJECT_CATALOG_STORAGE_KEY, subscribeProjectCatalog } from "../persistence/projectCatalogRepository";
import { getCanvasGuideStorageKey } from "../utils/canvasRulers";
import { LOCAL_PAGE_STORAGE_KEY } from "../persistence/localPageRepository";
import { LOCAL_PROJECT_STORAGE_KEY, saveLocalProject, scheduleLocalProjectSave } from "../persistence/localProjectRepository";
import { createNestedPage } from "./testPages";

beforeEach((): void => { localStorage.clear(); });
afterEach((): void => { window.dispatchEvent(new Event("pagehide")); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("项目工作空间", (): void => {
  it("删除项目清理对应草稿和参考线，通知目录刷新且保留其他项目", (): void => {
    const first = createWorkspaceProject("A");
    const second = createWorkspaceProject("B");
    localStorage.setItem(LOCAL_PROJECT_STORAGE_KEY, JSON.stringify(first));
    const firstGuide = getCanvasGuideStorageKey(first.id, first.pages[0]?.page.id ?? "");
    const secondGuide = getCanvasGuideStorageKey(second.id, second.pages[0]?.page.id ?? "");
    localStorage.setItem(firstGuide, "A 参考线");
    localStorage.setItem(secondGuide, "B 参考线");
    const notify = vi.fn();
    const unsubscribe = subscribeProjectCatalog(notify);
    deleteWorkspaceProject(first.id);
    expect(readProjectCatalog().map((entry): string => entry.project.id)).toEqual([second.id]);
    expect(localStorage.getItem(LOCAL_PROJECT_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(firstGuide)).toBeNull();
    expect(localStorage.getItem(secondGuide)).toBe("B 参考线");
    expect(notify).toHaveBeenCalledOnce();
    unsubscribe();
  });
  it("删除最后一个项目保留空目录，旧草稿及定时保存不会重新生成项目", (): void => {
    vi.useFakeTimers();
    const project = createWorkspaceProject("待删除");
    localStorage.setItem(LOCAL_PAGE_STORAGE_KEY, JSON.stringify(createNestedPage()));
    const onSuccess = vi.fn();
    scheduleLocalProjectSave(project, onSuccess, vi.fn());
    deleteWorkspaceProject(project.id);
    vi.runOnlyPendingTimers();
    window.dispatchEvent(new Event("pagehide"));
    expect(onSuccess).not.toHaveBeenCalled();
    expect(localStorage.getItem(PROJECT_CATALOG_STORAGE_KEY)).toBe("[]");
    expect(loadWorkspaceProjects()).toEqual([]);
  });
  it("删除一个项目不取消其他项目的待保存内容", (): void => {
    vi.useFakeTimers();
    const first = createWorkspaceProject("A");
    const second = createWorkspaceProject("B");
    localStorage.setItem(LOCAL_PROJECT_STORAGE_KEY, JSON.stringify(second));
    scheduleLocalProjectSave({ ...second, title: "B 最新稿" }, vi.fn(), vi.fn());
    deleteWorkspaceProject(first.id);
    expect(localStorage.getItem(LOCAL_PROJECT_STORAGE_KEY)).toBe(JSON.stringify(second));
    vi.runOnlyPendingTimers();
    expect(readProjectCatalog()[0]?.project.title).toBe("B 最新稿");
  });
  it("删除写入失败恢复草稿和参考线，损坏目录保持原文", (): void => {
    const project = createWorkspaceProject("保留项目");
    localStorage.setItem(LOCAL_PROJECT_STORAGE_KEY, JSON.stringify(project));
    const guideKey = getCanvasGuideStorageKey(project.id, project.pages[0]?.page.id ?? "");
    localStorage.setItem(guideKey, "原参考线");
    const catalog = localStorage.getItem(PROJECT_CATALOG_STORAGE_KEY);
    const originalSet = Storage.prototype.setItem;
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key: string, value: string): void {
      if (key === PROJECT_CATALOG_STORAGE_KEY) throw new Error("目录不可写");
      originalSet.call(this, key, value);
    });
    expect((): void => deleteWorkspaceProject(project.id)).toThrow("目录不可写");
    expect(localStorage.getItem(PROJECT_CATALOG_STORAGE_KEY)).toBe(catalog);
    expect(localStorage.getItem(LOCAL_PROJECT_STORAGE_KEY)).toBe(JSON.stringify(project));
    expect(localStorage.getItem(guideKey)).toBe("原参考线");
    write.mockRestore();
    localStorage.setItem(PROJECT_CATALOG_STORAGE_KEY, "{broken");
    expect((): void => deleteWorkspaceProject(project.id)).toThrow();
    expect(localStorage.getItem(PROJECT_CATALOG_STORAGE_KEY)).toBe("{broken");
  });
  it("仅首次迁移旧单页草稿，刷新不生成重复项目", (): void => {
    localStorage.setItem(LOCAL_PAGE_STORAGE_KEY, JSON.stringify(createNestedPage()));
    const first = loadWorkspaceProjects();
    expect(first).toHaveLength(1);
    expect(first[0]?.project.pages[0]?.page.id).toBe("page-roundtrip");
    expect(loadWorkspaceProjects()).toEqual(first);
  });
  it("多项目独立保存，新建及修改一个项目不覆盖另一个", (): void => {
    const first = createWorkspaceProject("大屏 A");
    const second = createWorkspaceProject("大屏 B");
    saveLocalProject({ ...first, title: "大屏 A 已修改" });
    const entries = readProjectCatalog();
    expect(entries).toHaveLength(2);
    expect(entries.find((entry) => entry.project.id === first.id)?.project.title).toBe("大屏 A 已修改");
    expect(entries.find((entry) => entry.project.id === second.id)?.project).toEqual(second);
    expect(second.pages[0]?.page.canvas).toEqual({ width: 1920, height: 1080 });
  });
  it("离开编辑器立即保存，旧防抖不会覆盖其他项目", (): void => {
    vi.useFakeTimers();
    const first = createWorkspaceProject("A");
    const second = createWorkspaceProject("B");
    scheduleLocalProjectSave(first, vi.fn(), vi.fn());
    saveLocalProject({ ...first, title: "A 最终稿" });
    scheduleLocalProjectSave(second, vi.fn(), vi.fn());
    vi.runOnlyPendingTimers();
    expect(readProjectCatalog().find((entry) => entry.project.id === first.id)?.project.title).toBe("A 最终稿");
  });
  it("目录损坏不会被空目录覆盖，旧项目恢复失败保留原文", (): void => {
    localStorage.setItem(PROJECT_CATALOG_STORAGE_KEY, "{broken");
    expect(() => createWorkspaceProject("新项目")).toThrow();
    expect(localStorage.getItem(PROJECT_CATALOG_STORAGE_KEY)).toBe("{broken");
    localStorage.removeItem(PROJECT_CATALOG_STORAGE_KEY);
    localStorage.setItem(LOCAL_PROJECT_STORAGE_KEY, "{broken");
    expect(() => loadWorkspaceProjects()).toThrow("恢复失败");
    expect(localStorage.getItem(LOCAL_PROJECT_STORAGE_KEY)).toBe("{broken");
    expect(localStorage.getItem(PROJECT_CATALOG_STORAGE_KEY)).toBeNull();
  });
  it("目录迁移保留已有多页面项目", (): void => {
    const original = createProjectFromPage(createNestedPage());
    localStorage.setItem(LOCAL_PROJECT_STORAGE_KEY, JSON.stringify(original));
    expect(loadWorkspaceProjects()[0]?.project).toEqual(original);
  });
  it("只够放一份旧页面时，迁移后仍可重新打开项目", (): void => {
    const page = createNestedPage();
    localStorage.setItem(LOCAL_PAGE_STORAGE_KEY, JSON.stringify(page));
    const write = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key: string, value: string): void {
      if (key === PROJECT_CATALOG_STORAGE_KEY && this.getItem(LOCAL_PAGE_STORAGE_KEY) !== null) {
        throw new DOMException("存储已满", "QuotaExceededError");
      }
      write.call(this, key, value);
    });
    const migrated = loadWorkspaceProjects();
    expect(migrated[0]?.project.pages[0]?.page).toEqual(page);
    expect(loadWorkspaceProjects()).toEqual(migrated);
  });
});
