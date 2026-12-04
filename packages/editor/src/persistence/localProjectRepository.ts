import {
  createProjectFromPage,
  validatePageSchema,
  validateProjectSchema,
  type MaterialMeta,
  type ProjectSchema,
} from "@low-code/core";
import { createEditorStore } from "@low-code/editor-engine";

import { createEmptyPageSchema, loadLocalPage } from "./localPageRepository";
import { LOCAL_PROJECT_STORAGE_KEY, PROJECT_CATALOG_STORAGE_KEY, readProjectCatalog, saveCatalogProject } from "./projectCatalogRepository";

export { LOCAL_PROJECT_STORAGE_KEY } from "./projectCatalogRepository";
export const LOCAL_PROJECT_RECOVERY_STORAGE_KEY = "low-code:project:v1:recovery";

export interface LoadLocalProjectResult {
  readonly error: string | null;
  readonly project: ProjectSchema;
}

interface PendingProjectSave {
  readonly project: ProjectSchema;
  readonly onSuccess: () => void;
  readonly onError: (message: string) => void;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === "object" && error !== null && "message" in error) {
    const message: unknown = Reflect.get(error, "message");
    if (typeof message === "string") {
      return message;
    }
  }
  return "未知错误";
}

/** 导入和恢复都接受单页 DSL，并通过编辑会话补齐旧布局。 */
export function parseProjectInput(
  input: unknown,
  registry: Readonly<Record<string, MaterialMeta>>,
): ProjectSchema {
  const project =
    typeof input === "object" && input !== null && "pages" in input
      ? validateProjectSchema(input, registry)
      : createProjectFromPage(validatePageSchema(input, registry));

  return {
    ...project,
    pages: project.pages.map((entry) => ({
      ...entry,
      page: createEditorStore(entry.page, registry).exportPage(),
    })),
  };
}

function backupInvalidProject(raw: string | null): boolean {
  if (raw === null) {
    return false;
  }
  try {
    window.localStorage.setItem(LOCAL_PROJECT_RECOVERY_STORAGE_KEY, raw);
    return true;
  } catch {
    return false;
  }
}

/** 目录首项是最近保存的项目。只有旧工作区才需要恢复独立草稿。 */
export function loadLocalProject(
  registry: Readonly<Record<string, MaterialMeta>>,
): LoadLocalProjectResult {
  if (typeof window === "undefined") {
    return { error: null, project: createProjectFromPage(createEmptyPageSchema()) };
  }

  let raw: string | null = null;
  try {
    const catalog = window.localStorage.getItem(PROJECT_CATALOG_STORAGE_KEY);
    if (catalog !== null) {
      const latest = readProjectCatalog(catalog)[0];
      return { error: null, project: latest?.project ?? createProjectFromPage(createEmptyPageSchema()) };
    }
    raw = window.localStorage.getItem(LOCAL_PROJECT_STORAGE_KEY);
    if (raw === null) {
      const result = loadLocalPage(registry);
      return { error: result.error, project: createProjectFromPage(result.page) };
    }
    const input: unknown = JSON.parse(raw);
    return { error: null, project: parseProjectInput(input, registry) };
  } catch (error: unknown) {
    const recoveryMessage = backupInvalidProject(raw)
      ? `，原始数据已备份至 ${LOCAL_PROJECT_RECOVERY_STORAGE_KEY}`
      : "";
    return {
      error: `本地项目恢复失败，已创建空白项目${recoveryMessage}：${getErrorMessage(error)}`,
      project: createProjectFromPage(createEmptyPageSchema()),
    };
  }
}

// 单例任务仅对应当前打开的编辑器；离开项目先提交，目录按项目 ID 分别保留快照。
let saveTimer: number | null = null;
let pendingSave: PendingProjectSave | null = null;

function clearPendingSave(): void {
  if (saveTimer !== null) {
    window.clearTimeout(saveTimer);
    saveTimer = null;
  }
  pendingSave = null;
  window.removeEventListener("pagehide", flushPendingSave);
}

/** 项目删除后取消同项目旧快照，避免定时保存将它重新写回目录。 */
export function cancelPendingProjectSave(projectId: string): void {
  if (pendingSave?.project.id === projectId) clearPendingSave();
}

export function saveLocalProject(project: ProjectSchema): void {
  if (typeof window === "undefined") {
    return;
  }
  saveCatalogProject(project);
  clearPendingSave();
}

function flushPendingSave(): void {
  const pending = pendingSave;
  clearPendingSave();
  if (pending === null) {
    return;
  }
  try {
    saveLocalProject(pending.project);
    pending.onSuccess();
  } catch (error: unknown) {
    pending.onError(`本地保存失败：${getErrorMessage(error)}`);
  }
}

/** 平时合并连续编辑，刷新或离开页面时立即提交。 */
export function scheduleLocalProjectSave(
  project: ProjectSchema,
  onSuccess: () => void,
  onError: (message: string) => void,
): void {
  if (typeof window === "undefined") {
    return;
  }
  clearPendingSave();
  pendingSave = { project, onSuccess, onError };
  window.addEventListener("pagehide", flushPendingSave);
  saveTimer = window.setTimeout(flushPendingSave, 500);
}
