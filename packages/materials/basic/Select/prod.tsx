import { forwardRef, useState } from "react";
import type { ChangeEvent, ChangeEventHandler, CSSProperties, ForwardedRef, ReactElement } from "react";

export interface SelectVisualProps {
  readonly label: string;
  readonly value: string;
  readonly placeholder: string;
  readonly options: { label: string; value: string }[];
  readonly disabled: boolean;
}

export interface SelectProps extends SelectVisualProps {
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly onChange?: ChangeEventHandler<HTMLSelectElement>;
}

/** 选项可能晚于配置值到达，保留原值以便选项加载后匹配。 */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, value, placeholder, options, disabled, className, style, onChange }: SelectProps,
  ref: ForwardedRef<HTMLSelectElement>,
): ReactElement {
  const configuredValue = options.some((option: { label: string; value: string }): boolean => option.value === value) ? value : "";
  const [draft, setDraft] = useState({ source: value, value: configuredValue, edited: false });
  const sourceChanged = draft.source !== value;
  const selectedOptionRemoved = draft.value !== "" &&
    !options.some((option: { label: string; value: string }): boolean => option.value === draft.value);
  const nextValue = sourceChanged || !draft.edited || selectedOptionRemoved
    ? configuredValue
    : draft.value;

  // 不能仅跟踪 options 引用或默认值是否有效，否则会覆盖仍合法的用户选择。
  if (sourceChanged || draft.value !== nextValue) {
    setDraft({ source: value, value: nextValue, edited: sourceChanged ? false : draft.edited });
  }

  function handleChange(event: ChangeEvent<HTMLSelectElement>): void {
    setDraft({ source: value, value: event.currentTarget.value, edited: true });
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
      <select
        ref={ref}
        aria-label={label || placeholder || "下拉选择"}
        disabled={disabled}
        value={draft.value}
        style={{
          background: disabled ? "#F1F5F9" : "#FFFFFF",
          border: "1px solid #CBD5E1",
          borderRadius: 6,
          boxSizing: "border-box",
          color: "#1E293B",
          cursor: disabled ? "not-allowed" : "pointer",
          flex: 1,
          font: "inherit",
          height: "100%",
          minHeight: 32,
          minWidth: 0,
          padding: "0 10px",
          width: "100%",
        }}
        onChange={handleChange}
      >
        <option value="">{placeholder || "请选择"}</option>
        {options.map((option: { label: string; value: string }): ReactElement => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </label>
  );
});

Select.displayName = "Select";
