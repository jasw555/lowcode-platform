import { createProjectFromPage, type PageSchema, type ProjectSchema } from "@low-code/core";
import { ProjectRenderer } from "@low-code/renderer";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPreviewCodeRuntime } from "./customCodeRuntime";

export interface PreviewAppProps {
  readonly project: ProjectSchema;
}

export interface LegacyPreviewAppProps {
  readonly page: PageSchema;
}

/** 纯运行态入口：新快照渲染项目导航，旧单页快照保持兼容；不加载编辑器状态与面板。 */
export function PreviewApp(props: PreviewAppProps | LegacyPreviewAppProps): ReactNode {
  const input = "project" in props ? props.project : props.page;
  const project = useMemo(() => "pages" in input ? input : createProjectFromPage(input), [input]);
  const [prepared, setPrepared] = useState<{ project: ProjectSchema; error: string | null } | null>(null);
  const codeRuntime = useMemo(() => createPreviewCodeRuntime(), []);
  const eventRuntime = useMemo(() => ({
    alert: (message: string): void => window.alert(message),
    resolveCustomCode: codeRuntime.resolveCustomCode,
  }), [codeRuntime]);
  useEffect(() => {
    let active = true;
    void codeRuntime.prepare(project).then(
      () => { if (active) setPrepared({ project, error: null }); },
      (cause: unknown) => { if (active) setPrepared({ project, error: cause instanceof Error ? cause.message : String(cause) }); },
    );
    return () => { active = false; };
  }, [codeRuntime, project]);
  if (prepared?.project !== project) return <p role="status">正在准备页面事件…</p>;
  if (prepared.error !== null) return <PreviewError message={prepared.error} />;
  return <ProjectRenderer eventRuntime={eventRuntime} project={project} />;
}

export interface PreviewErrorProps {
  readonly message: string;
}

export function PreviewError({ message }: PreviewErrorProps): ReactNode {
  return (
    <main className="preview-error" role="alert">
      <h1>无法打开页面预览</h1>
      <p>{message}</p>
      <p>请关闭此窗口，回到编辑器后重新点击“预览”。</p>
    </main>
  );
}
