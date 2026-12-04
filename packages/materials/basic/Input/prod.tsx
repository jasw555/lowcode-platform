import { forwardRef, useState } from "react";
import type { ChangeEvent, ChangeEventHandler, CSSProperties, ForwardedRef, ReactElement } from "react";

export interface InputVisualProps {
  readonly label: string;
  readonly value: string;
  readonly placeholder: string;
  readonly type: "text" | "password" | "email";
  readonly disabled: boolean;
}

export interface InputProps extends InputVisualProps {
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly onChange?: ChangeEventHandler<HTMLInputElement>;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, value, placeholder, type, disabled, className, style, onChange }: InputProps,
  ref: ForwardedRef<HTMLInputElement>,
): ReactElement {
  const [draft, setDraft] = useState({ source: value, value });

  if (draft.source !== value) {
    setDraft({ source: value, value });
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>): void {
    setDraft({ source: value, value: event.currentTarget.value });
    onChange?.(event);
  }

  return (
    <label className={className} style={{
        alignItems: "center",
        boxSizing: "border-box",
        color: "#334155",
        display: "flex",
        fontFamily: "inherit",
        fontSize: 14,
        gap: 8,
        height: "100%",
        minHeight: 32,
        opacity: disabled ? 0.55 : 1,
        width: "100%",
        ...style,
      }}>
      {label ? <span style={{ flexShrink: 0 }}>{label}</span> : null}
      <input
        ref={ref}
        aria-label={label || placeholder || "输入框"}
        disabled={disabled}
        placeholder={placeholder}
        value={draft.value}
        type={type}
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
          minHeight: 32,
          minWidth: 0,
          padding: "0 10px",
          width: "100%",
        }}
        onChange={handleChange}
      />
    </label>
  );
});

Input.displayName = "Input";
