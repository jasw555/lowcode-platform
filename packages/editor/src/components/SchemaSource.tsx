import { CopyOutlined, FullscreenOutlined } from "@ant-design/icons";
import { useEditorSnapshot } from "@low-code/editor-engine";
import { materialMetaRegistry } from "@low-code/materials";
import { Alert, App as AntdApp, Button, Modal, Segmented, Spin, Typography } from "antd";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { SourceCodeEditor } from "./SourceCodeEditor";
import { useEditorStore } from "../hooks/useEditorStore";

async function copyToClipboard(source: string): Promise<void> {
  if (navigator.clipboard !== undefined) {
    try {
      await navigator.clipboard.writeText(source);
      return;
    } catch {
      // 浏览器可能因权限策略拒绝异步 Clipboard API，继续使用同步后备方案。
    }
  }

  const textArea = document.createElement("textarea");
  textArea.value = source;
  textArea.setAttribute("readonly", "");
  textArea.style.position = "fixed";
  textArea.style.opacity = "0";
  document.body.append(textArea);
  textArea.select();
  const copied = document.execCommand("copy");
  textArea.remove();
  if (!copied) {
    throw new Error("浏览器拒绝访问剪贴板");
  }
}

export function SchemaSource(): ReactNode {
  const { message } = AntdApp.useApp();
  const { page: pageSchema } = useEditorSnapshot();
  const projectPages = useEditorStore((state) => state.project.pages);
  const routes = useMemo(() => projectPages.map(({ page, path }) => ({ pageId: page.id, path, title: page.title })), [projectPages]);
  const schemaSource = useMemo(
    () => JSON.stringify(pageSchema, null, 2),
    [pageSchema],
  );
  const [sourceKind, setSourceKind] = useState<"app" | "schema">("app");
  const [expanded, setExpanded] = useState(false);
  const [wordWrap, setWordWrap] = useState(true);
  const [generatedApp, setGeneratedApp] = useState<{
    readonly error: string | null;
    readonly schemaSource: string;
    readonly source: string;
  }>({ error: null, schemaSource: "", source: "" });

  useEffect(() => {
    let isActive = true;

    void import("../export/generateAppAst").then(
      ({ generateAppSource }) => {
        if (!isActive) {
          return;
        }
        try {
          setGeneratedApp({
            error: null,
            schemaSource,
            source: generateAppSource(pageSchema, materialMetaRegistry, routes),
          });
        } catch (error: unknown) {
          setGeneratedApp({
            error:
              error instanceof Error ? error.message : "App.tsx 生成失败",
            schemaSource,
            source: "",
          });
        }
      },
      (error: unknown) => {
        if (isActive) {
          setGeneratedApp({
            error:
              error instanceof Error
                ? `源码生成模块加载失败：${error.message}`
                : "源码生成模块加载失败",
            schemaSource,
            source: "",
          });
        }
      },
    );

    return () => {
      isActive = false;
    };
  }, [pageSchema, schemaSource, routes]);

  const isGenerating = generatedApp.schemaSource !== schemaSource;
  const appSource = generatedApp.source;
  const appSourceError = isGenerating ? null : generatedApp.error;
  const source = sourceKind === "app" ? appSource : schemaSource;
  const canCopy = sourceKind === "schema" || (!isGenerating && appSourceError === null);

  const handleCopy = (): void => {
    if (!canCopy) {
      return;
    }
    void copyToClipboard(source).then(
      () => message.success(`${sourceKind === "app" ? "App.tsx" : "PageSchema"} 已复制`),
      () => message.error("复制失败，请检查浏览器剪贴板权限"),
    );
  };

  const sourceContent = (
    <div className="source-panel__body" data-testid="schema-source-panel">
      <div className="source-panel__toolbar">
        <Segmented<"app" | "schema">
          aria-label="源码类型"
          options={[
            { label: "App.tsx", value: "app" },
            { label: "PageSchema", value: "schema" },
          ]}
          size="small"
          value={sourceKind}
          onChange={setSourceKind}
        />
        <div className="source-panel__actions">
          <Button
            aria-label="复制当前源码"
            disabled={!canCopy}
            icon={<CopyOutlined />}
            onClick={handleCopy}
            size="small"
            type="text"
          >
            复制
          </Button>
          {!expanded ? (
            <Button
              aria-label="放大查看源码"
              icon={<FullscreenOutlined />}
              onClick={() => setExpanded(true)}
              size="small"
              title="放大查看源码"
              type="text"
            />
          ) : null}
        </div>
      </div>
      {sourceKind === "app" && isGenerating && appSource.length === 0 ? (
        <div className="source-panel__loading">
          <Spin size="small" />
          <Typography.Text type="secondary">正在生成 App.tsx…</Typography.Text>
        </div>
      ) : sourceKind === "app" && appSourceError !== null ? (
        <Alert message={appSourceError} showIcon type="error" />
      ) : (
        <SourceCodeEditor
          language={sourceKind === "app" ? "typescript" : "json"}
          source={source}
          wordWrap={wordWrap}
          onWordWrapChange={setWordWrap}
        />
      )}
    </div>
  );

  return (
    <>
      {expanded ? (
        <div className="source-panel__expanded-hint">
          <Typography.Text type="secondary">源码已在放大视图中打开</Typography.Text>
          <Button onClick={() => setExpanded(false)}>返回侧栏</Button>
        </div>
      ) : sourceContent}
      <Modal
        title="源码预览"
        open={expanded}
        onCancel={() => setExpanded(false)}
        footer={null}
        width="min(1200px, calc(100vw - 48px))"
        centered
        destroyOnHidden
      >
        <div className="source-panel__expanded">{expanded ? sourceContent : null}</div>
      </Modal>
    </>
  );
}
