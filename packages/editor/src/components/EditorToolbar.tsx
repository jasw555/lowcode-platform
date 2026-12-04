import {
  CodeOutlined,
  ArrowLeftOutlined,
  DownloadOutlined,
  EyeOutlined,
  RedoOutlined,
  UndoOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import {
  App as AntdApp,
  Badge,
  Button,
  Input,
  Space,
  Tooltip
} from "antd";
import {
  useCallback,
  useRef,
  type ChangeEvent,
  type ReactNode
} from "react";

import { useCodeExport } from "../hooks/useCodeExport";
import { useEditorStore } from "../hooks/useEditorStore";
import { usePagePreview } from "../hooks/usePagePreview";
import { useProjectImport } from "../hooks/useProjectImport";
import {
  useEditorSnapshot,
} from "@low-code/editor-engine";
import { useEditorEngine } from "../engine/editorEngine";
import { downloadBlob } from "../utils/downloadBlob";
import { navigateApp } from "../app/router";
import { CanvasToolbar } from "./CanvasToolbar";

export function EditorToolbar(): ReactNode {
  const { message } = AntdApp.useApp();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { document, history } = useEditorEngine();
  const { page: pageSchema } = useEditorSnapshot();
  const saveStatus = useEditorStore((state) => state.saveStatus);
  const setError = useEditorStore((state) => state.setError);
  const saveChanges = useEditorStore((state) => state.saveChanges);
  const setPageTitle = document.setPageTitle;
  const replaceProject = useEditorStore((state) => state.replaceProject);
  const getProjectSnapshot = useEditorStore((state) => state.getProjectSnapshot);
  const { exportSourceCode, isExporting } = useCodeExport();
  const { openPreview } = usePagePreview();
  const importProjectFile = useProjectImport({
    onImport: replaceProject,
    onSuccess: (): void => { void message.success("项目已导入"); },
    onError: (error: unknown): void => {
      const errorMessage = error instanceof Error ? error.message : "未知错误";
      setError(`DSL 导入失败：${errorMessage}`);
    },
  });

  const travelHistory = (direction: "undo" | "redo"): void => {
    try {
      history[direction]();
      setError(null);
    } catch (error: unknown) {
      const detail = error instanceof Error ? error.message : "未知错误";
      setError(`${direction === "undo" ? "撤销" : "重做"}失败：${detail}`);
    }
  };

  const exportDsl = useCallback((): void => {
    try {
      const project = getProjectSnapshot();
      const blob = new Blob([JSON.stringify(project, null, 2)], {
        type: "application/json;charset=utf-8"
      });
      downloadBlob(blob, `${project.title || "project"}.schema.json`);
      setError(null);
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : "未知错误";
      setError(`DSL 导出失败：${errorMessage}`);
    }
  }, [getProjectSnapshot, setError]);

  const importDsl = useCallback(
    async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (file === undefined) {
        return;
      }

      await importProjectFile(file);
    },
    [importProjectFile]
  );

  return (
    <header className="editor-toolbar">
      <Tooltip title="返回项目首页">
        <Button aria-label="返回项目首页" icon={<ArrowLeftOutlined />} onClick={() => {
          try { saveChanges(); navigateApp("/workspace"); }
          catch (cause: unknown) { setError(cause instanceof Error ? cause.message : "保存失败，请导出项目后重试"); }
        }} />
      </Tooltip>
      <Input
        className="editor-toolbar__title"
        aria-label="页面标题"
        defaultValue={pageSchema.title}
        key={`${pageSchema.id}-${pageSchema.title}`}
        onBlur={(event) =>
          setPageTitle(event.target.value.trim().length > 0 ? event.target.value : "未命名页面")
        }
        onPressEnter={(event) => event.currentTarget.blur()}
        placeholder="页面标题"
      />
      <Space.Compact className="editor-toolbar__history">
        <Tooltip title="撤销">
          <Button
            aria-label="撤销"
            disabled={!history.canUndo}
            icon={<UndoOutlined />}
            onClick={() => travelHistory("undo")}
          />
        </Tooltip>
        <Tooltip title="重做">
          <Button
            aria-label="重做"
            disabled={!history.canRedo}
            icon={<RedoOutlined />}
            onClick={() => travelHistory("redo")}
          />
        </Tooltip>
      </Space.Compact>
      <CanvasToolbar />
      <div className="editor-toolbar__spacer" />
      <Badge
        className="editor-status"
        status={
          saveStatus === "saving"
            ? "processing"
            : saveStatus === "saved"
              ? "success"
              : saveStatus === "error"
                ? "error"
                : "default"
        }
        text={
          saveStatus === "saving"
            ? "保存中…"
            : saveStatus === "saved"
              ? "已保存到本地"
              : saveStatus === "error"
                ? "保存失败"
                : "本地草稿"
        }
      />
      <input
        ref={fileInputRef}
        accept="application/json,.json"
        hidden
        onChange={(event) => {
          void importDsl(event);
        }}
        type="file"
      />
      <Button
        aria-label="导入 DSL"
        title="导入 DSL"
        icon={<UploadOutlined />}
        onClick={() => fileInputRef.current?.click()}
      >
        导入 DSL
      </Button>
      <Button aria-label="导出 DSL" title="导出 DSL" icon={<DownloadOutlined />} onClick={exportDsl}>
        导出 DSL
      </Button>
      <Button
        aria-label="预览"
        title="预览"
        icon={<EyeOutlined />}
        onClick={() => { void openPreview(); }}
      >
        预览
      </Button>
      <Button
        icon={<CodeOutlined />}
        aria-label="导出源码"
        title="导出源码"
        loading={isExporting}
        onClick={() => { void exportSourceCode(); }}
        type="primary"
      >
        导出源码
      </Button>
    </header>
  );
}
