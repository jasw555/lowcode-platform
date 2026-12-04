// @vitest-environment jsdom

import { createProjectFromPage, type ProjectSchema } from "@low-code/core";
import { materialMetaRegistry, textDefaultProps } from "@low-code/materials";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LOCAL_PAGE_STORAGE_KEY } from "../persistence/localPageRepository";
import { PROJECT_CATALOG_STORAGE_KEY, readProjectCatalog } from "../persistence/projectCatalogRepository";
import {
  LOCAL_PROJECT_RECOVERY_STORAGE_KEY,
  LOCAL_PROJECT_STORAGE_KEY,
  loadLocalProject,
  parseProjectInput,
  saveLocalProject,
  scheduleLocalProjectSave,
} from "../persistence/localProjectRepository";
import { createNestedPage } from "./testPages";

function createProject(): ProjectSchema {
  const page = createNestedPage();
  return {
    ...createProjectFromPage(page),
    pages: [
      { path: "/", page },
      { path: "/about", page: { ...page, id: "page-about", title: "关于我们" } },
    ],
  };
}

describe("本地多页面项目仓库", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.dispatchEvent(new Event("pagehide"));
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("将旧页面草稿迁移为首页并规范旧布局", () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      id: "legacy-page",
      title: "旧首页",
      components: [
        { id: "legacy-text", componentName: "Text", props: textDefaultProps, children: [] },
      ],
    });
    window.localStorage.setItem(LOCAL_PAGE_STORAGE_KEY, raw);

    const result = loadLocalProject(materialMetaRegistry);

    expect(result.error).toBeNull();
    expect(result.project.pages).toHaveLength(1);
    expect(result.project.pages[0]).toMatchObject({
      path: "/",
      page: {
        id: "legacy-page",
        title: "旧首页",
        canvas: { width: 1024, height: 768 },
        components: [{ layout: { mode: "absolute" } }],
      },
    });
    expect(window.localStorage.getItem(LOCAL_PAGE_STORAGE_KEY)).toBe(raw);
  });

  it("优先恢复包含全部路由与页面内容的新项目草稿", () => {
    const project = createProject();
    saveLocalProject(project);
    window.localStorage.setItem(LOCAL_PAGE_STORAGE_KEY, "旧草稿已损坏");

    expect(loadLocalProject(materialMetaRegistry)).toEqual({ error: null, project });
    expect(localStorage.getItem(LOCAL_PROJECT_STORAGE_KEY)).toBeNull();
  });

  it("损坏项目单独备份并回退为空白项目", () => {
    const project = createProject();
    const raw = JSON.stringify({ ...project, pages: [project.pages[0], project.pages[0]] });
    window.localStorage.setItem(LOCAL_PROJECT_STORAGE_KEY, raw);

    const result = loadLocalProject(materialMetaRegistry);

    expect(result.error).toMatch(/本地项目恢复失败/);
    expect(result.project.pages).toHaveLength(1);
    expect(result.project.pages[0]?.page.components).toEqual([]);
    expect(window.localStorage.getItem(LOCAL_PROJECT_STORAGE_KEY)).toBe(raw);
    expect(window.localStorage.getItem(LOCAL_PROJECT_RECOVERY_STORAGE_KEY)).toBe(raw);
  });

  it("存储不可访问时仍提供可编辑空白项目", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("Access denied", "SecurityError");
    });

    const result = loadLocalProject(materialMetaRegistry);

    expect(result.error).toMatch(/本地项目恢复失败.*Access denied/);
    expect(result.project.pages[0]?.page.components).toEqual([]);
  });

  it("导入兼容旧页面，并拒绝任一页无效的完整项目", () => {
    const page = createNestedPage();
    expect(parseProjectInput(page, materialMetaRegistry).pages).toEqual([{ path: "/", page }]);

    const project = createProject();
    expect(() => parseProjectInput({
      ...project,
      pages: [...project.pages, { path: "/invalid", page: { schemaVersion: 2 } }],
    }, materialMetaRegistry)).toThrow();
  });

  it("500ms 防抖只保存最新完整项目", () => {
    vi.useFakeTimers();
    const firstSuccess = vi.fn();
    const latestSuccess = vi.fn();
    const onError = vi.fn();
    const project = createProject();
    const updated = { ...project, title: "最新项目" };
    scheduleLocalProjectSave(project, firstSuccess, onError);
    vi.advanceTimersByTime(300);
    scheduleLocalProjectSave(updated, latestSuccess, onError);
    vi.advanceTimersByTime(499);
    expect(readProjectCatalog()).toEqual([]);
    vi.advanceTimersByTime(1);

    expect(readProjectCatalog()[0]?.project).toEqual(updated);
    expect(firstSuccess).not.toHaveBeenCalled();
    expect(latestSuccess).toHaveBeenCalledOnce();
    expect(onError).not.toHaveBeenCalled();
  });

  it("刷新或离开页面时提前写入尚未完成防抖的更改", () => {
    vi.useFakeTimers();
    const project = createProject();
    const onSuccess = vi.fn();
    scheduleLocalProjectSave(project, onSuccess, vi.fn());
    window.dispatchEvent(new Event("pagehide"));

    expect(readProjectCatalog()[0]?.project).toEqual(project);
    vi.advanceTimersByTime(500);
    expect(onSuccess).toHaveBeenCalledOnce();
  });

  it("立即保存不会随后被旧的防抖任务覆盖", () => {
    vi.useFakeTimers();
    const project = createProject();
    const onSuccess = vi.fn();
    scheduleLocalProjectSave(project, onSuccess, vi.fn());
    const updated = { ...project, title: "手动保存项目" };
    saveLocalProject(updated);
    vi.advanceTimersByTime(500);

    expect(readProjectCatalog()[0]?.project).toEqual(updated);
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("存储配额不足时报告保存失败", () => {
    vi.useFakeTimers();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("存储已满", "QuotaExceededError");
    });
    const onSuccess = vi.fn();
    const onError = vi.fn();
    scheduleLocalProjectSave(createProject(), onSuccess, onError);
    vi.advanceTimersByTime(500);

    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith("本地保存失败：存储已满");
  });

  it("连旧草稿占用的空间也不够时，保留上一次完整保存", () => {
    const project = createProject();
    saveLocalProject(project);
    localStorage.setItem(LOCAL_PROJECT_STORAGE_KEY, JSON.stringify(project));
    const write = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key: string, value: string): void {
      if (key === PROJECT_CATALOG_STORAGE_KEY) throw new DOMException("存储已满", "QuotaExceededError");
      write.call(this, key, value);
    });
    expect(() => saveLocalProject({ ...project, title: "修改后的标题" })).toThrow("存储已满");
    expect(localStorage.getItem(LOCAL_PROJECT_STORAGE_KEY)).toBe(JSON.stringify(project));
    expect(readProjectCatalog()[0]?.project).toEqual(project);
  });

  it("空间不足时回收旧版本的重复草稿，仍可恢复最新修改", () => {
    const project = createProject();
    saveLocalProject(project);
    localStorage.setItem(LOCAL_PROJECT_STORAGE_KEY, JSON.stringify(project));
    const write = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key: string, value: string): void {
      if (key === PROJECT_CATALOG_STORAGE_KEY && this.getItem(LOCAL_PROJECT_STORAGE_KEY) !== null) {
        throw new DOMException("存储已满", "QuotaExceededError");
      }
      write.call(this, key, value);
    });
    const updated = { ...project, title: "修改后的标题" };
    saveLocalProject(updated);
    expect(localStorage.getItem(LOCAL_PROJECT_STORAGE_KEY)).toBeNull();
    expect(loadLocalProject(materialMetaRegistry)).toEqual({ error: null, project: updated });
  });
});
