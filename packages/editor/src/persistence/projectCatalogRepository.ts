import { validateProjectSchema, type ProjectSchema } from "@low-code/core";
import { materialMetaRegistry } from "@low-code/materials";

export const PROJECT_CATALOG_STORAGE_KEY = "low-code:projects:v1";
export const LOCAL_PROJECT_STORAGE_KEY = "low-code:project:v1";
const CATALOG_CHANGE_EVENT = "low-code:projects-change";

export function getProjectCatalogSnapshot(): string | null | undefined {
  try { return window.localStorage.getItem(PROJECT_CATALOG_STORAGE_KEY); }
  catch { return undefined; }
}

export function subscribeProjectCatalog(onChange: () => void): () => void {
  const onStorage = (event: StorageEvent): void => {
    if (event.storageArea === window.localStorage && (event.key === null || event.key === PROJECT_CATALOG_STORAGE_KEY)) onChange();
  };
  window.addEventListener(CATALOG_CHANGE_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return (): void => {
    window.removeEventListener(CATALOG_CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export interface ProjectCatalogEntry {
  readonly project: ProjectSchema;
  readonly updatedAt: string;
}

interface LegacyDraft {
  readonly key: string;
  readonly raw: string;
}

/** 独立项目目录。损坏的数据保留原文并报错，禁止用空列表覆盖。 */
export function readProjectCatalog(raw = window.localStorage.getItem(PROJECT_CATALOG_STORAGE_KEY)): ProjectCatalogEntry[] {
  if (raw === null) return [];
  const input: unknown = JSON.parse(raw);
  if (!Array.isArray(input)) throw new Error("项目目录格式无效");
  const ids = new Set<string>();
  return input.map((entry: unknown): ProjectCatalogEntry => {
    if (typeof entry !== "object" || entry === null || !("project" in entry) ||
      !("updatedAt" in entry) || typeof entry.updatedAt !== "string" ||
      !Number.isFinite(Date.parse(entry.updatedAt))) throw new Error("项目目录记录无效");
    const project = validateProjectSchema(entry.project, materialMetaRegistry);
    if (ids.has(project.id)) throw new Error("项目目录包含重复 ID");
    ids.add(project.id);
    return { project, updatedAt: entry.updatedAt };
  });
}

function hasDraftCopy(catalog: string | null, draft: string): boolean {
  if (catalog === null) return false;
  const entries: unknown = JSON.parse(catalog);
  return Array.isArray(entries) && entries.some((entry: unknown): boolean =>
    typeof entry === "object" && entry !== null && "project" in entry && JSON.stringify(entry.project) === draft);
}

export function saveCatalogProject(project: ProjectSchema, migration?: LegacyDraft): void {
  const storage = window.localStorage;
  const previous = storage.getItem(PROJECT_CATALOG_STORAGE_KEY);
  const entries = readProjectCatalog(previous);
  const entry: ProjectCatalogEntry = { project, updatedAt: new Date().toISOString() };
  const next = JSON.stringify([
    entry, ...entries.filter((item) => item.project.id !== project.id),
  ]);
  try {
    storage.setItem(PROJECT_CATALOG_STORAGE_KEY, next);
  } catch (cause: unknown) {
    if (!(cause instanceof DOMException && cause.name === "QuotaExceededError")) throw cause;
    const key = migration?.key ?? LOCAL_PROJECT_STORAGE_KEY;
    const draft = storage.getItem(key);
    // 配额不足时，只腾出已校验的迁移来源或目录中逐字相同的旧副本。
    if (draft === null || (migration?.raw !== draft && !hasDraftCopy(previous, draft))) throw cause;
    storage.removeItem(key);
    try {
      storage.setItem(PROJECT_CATALOG_STORAGE_KEY, next);
    } catch (retryError: unknown) {
      storage.setItem(key, draft);
      throw retryError;
    }
  }
  window.dispatchEvent(new Event(CATALOG_CHANGE_EVENT));
}

/** 保留空目录，避免删除最后一个项目后再次迁移旧草稿。 */
export function deleteCatalogProject(projectId: string): void {
  const entries = readProjectCatalog();
  window.localStorage.setItem(PROJECT_CATALOG_STORAGE_KEY, JSON.stringify(
    entries.filter((entry: ProjectCatalogEntry): boolean => entry.project.id !== projectId),
  ));
  window.dispatchEvent(new Event(CATALOG_CHANGE_EVENT));
}
