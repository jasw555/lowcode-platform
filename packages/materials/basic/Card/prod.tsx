import { forwardRef } from "react";
import type { CSSProperties, ForwardedRef, ReactElement, ReactNode } from "react";

export interface CardVisualProps {
  readonly title: string;
  readonly showTitle: boolean;
  readonly backgroundColor: string;
  readonly borderColor: string;
  readonly borderRadius: number;
  readonly shadow: boolean;
}

export interface CardProps extends CardVisualProps {
  readonly children?: ReactNode;
  readonly className?: string;
  readonly style?: CSSProperties;
}

/** 标题脱离文档流，子节点坐标始终以整张卡片为原点。 */
export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  { title, showTitle, backgroundColor, borderColor, borderRadius, shadow, children, className, style }: CardProps,
  ref: ForwardedRef<HTMLDivElement>,
): ReactElement {
  return (
    <div
      ref={ref}
      className={className}
      style={{
        position: "relative", isolation: "isolate", boxSizing: "border-box",
        width: "100%", height: "100%", minWidth: 0, minHeight: 0,
        backgroundColor, border: `1px solid ${borderColor}`, borderRadius,
        boxShadow: shadow ? "0 4px 16px rgb(15 23 42 / 8%)" : "none",
        ...style,
      }}
    >
      {showTitle && (
        <h3 style={{
          position: "absolute", top: 0, left: 0, right: 0, margin: 0,
          padding: "14px 18px", borderBottom: `1px solid ${borderColor}`,
          fontSize: 16, fontWeight: 600, lineHeight: "24px", color: "#1f2937",
          overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
          pointerEvents: "none",
        }}>{title}</h3>
      )}
      {children}
    </div>
  );
});

Card.displayName = "Card";
