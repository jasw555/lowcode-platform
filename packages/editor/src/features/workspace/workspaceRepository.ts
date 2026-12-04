import { createProjectFromPage, type ProjectSchema } from "@low-code/core";
import { materialMetaRegistry } from "@low-code/materials";
import { createEmptyPageSchema, LOCAL_PAGE_STORAGE_KEY } from "../../persistence/localPageRepository";
import { cancelPendingProjectSave, loadLocalProject, LOCAL_PROJECT_STORAGE_KEY } from "../../persistence/localProjectRepository";
import { getCanvasGuideStorageKey } from "../../utils/canvasRulers";
import {
  PROJECT_CATALOG_STORAGE_KEY, deleteCatalogProject, readProjectCatalog, saveCatalogProject,
  type ProjectCatalogEntry,
} from "../../persistence/projectCatalogRepository";

/** 首次进入首页时迁移旧工作区，读取异常时保持旧草稿和目录原样。 */
export function loadWorkspaceProjects(raw = window.localStorage.getItem(PROJECT_CATALOG_STORAGE_KEY)): ProjectCatalogEntry[] {
  if (raw === null) {
    const storage = window.localStorage;
    const projectDraft = storage.getItem(LOCAL_PROJECT_STORAGE_KEY);
    const key = projectDraft === null ? LOCAL_PAGE_STORAGE_KEY : LOCAL_PROJECT_STORAGE_KEY;
    const draft = projectDraft ?? storage.getItem(LOCAL_PAGE_STORAGE_KEY);
    const result = loadLocalProject(materialMetaRegistry);
    if (result.error !== null) throw new Error(result.error);
    const project = { ...result.project, title: result.project.title === "未命名页面" ? "我的第一个可视化项目" : result.project.title };
    saveCatalogProject(project, draft === null ? undefined : { key, raw: draft });
    return readProjectCatalog();
  }
  return readProjectCatalog(raw).sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export function createWorkspaceProject(title: string): ProjectSchema {
  if (!title.trim()) throw new Error("请输入项目名称");
  const page = { ...createEmptyPageSchema(), title: "首页", canvas: { width: 1920, height: 1080 } };
  const project = { ...createProjectFromPage(page), title: title.trim() };
  saveCatalogProject(project);
  return project;
}

/** 删除目录记录及该项目的编辑辅助数据；目录写入失败时恢复清理前的数据。 */
export function deleteWorkspaceProject(projectId: string): void {
  const entry = readProjectCatalog().find((item: ProjectCatalogEntry): boolean => item.project.id === projectId);
  if (entry === undefined) return;
  const storage = window.localStorage;
  const keys = entry.project.pages.map(({ page }): string => getCanvasGuideStorageKey(projectId, page.id));
  const draft = storage.getItem(LOCAL_PROJECT_STORAGE_KEY);
  if (draft !== null) {
    try {
      const input: unknown = JSON.parse(draft);
      if (typeof input === "object" && input !== null && "id" in input && input.id === projectId) keys.push(LOCAL_PROJECT_STORAGE_KEY);
    } catch {
      // 损坏且无法确认归属的恢复草稿保留原文。
    }
  }
  const previous = new Map(keys.map((key: string): [string, string | null] => [key, storage.getItem(key)]));
  const removed: string[] = [];
  try {
    for (const [key, value] of previous) {
      if (value !== null) {
        storage.removeItem(key);
        removed.push(key);
      }
    }
    deleteCatalogProject(projectId);
  } catch (cause: unknown) {
    for (const key of removed) {
      const value = previous.get(key);
      if (value !== undefined && value !== null) storage.setItem(key, value);
    }
    throw cause;
  }
  cancelPendingProjectSave(projectId);
}
