import { forwardRef } from "react";
import type { CSSProperties, ForwardedRef, ReactElement } from "react";

export type AlertType = "success" | "info" | "warning" | "error";

export interface AlertVisualProps {
  readonly title: string;
  readonly description: string;
  readonly type: AlertType;
  readonly showIcon: boolean;
  readonly fontSize: number;
  readonly borderRadius: number;
}

export interface AlertProps extends AlertVisualProps {
  readonly className?: string;
  readonly style?: CSSProperties;
}

interface AlertAppearance {
  readonly color: string;
  readonly background: string;
  readonly border: string;
  readonly symbol: string;
}

const appearances: Record<AlertType, AlertAppearance> = {
  success: { color: "#389e0d", background: "#f6ffed", border: "#b7eb8f", symbol: "✓" },
  info: { color: "#1677ff", background: "#e6f4ff", border: "#91caff", symbol: "i" },
  warning: { color: "#ad6800", background: "#fffbe6", border: "#ffe58f", symbol: "!" },
  error: { color: "#cf1322", background: "#fff2f0", border: "#ffccc7", symbol: "×" },
};

export const Alert = forwardRef<HTMLDivElement, AlertProps>(function Alert(
  { title, description, type, showIcon, fontSize, borderRadius, className, style }: AlertProps,
  ref: ForwardedRef<HTMLDivElement>,
): ReactElement {
  const appearance = appearances[type];
  return (
    <div ref={ref} role={type === "error" || type === "warning" ? "alert" : "status"} className={className} style={{
      display: "flex", gap: 12, alignItems: "flex-start", boxSizing: "border-box",
      width: "100%", height: "100%", padding: "12px 16px", fontSize, borderRadius,
      backgroundColor: appearance.background, border: `1px solid ${appearance.border}`,
      color: "#1f2937", overflow: "auto", ...style,
    }}>
      {showIcon && <span aria-hidden="true" style={{
        display: "inline-flex", flexShrink: 0, alignItems: "center", justifyContent: "center",
        width: "1.3em", height: "1.3em", marginTop: "0.1em", borderRadius: "50%",
        backgroundColor: appearance.color, color: "#ffffff", fontWeight: 700,
      }}>{appearance.symbol}</span>}
      <div style={{ minWidth: 0, overflowWrap: "anywhere", lineHeight: 1.6 }}>
        <div style={{ fontWeight: 600 }}>{title}</div>
        {description.length > 0 && <div style={{ marginTop: 4, color: "#4b5563" }}>{description}</div>}
      </div>
    </div>
  );
});

Alert.displayName = "Alert";
