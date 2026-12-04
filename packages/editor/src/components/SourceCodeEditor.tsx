import { SearchOutlined } from "@ant-design/icons";
import { Alert, Button, Input, Spin } from "antd";
import type { editor } from "monaco-editor/editor/editor.api";
import { useEffect, useRef, useState, type ReactNode } from "react";

import type * as SourceEditorRuntime from "./sourceEditorRuntime";

export interface SourceCodeEditorProps {
  readonly language: "typescript" | "javascript" | "json";
  /** 只读内容或编辑模式的外部替换值；编辑回调不必回写该值，避免重置正在输入的模型。 */
  readonly source: string;
  /** 即使替换值相同，也可显式覆盖用户在模型中的本地修改。 */
  readonly sourceRevision?: number;
  readonly wordWrap: boolean;
  readonly onWordWrapChange: (wordWrap: boolean) => void;
  readonly onSourceChange?: (source: string) => void;
  readonly readOnly?: boolean;
}

type EditorRuntime = typeof SourceEditorRuntime;

/**
 * 按需加载 Monaco，源码面板保持只读，函数编辑复用独立模型及编辑回调。
 * 一个挂载实例持有独立 model；切换语言/卸载时一并 dispose，防止模型和监听累积。
 * 源码变更复用现有实例并恢复视图位置，加载失败则保留可复制的纯文本内容。
 */
export function SourceCodeEditor({
  language,
  source,
  sourceRevision = 0,
  wordWrap,
  onWordWrapChange,
  onSourceChange,
  readOnly = true,
}: SourceCodeEditorProps): ReactNode {
  const containerRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const [runtime, setRuntime] = useState<EditorRuntime | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const label = language === "javascript" ? "自定义函数编辑器" : language === "typescript" ? "App.tsx 源码" : "PageSchema 源码";

  useEffect(() => {
    let active = true;
    void import("./sourceEditorRuntime").then(
      (loadedRuntime) => {
        if (active) setRuntime(loadedRuntime);
      },
      () => {
        if (active) setLoadFailed(true);
      },
    );
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (runtime === null || containerRef.current === null) return;

    const model = runtime.editor.createModel("", language);
    model.updateOptions({ tabSize: 2 });
    const instance = runtime.editor.create(containerRef.current, {
      model,
      ariaLabel: language === "javascript" ? "自定义函数编辑器" : language === "typescript" ? "App.tsx 源码" : "PageSchema 源码",
      automaticLayout: true,
      readOnly,
      domReadOnly: readOnly,
      theme: "vs",
      fontFamily: 'Consolas, "SFMono-Regular", "Liberation Mono", monospace',
      fontSize: 12,
      lineHeight: 20,
      lineNumbersMinChars: 3,
      minimap: { enabled: false },
      folding: true,
      foldingStrategy: "indentation",
      showFoldingControls: "always",
      bracketPairColorization: { enabled: true },
      guides: { indentation: true, bracketPairs: true },
      scrollBeyondLastLine: false,
      renderLineHighlight: "none",
      overviewRulerLanes: 0,
      hideCursorInOverviewRuler: true,
      contextmenu: false,
      padding: { top: 10, bottom: 10 },
      find: { addExtraSpaceOnTop: false },
      scrollbar: { horizontalScrollbarSize: 8, verticalScrollbarSize: 8 },
    });
    editorRef.current = instance;

    return () => {
      editorRef.current = null;
      instance.dispose();
      model.dispose();
    };
  }, [language, runtime, readOnly]);

  useEffect(() => {
    const instance = editorRef.current;
    if (instance === null || onSourceChange === undefined || readOnly) return;
    const subscription = instance.onDidChangeModelContent(() => {
      onSourceChange(instance.getValue());
    });
    return () => subscription.dispose();
  }, [language, runtime, readOnly, onSourceChange]);

  useEffect(() => {
    const instance = editorRef.current;
    const model = instance?.getModel();
    if (instance === null || model === null || model === undefined) return;
    if (model.getValue() !== source) {
      const viewState = instance.saveViewState();
      model.setValue(source);
      if (viewState !== null) instance.restoreViewState(viewState);
    }
  }, [source, sourceRevision, language, runtime, readOnly]);

  useEffect(() => {
    editorRef.current?.updateOptions({ wordWrap: wordWrap ? "on" : "off" });
  }, [wordWrap, language, runtime]);

  const findSource = (): void => {
    editorRef.current?.focus();
    void editorRef.current?.getAction("actions.find")?.run();
  };

  return (
    <div className="source-editor">
      <div className="source-editor__tools">
        <Button
          aria-label="搜索源码"
          disabled={runtime === null}
          icon={<SearchOutlined />}
          onClick={findSource}
          size="small"
          type="text"
        >
          搜索
        </Button>
        <Button
          aria-label="自动换行"
          aria-pressed={wordWrap}
          onClick={() => onWordWrapChange(!wordWrap)}
          size="small"
          type={wordWrap ? "primary" : "text"}
        >
          自动换行
        </Button>
      </div>
      <div className="source-editor__viewport">
        {loadFailed ? (
          <div className="source-editor__fallback">
            <Alert message={readOnly ? "编辑器加载失败，已显示纯文本，可继续复制源码。" : "编辑器加载失败，已切换到纯文本编辑。"} type="warning" showIcon />
            {readOnly ? <pre className="source-panel__code" data-testid="source-code" aria-label={label}
              style={{ whiteSpace: wordWrap ? "pre-wrap" : "pre" }}>{source}</pre> :
              <Input.TextArea key={`${sourceRevision}:${source}`} aria-label={label} defaultValue={source} onChange={(event) => onSourceChange?.(event.target.value)} style={{ height: "100%", fontFamily: "monospace" }} />}
          </div>
        ) : (
          <>
            {runtime === null ? (
              <div className="source-editor__loading"><Spin size="small" />正在加载源码编辑器…</div>
            ) : null}
            <div
              className="source-editor__monaco"
              data-testid="source-code"
              data-language={language}
              ref={containerRef}
            />
          </>
        )}
      </div>
      <div className="source-editor__status">
        <span>{language === "javascript" ? "JavaScript" : language === "typescript" ? "TypeScript JSX" : "JSON"}{readOnly ? ` · ${source.split("\n").length} 行` : ""}</span>
        <span>{readOnly ? "只读 · 随画布更新" : "函数编辑 · 支持 async/await"}</span>
      </div>
    </div>
  );
}
