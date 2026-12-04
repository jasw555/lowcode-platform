import { forwardRef } from "react";
import type { CSSProperties, ForwardedRef, ReactElement } from "react";

export type ProgressLineCap = "round" | "square";

export interface ProgressVisualProps {
  readonly label: string;
  readonly percent: number;
  readonly showInfo: boolean;
  readonly strokeColor: string;
  readonly trailColor: string;
  readonly strokeWidth: number;
  readonly lineCap: ProgressLineCap;
}

export interface ProgressProps extends ProgressVisualProps {
  readonly className?: string;
  readonly style?: CSSProperties;
}

export const Progress = forwardRef<HTMLDivElement, ProgressProps>(function Progress(
  { label, percent, showInfo, strokeColor, trailColor, strokeWidth, lineCap, className, style }: ProgressProps,
  ref: ForwardedRef<HTMLDivElement>,
): ReactElement {
  const borderRadius = lineCap === "round" ? strokeWidth : 0;
  return (
    <div ref={ref} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}
      className={className} style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", height: "100%", ...style }}>
      <div style={{ flex: 1, minWidth: 0, height: strokeWidth, backgroundColor: trailColor, borderRadius, overflow: "hidden" }}>
        <div style={{ width: `${percent}%`, height: "100%", backgroundColor: strokeColor, borderRadius }} />
      </div>
      {showInfo && <span style={{ flexShrink: 0, color: "#4b5563", fontSize: 14, fontVariantNumeric: "tabular-nums" }}>{percent}%</span>}
    </div>
  );
});

Progress.displayName = "Progress";
