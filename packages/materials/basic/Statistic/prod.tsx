import { forwardRef } from "react";
import type { CSSProperties, ForwardedRef, ReactElement } from "react";

export interface StatisticVisualProps {
  readonly title: string;
  readonly value: number;
  readonly precision: number;
  readonly prefix: string;
  readonly suffix: string;
  readonly useGrouping: boolean;
  readonly valueColor: string;
  readonly titleColor: string;
  readonly fontSize: number;
}

export interface StatisticProps extends StatisticVisualProps {
  readonly className?: string;
  readonly style?: CSSProperties;
}

export const Statistic = forwardRef<HTMLDivElement, StatisticProps>(function Statistic(
  { title, value, precision, prefix, suffix, useGrouping, valueColor, titleColor, fontSize, className, style }: StatisticProps,
  ref: ForwardedRef<HTMLDivElement>,
): ReactElement {
  const formattedValue = new Intl.NumberFormat("zh-CN", {
    minimumFractionDigits: precision, maximumFractionDigits: precision, useGrouping,
  }).format(value);
  return (
    <div ref={ref} className={className} style={{ boxSizing: "border-box", width: "100%", height: "100%", overflowWrap: "anywhere", ...style }}>
      <div style={{ marginBottom: 8, color: titleColor, fontSize: 14, lineHeight: 1.5 }}>{title}</div>
      <div style={{ color: valueColor, fontSize, lineHeight: 1.2, fontVariantNumeric: "tabular-nums" }}>
        {prefix.length > 0 && <span style={{ marginRight: 4 }}>{prefix}</span>}
        <span>{formattedValue}</span>
        {suffix.length > 0 && <span style={{ marginLeft: 4, fontSize: "0.6em" }}>{suffix}</span>}
      </div>
    </div>
  );
});

Statistic.displayName = "Statistic";
