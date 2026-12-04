import { forwardRef, useState } from "react";
import type { ChangeEvent, ChangeEventHandler, CSSProperties, ForwardedRef, ReactElement } from "react";

export interface SwitchVisualProps {
  readonly label: string;
  readonly checked: boolean;
  readonly activeColor: string;
  readonly disabled: boolean;
}

export interface SwitchProps extends SwitchVisualProps {
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly onChange?: ChangeEventHandler<HTMLInputElement>;
}

export const Switch = forwardRef<HTMLInputElement, SwitchProps>(function Switch(
  { label, checked, activeColor, disabled, className, style, onChange }: SwitchProps,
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

      <span style={{ display: "inline-flex", flexShrink: 0, height: 22, position: "relative", width: 40 }}>
        <input
        ref={ref}
        aria-label={label || "开关"}
        disabled={disabled}
        checked={draft.value}
        type="checkbox"
        role="switch"
          style={{
            appearance: "none",
            backgroundColor: draft.value ? activeColor : "#CBD5E1",
            border: 0,
            borderRadius: 12,
            cursor: disabled ? "not-allowed" : "pointer",
            height: 22,
            margin: 0,
            transition: "background-color 150ms ease",
            width: 40,
          }}
          onChange={handleChange}
        />
        <span aria-hidden="true" style={{
          backgroundColor: "#FFFFFF",
          borderRadius: "50%",
          boxShadow: "0 1px 3px #0002",
          height: 18,
          left: draft.value ? 20 : 2,
          pointerEvents: "none",
          position: "absolute",
          top: 2,
          transition: "left 150ms ease",
          width: 18,
        }} />
      </span>
      {label ? <span>{label}</span> : null}
    </label>
  );
});

Switch.displayName = "Switch";
