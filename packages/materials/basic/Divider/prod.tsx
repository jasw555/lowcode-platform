import { forwardRef } from "react";
import type { CSSProperties, ForwardedRef, ReactElement } from "react";

export type DividerLineStyle = "solid" | "dashed" | "dotted";

export interface DividerVisualProps {
  readonly text: string;
  readonly lineStyle: DividerLineStyle;
  readonly color: string;
  readonly textColor: string;
  readonly thickness: number;
  readonly fontSize: number;
}

export interface DividerProps extends DividerVisualProps {
  readonly className?: string;
  readonly style?: CSSProperties;
}

export const Divider = forwardRef<HTMLDivElement, DividerProps>(function Divider(
  { text, lineStyle, color, textColor, thickness, fontSize, className, style }: DividerProps,
  ref: ForwardedRef<HTMLDivElement>,
): ReactElement {
  const lineStyleValue: CSSProperties = { flex: 1, minWidth: 0, borderTop: `${thickness}px ${lineStyle} ${color}` };
  return (
    <div
      ref={ref}
      role="separator"
      aria-orientation="horizontal"
      className={className}
      style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", height: "100%", color: textColor, fontSize, ...style }}
    >
      <span style={lineStyleValue} />
      {text.length > 0 && <><span style={{ overflowWrap: "anywhere" }}>{text}</span><span style={lineStyleValue} /></>}
    </div>
  );
});

Divider.displayName = "Divider";
