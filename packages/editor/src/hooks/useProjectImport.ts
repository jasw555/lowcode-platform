import { useCallback, useEffect, useRef } from "react";

export interface ProjectImportCallbacks {
  /** 必须同步完成整个项目的校验和替换；失败时抛出错误，不能提前写入部分页面。 */
  readonly onImport: (input: unknown) => void;
  readonly onSuccess: () => void;
  readonly onError: (error: unknown) => void;
}

/**
 * 协调异步文件读取与同步项目导入，只允许最后一次选择提交结果。
 * Blob.text 不能中止，因此通过递增序号废弃旧结果；卸载也会使未完成请求失效，
 * 防止切页后迟到的导入或错误提示覆盖用户正在操作的新会话。
 */
export function useProjectImport({ onImport, onSuccess, onError }: ProjectImportCallbacks): (file: Pick<Blob, "text">) => Promise<void> {
  const sequenceRef = useRef(0);
  useEffect(() => (): void => { sequenceRef.current += 1; }, []);

  return useCallback(async (file: Pick<Blob, "text">): Promise<void> => {
    const sequence = ++sequenceRef.current;
    try {
      const source = await file.text();
      if (sequence !== sequenceRef.current) return;
      const input: unknown = JSON.parse(source);
      onImport(input);
      onSuccess();
    } catch (error: unknown) {
      if (sequence === sequenceRef.current) onError(error);
    }
  }, [onImport, onSuccess, onError]);
}
