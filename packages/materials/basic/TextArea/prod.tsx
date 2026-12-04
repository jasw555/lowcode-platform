import { forwardRef, useState } from "react";
import type { ChangeEvent, ChangeEventHandler, CSSProperties, ForwardedRef, ReactElement } from "react";

export interface TextAreaVisualProps {
  readonly label: string;
  readonly value: string;
  readonly placeholder: string;
  readonly rows: number;
  readonly disabled: boolean;
}

export interface TextAreaProps extends TextAreaVisualProps {
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly onChange?: ChangeEventHandler<HTMLTextAreaElement>;
}

export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea(
  { label, value, placeholder, rows, disabled, className, style, onChange }: TextAreaProps,
  ref: ForwardedRef<HTMLTextAreaElement>,
): ReactElement {
  const [draft, setDraft] = useState({ source: value, value: value });

  if (draft.source !== value) {
    setDraft({ source: value, value: value });
  }

  function handleChange(event: ChangeEvent<HTMLTextAreaElement>): void {
    setDraft({ source: value, value: event.currentTarget.value });
    onChange?.(event);
  }

  return (
    <label className={className} style={{
        alignItems: "flex-start",
        boxSizing: "border-box",
        color: "#334155",
        display: "flex",
        fontFamily: "inherit",
        fontSize: 14,
        gap: 8,
        height: "100%",
        minHeight: 60,
        opacity: disabled ? 0.55 : 1,
        width: "100%",
        ...style,
      }}>
      {label ? <span style={{ flexShrink: 0, paddingTop: 10 }}>{label}</span> : null}
      <textarea
        ref={ref}
        aria-label={label || placeholder || "多行文本"}
        disabled={disabled}
        placeholder={placeholder}
        value={draft.value}
        rows={rows}
        style={{
          background: disabled ? "#F1F5F9" : "#FFFFFF",
          border: "1px solid #CBD5E1",
          borderRadius: 6,
          boxSizing: "border-box",
          color: "#1E293B",
          cursor: disabled ? "not-allowed" : "text",
          flex: 1,
          font: "inherit",
          height: "100%",
          minHeight: 60,
          minWidth: 0,
          padding: "10px 12px",
          width: "100%",
          resize: "none",
        }}
        onChange={handleChange}
      />
    </label>
  );
});

TextArea.displayName = "TextArea";
