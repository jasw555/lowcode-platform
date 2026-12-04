import {
  DEFAULT_PAGE_CANVAS,
  validatePageSchema,
  type MaterialMeta,
  type PageSchema
} from "@low-code/core";

import { createEditorStore } from "@low-code/editor-engine";

export const LOCAL_PAGE_STORAGE_KEY = "low-code:page:v1";
export const LOCAL_PAGE_RECOVERY_STORAGE_KEY = "low-code:page:v1:recovery";

export interface LoadLocalPageResult {
  readonly error: string | null;
  readonly page: PageSchema;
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

function backupInvalidPage(raw: string | null): boolean {
  if (raw === null) {
    return false;
  }
  try {
    window.localStorage.setItem(LOCAL_PAGE_RECOVERY_STORAGE_KEY, raw);
    return true;
  } catch {
    return false;
  }
}

/** 创建独立页面标识和画布对象，避免新页面之间共享可变配置。 */
export function createEmptyPageSchema(): PageSchema {
  return {
    schemaVersion: 1,
    id: globalThis.crypto.randomUUID(),
    title: "未命名页面",
    canvas: { ...DEFAULT_PAGE_CANVAS },
    components: []
  };
}

/**
 * 旧版单页草稿的兼容读取入口，新版项目恢复仅在项目键不存在时调用。
 * 返回前先校验物料、事件引用并补齐缺失布局；读取失败尽力保留恢复副本。
 */
export function loadLocalPage(
  registry: Readonly<Record<string, MaterialMeta>>
): LoadLocalPageResult {
  if (typeof window === "undefined") {
    return { error: null, page: createEmptyPageSchema() };
  }

  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(LOCAL_PAGE_STORAGE_KEY);
    if (raw === null) {
      return { error: null, page: createEmptyPageSchema() };
    }

    const input: unknown = JSON.parse(raw);
    const page = validatePageSchema(input, registry);
    const normalizedPage = createEditorStore(page, registry).exportPage();
    return { error: null, page: normalizedPage };
  } catch (error: unknown) {
    const recoveryMessage = backupInvalidPage(raw)
      ? `，原始数据已备份至 ${LOCAL_PAGE_RECOVERY_STORAGE_KEY}`
      : "";
    return {
      error: `本地页面恢复失败，已创建空白页面${recoveryMessage}：${getErrorMessage(error)}`,
      page: createEmptyPageSchema()
    };
  }
}

/** 旧单页写入 API；编辑器正常保存使用 localProjectRepository 的完整项目快照。 */
export function saveLocalPage(page: PageSchema): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(LOCAL_PAGE_STORAGE_KEY, JSON.stringify(page));
}

let saveTimer: number | null = null;

/** 兼容旧单页调用方的防抖保存；多页工作区不使用此计时器。 */
export function scheduleLocalPageSave(
  page: PageSchema,
  onSuccess: () => void,
  onError: (message: string) => void
): void {
  if (typeof window === "undefined") {
    return;
  }

  if (saveTimer !== null) {
    window.clearTimeout(saveTimer);
  }

  saveTimer = window.setTimeout(() => {
    try {
      saveLocalPage(page);
      onSuccess();
    } catch (error: unknown) {
      onError(`本地保存失败：${getErrorMessage(error)}`);
    } finally {
      saveTimer = null;
    }
  }, 500);
}
