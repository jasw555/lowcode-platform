import generate from "@babel/generator";
import { useEventEditorHost, type FunctionEditorProps } from "@low-code/editor-materials";
import { Alert, Button, Modal, Input, Select, Space } from "antd";
import { useMemo, useState, type ReactNode } from "react";

import { parseEventCode } from "../export/parseEventCode";
import { SourceCodeEditor } from "./SourceCodeEditor";

/** 编辑窗口内独立修改、校验后应用；关闭不提交草稿，避免半段函数覆盖已保存配置。 */
export function FunctionCodeEditor({ source, onChange, disabled = false }: FunctionEditorProps): ReactNode {
  const { routes } = useEventEditorHost();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(source);
  // Monaco 自己管理键入及选区；只有格式化、模板或重新打开时才回写模型，避免输入回声覆盖后续按键。
  const [editorSource, setEditorSource] = useState({ source, revision: 0 });
  const [wordWrap, setWordWrap] = useState(true);
  const error = useMemo((): string | null => {
    try { parseEventCode(draft); return null; }
    catch (cause: unknown) { return cause instanceof Error ? cause.message : String(cause); }
  }, [draft]);
  const replaceDraft = (nextSource: string): void => {
    setDraft(nextSource);
    setEditorSource((previous) => ({ source: nextSource, revision: previous.revision + 1 }));
  };
  return <Space direction="vertical" style={{ display: "flex" }}>
    <Input.TextArea aria-label="自定义函数源码" value={source} disabled={disabled}
      autoSize={{ minRows: 3, maxRows: 8 }} onChange={(event) => onChange(event.target.value)} spellCheck={false} />
    <Button disabled={disabled} onClick={() => { replaceDraft(source); setOpen(true); }}>编辑函数</Button>
    <Modal title="自定义函数" open={open} onCancel={() => setOpen(false)} width={760} destroyOnHidden style={{ top: 24 }}
      styles={{ body: { maxHeight: "calc(100vh - 180px)", overflowY: "auto" } }}
      footer={<Space>
        <Button onClick={() => setOpen(false)}>取消</Button>
        <Button disabled={disabled || error !== null} onClick={() => replaceDraft(generate(parseEventCode(draft)).code)}>格式化</Button>
        <Button type="primary" disabled={disabled || error !== null} onClick={() => { onChange(draft); setOpen(false); }}>应用函数</Button>
      </Space>}>
      <Space direction="vertical" size={12} style={{ display: "flex", height: "100%" }}>
        <Select aria-label="页面跳转函数示例" placeholder="选择页面，生成跳转函数" style={{ width: "100%" }} disabled={disabled}
          value={null} options={routes.map((route) => ({ value: route.pageId, label: `${route.title}（${route.path}）` }))}
          onChange={(pageId: string) => replaceDraft(`(event, ctx) => {\n  ctx.router.navigateTo(${JSON.stringify(pageId)});\n}`)} />
        <div style={{ display: "flex", height: "min(42vh, 420px)", minHeight: 220 }}>
          <SourceCodeEditor language="javascript" source={editorSource.source} sourceRevision={editorSource.revision} onSourceChange={setDraft} readOnly={disabled}
            wordWrap={wordWrap} onWordWrapChange={setWordWrap} />
        </div>
        {error !== null && <Alert role="alert" type="error" showIcon message="函数尚不能应用" description={error} />}
      </Space>
    </Modal>
  </Space>;
}
