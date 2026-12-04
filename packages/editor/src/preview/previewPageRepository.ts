import {
  createProjectFromPage,
  validatePageSchema,
  validateProjectSchema,
  type PageSchema,
  type ProjectSchema,
} from "@low-code/core";
import { materialMetaRegistry } from "@low-code/materials/runtime";
import { deletePreviewRecord, readPreviewRecord, writePreviewRecord } from "./previewSnapshotDatabase";

/** 与编辑器草稿分离的临时快照命名空间；预览入口不需要订阅设计态 Store。 */
export const PREVIEW_STORAGE_PREFIX = "low-code:preview:v1:";
export const PREVIEW_SNAPSHOT_TTL_MS = 30 * 60 * 1000;

interface PreviewSnapshotEnvelope {
  readonly createdAt: number;
  readonly page: PageSchema;
}

interface ProjectPreviewSnapshotEnvelope {
  readonly createdAt: number;
  readonly project: ProjectSchema;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPreviewToken(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function storageKey(token: string): string {
  if (!isPreviewToken(token)) {
    throw new Error("预览令牌格式无效");
  }
  return `${PREVIEW_STORAGE_PREFIX}${token}`;
}

function cleanupExpiredSnapshots(storage: Storage, now: number): void {
  const keys = Array.from({ length: storage.length }, (_, index) =>
    storage.key(index),
  ).filter((key): key is string => key?.startsWith(PREVIEW_STORAGE_PREFIX) === true);

  for (const key of keys) {
    try {
      const raw = storage.getItem(key);
      if (raw === null) {
        continue;
      }
      const input: unknown = JSON.parse(raw);
      if (
        !isRecord(input) ||
        typeof input.createdAt !== "number" ||
        !Number.isFinite(input.createdAt) ||
        now - input.createdAt > PREVIEW_SNAPSHOT_TTL_MS
      ) {
        storage.removeItem(key);
      }
    } catch {
      storage.removeItem(key);
    }
  }
}

/** 只回收旧版本已过期的临时快照，访问受限不影响新的 IndexedDB 预览。 */
function cleanupLegacySnapshots(now: number): void {
  try {
    cleanupExpiredSnapshots(window.localStorage, now);
  } catch {
    // 某些浏览器策略会单独禁用 localStorage。
  }
}

async function saveSnapshot(
  envelope: PreviewSnapshotEnvelope | ProjectPreviewSnapshotEnvelope,
): Promise<string> {
  cleanupLegacySnapshots(envelope.createdAt);
  const token = globalThis.crypto.randomUUID();
  await writePreviewRecord(storageKey(token), envelope, envelope.createdAt - PREVIEW_SNAPSHOT_TTL_MS);
  return token;
}

/** 单页调用与项目调用统一写入 IndexedDB。 */
export function createPreviewSnapshot(pageInput: PageSchema, now: number = Date.now()): Promise<string> {
  const page = validatePageSchema(pageInput, materialMetaRegistry);
  return saveSnapshot({ createdAt: now, page });
}

/** 校验所有页面后保存独立快照，导航切页始终读取本次点击时的设计数据。 */
export function createProjectPreviewSnapshot(projectInput: ProjectSchema, now: number = Date.now()): Promise<string> {
  const project = validateProjectSchema(projectInput, materialMetaRegistry);
  return saveSnapshot({ createdAt: now, project });
}

/** 只允许删除受控 UUID 命名空间中的快照，用于新窗口导航失败时回滚。 */
export function removePreviewSnapshot(token: string): Promise<void> {
  return deletePreviewRecord(storageKey(token));
}

async function readSnapshot<T>(
  token: string,
  now: number,
  parse: (input: unknown) => T,
): Promise<T> {
  const key = storageKey(token);
  let input = await readPreviewRecord(key);
  let legacy = false;
  const discard = async (): Promise<void> => {
    if (legacy) window.localStorage.removeItem(key);
    else await deletePreviewRecord(key);
  };
  if (input === undefined) {
    let raw: string | null = null;
    try { raw = window.localStorage.getItem(key); } catch { /* 新快照不依赖 localStorage 访问权限。 */ }
    if (raw === null) throw new Error("预览页面不存在或已被清理");
    legacy = true;
    try {
      input = JSON.parse(raw);
    } catch {
      await discard();
      throw new Error("预览快照格式无效");
    }
  }
  if (
    !isRecord(input) ||
    typeof input.createdAt !== "number" ||
    !Number.isFinite(input.createdAt) ||
    (!("page" in input) && !("project" in input))
  ) {
    await discard();
    throw new Error("预览快照格式无效");
  }
  if (now - input.createdAt > PREVIEW_SNAPSHOT_TTL_MS) {
    await discard();
    throw new Error("预览快照已过期，请回到编辑器重新预览");
  }
  try {
    return parse("project" in input ? input.project : input.page);
  } catch (error: unknown) {
    await discard();
    throw error;
  }
}

export function readPreviewSnapshot(token: string, now: number = Date.now()): Promise<PageSchema> {
  return readSnapshot(token, now, (input) => validatePageSchema(input, materialMetaRegistry));
}

export function readProjectPreviewSnapshot(token: string, now: number = Date.now()): Promise<ProjectSchema> {
  return readSnapshot(token, now, (input) =>
    isRecord(input) && "pages" in input
      ? validateProjectSchema(input, materialMetaRegistry)
      : createProjectFromPage(validatePageSchema(input, materialMetaRegistry)),
  );
}
