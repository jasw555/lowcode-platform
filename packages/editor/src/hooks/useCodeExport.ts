import { materialMetaRegistry } from "@low-code/materials";
import { useCallback, useState } from "react";

import { downloadBlob } from "../utils/downloadBlob";
import { useEditorStore } from "./useEditorStore";

export interface UseCodeExportResult {
  exportSourceCode: () => Promise<void>;
  isExporting: boolean;
}

/** 加载出码器前先取快照，使 ZIP 中各页来自同一时刻。 */
export function useCodeExport(): UseCodeExportResult {
  const getProjectSnapshot = useEditorStore((state) => state.getProjectSnapshot);
  const [isExporting, setIsExporting] = useState(false);
  const setError = useEditorStore((state) => state.setError);

  const exportSourceCode = useCallback(async (): Promise<void> => {
    setIsExporting(true);
    setError(null);

    try {
      const snapshot = getProjectSnapshot();
      const { createProjectArchive, generateMultiPageProject } =
        await import("../export/generateProject");
      const project = generateMultiPageProject(snapshot, materialMetaRegistry);
      const archive = await createProjectArchive(project);
      downloadBlob(archive, project.zipFileName);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "未知错误";
      setError(`源码导出失败：${message}`);
    } finally {
      setIsExporting(false);
    }
  }, [getProjectSnapshot, setError]);

  return { exportSourceCode, isExporting };
}
