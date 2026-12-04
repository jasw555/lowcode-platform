import { forwardRef, useState } from "react";
import type { ChangeEvent, ChangeEventHandler, CSSProperties, ForwardedRef, ReactElement } from "react";

export interface CheckboxVisualProps {
  readonly label: string;
  readonly checked: boolean;
  readonly disabled: boolean;
}

export interface CheckboxProps extends CheckboxVisualProps {
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly onChange?: ChangeEventHandler<HTMLInputElement>;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, checked, disabled, className, style, onChange }: CheckboxProps,
  ref: ForwardedRef<HTMLInputElement>,
): ReactElement {
  const [draft, setDraft] = useState({ source: checked, value: checked });

  if (draft.source !== checked) {
    setDraft({ source: checked, value: checked });
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>): void {
    setDraft({ source: checked, value: event.currentTarget.checked });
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
        minHeight: 24,
        opacity: disabled ? 0.55 : 1,
        width: "100%",
        ...style,
      }}>

      <input
        ref={ref}
        aria-label={label || "复选框"}
        disabled={disabled}
        checked={draft.value}
        type="checkbox"
        style={{ accentColor: "#1677FF", cursor: disabled ? "not-allowed" : "pointer", flexShrink: 0, height: 16, margin: 0, width: 16 }}
        onChange={handleChange}
      />
      {label ? <span>{label}</span> : null}
    </label>
  );
});

Checkbox.displayName = "Checkbox";
