import { useCallback } from "react";

import { createProjectPreviewSnapshot, removePreviewSnapshot } from "../preview/previewPageRepository";
import { useEditorStore } from "./useEditorStore";
import { prepareProjectEventCode } from "../export/prepareProjectEventCode";

export interface UsePagePreviewResult {
  /** 同步打开窗口，等待快照提交后返回导航结果；失败原因写入编辑器错误状态。 */
  readonly openPreview: () => Promise<boolean>;
}

/**
 * 点击时先同步打开空白窗口以保留浏览器用户手势，再写入独立项目快照并导航。
 * 预览只读取该快照，后续编辑不会改变已打开的页面；任一步失败均回收本次资源。
 */
export function usePagePreview(): UsePagePreviewResult {
  const getProjectSnapshot = useEditorStore((state) => state.getProjectSnapshot);
  const setError = useEditorStore((state) => state.setError);

  const openPreview = useCallback(async (): Promise<boolean> => {
    let popup: Window | null = null;
    let token: string | undefined;
    try {
      popup = window.open("about:blank", "_blank");
      if (popup === null) {
        setError("页面预览失败：浏览器阻止了新窗口，请允许本站打开弹窗");
        return false;
      }
      const project = prepareProjectEventCode(getProjectSnapshot());
      const activePageId = useEditorStore.getState().pageSchema.id;
      const url = new URL("/preview.html", window.location.origin);
      url.hash = project.pages.find((entry) => entry.page.id === activePageId)?.path ?? "/";
      popup.opener = null;
      token = await createProjectPreviewSnapshot(project);
      if (popup.closed) throw new Error("预览窗口已关闭，请重新点击预览");
      url.searchParams.set("token", token);
      popup.location.replace(url.href);
      setError(null);
      return true;
    } catch (error: unknown) {
      try {
        if (token !== undefined) await removePreviewSnapshot(token);
      } catch {
        // 存储可能已被浏览器禁用；清理失败不覆盖本次打开预览的原始错误。
      }
      try {
        popup?.close();
      } catch {
        // 窗口失联时仍需展示原始失败原因，且不得阻止独立的快照回收。
      }
      const message = error instanceof Error || error instanceof DOMException ? error.message : "未知错误";
      setError(`页面预览失败：${message}`);
      return false;
    }
  }, [getProjectSnapshot, setError]);

  return { openPreview };
}
