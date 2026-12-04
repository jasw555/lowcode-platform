import { jsonValueSchema } from "@low-code/core";
import { Input, Typography } from "antd";
import { useState, type ReactElement } from "react";

import type { SetterControlProps } from "./types";

interface JsonDraft {
  readonly source: string;
  readonly text: string;
  readonly error: string | null;
}

/**
 * 保留未完成的 JSON 文本，失焦或快捷键确认后才提交 JSON-safe 值。
 * 这里只校验 JSON 结构；物料字段的业务校验由 DynamicMaterialSettings/内核完成。
 * 外部值改变代表撤销、重做或新的已保存值，必须真正清空旧草稿，不能只暂时隐藏它。
 */
export function JsonSetter({ config, value, onChange, disabled }: SetterControlProps): ReactElement {
  const source = JSON.stringify(value ?? null, null, 2);
  const [draft, setDraft] = useState<JsonDraft | null>(null);
  if (draft !== null && draft.source !== source) {
    setDraft(null);
  }
  const current = draft?.source === source ? draft : { source, text: source, error: null };

  const commit = (): void => {
    try {
      const input: unknown = JSON.parse(current.text);
      const next = jsonValueSchema.parse(input);
      setDraft(null);
      if (JSON.stringify(next) !== JSON.stringify(value)) {
        onChange(next);
      }
    } catch {
      setDraft({ ...current, error: "JSON 格式有误，请检查引号、逗号和括号；当前修改尚未保存。" });
    }
  };

  return (
    <div>
      <Input.TextArea
        aria-label={`${config.label} JSON`}
        aria-invalid={current.error !== null}
        autoSize={{ minRows: 4, maxRows: 12 }}
        disabled={disabled}
        onBlur={commit}
        onChange={(event) => setDraft({ source, text: event.target.value, error: null })}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setDraft(null);
          } else if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
            commit();
          }
        }}
        spellCheck={false}
        status={current.error === null ? "" : "error"}
        style={{ fontFamily: "Consolas, monospace", fontSize: 12 }}
        value={current.text}
      />
      {current.error === null ? (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>离开输入框或 Ctrl/⌘ + Enter 保存，Esc 撤回本次输入。</Typography.Text>
      ) : (
        <Typography.Text role="alert" type="danger">{current.error}</Typography.Text>
      )}
    </div>
  );
}
