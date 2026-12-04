import { forwardRef, useState } from "react";
import type { ChangeEvent, ChangeEventHandler, CSSProperties, ForwardedRef, ReactElement } from "react";

export interface NumberInputVisualProps {
  readonly label: string;
  readonly value: number;
  readonly placeholder: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly disabled: boolean;
}

export interface NumberInputProps extends NumberInputVisualProps {
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly onChange?: ChangeEventHandler<HTMLInputElement>;
}

/** 用字符串保存输入草稿，允许清空或暂时输入不完整的小数。 */
export const NumberInput = forwardRef<HTMLInputElement, NumberInputProps>(function NumberInput(
  { label, value, placeholder, min, max, step, disabled, className, style, onChange }: NumberInputProps,
  ref: ForwardedRef<HTMLInputElement>,
): ReactElement {
  const [draft, setDraft] = useState({ source: value, value: String(value) });

  if (draft.source !== value) {
    setDraft({ source: value, value: String(value) });
  }

  const numericDraft = Number(draft.value);
  const outOfRange = draft.value !== "" && (numericDraft < min || numericDraft > max);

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
        aria-label={label || placeholder || "数字输入"}
        aria-invalid={outOfRange}
        disabled={disabled}
        placeholder={placeholder}
        value={draft.value}
        max={max}
        min={min}
        step={step}
        type="number"
        title={`数值须在 ${min} 到 ${max} 之间，步长为 ${step}`}
        style={{
          background: disabled ? "#F1F5F9" : "#FFFFFF",
          border: `1px solid ${outOfRange ? "#EF4444" : "#CBD5E1"}`,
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

NumberInput.displayName = "NumberInput";
