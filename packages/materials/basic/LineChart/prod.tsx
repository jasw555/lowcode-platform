import { forwardRef, useEffect, useRef, useState } from "react";
import type { CSSProperties, ForwardedRef, ReactElement } from "react";
import type { EChartsType } from "echarts/core";

type OptionValue = null | string | number | boolean | OptionValue[] | { readonly [key: string]: OptionValue };

export interface LineChartVisualProps {
  readonly option: { readonly [key: string]: OptionValue };
}

export interface LineChartProps extends LineChartVisualProps {
  readonly className?: string;
  readonly style?: CSSProperties;
}

export const LineChart = forwardRef<HTMLDivElement, LineChartProps>(function LineChart(
  { option, className, style }: LineChartProps,
  ref: ForwardedRef<HTMLDivElement>,
): ReactElement {
  const hostRef = useRef<HTMLDivElement>(null);
  const optionRef = useRef(option);
  const renderRef = useRef<(() => void) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const title = Array.isArray(option.title) ? option.title[0] : option.title;
  const label = typeof title === "object" && title !== null && !Array.isArray(title) && typeof title.text === "string"
    ? title.text : "折线图";

  useEffect((): void => {
    optionRef.current = option;
    renderRef.current?.();
  }, [option]);

  useEffect((): (() => void) => {
    let active = true;
    let observer: ResizeObserver | undefined;
    let chart: EChartsType | undefined;
    void import("echarts").then((engine): void => {
      const host = hostRef.current;
      if (!active || host === null) return;
      const render = (): void => {
        if (host.clientWidth === 0 || host.clientHeight === 0) return;
        try {
          chart ??= engine.init(host, undefined, { renderer: "svg" });
          // ECharts 可修改输入对象；隔离 DSL 数据，并让删除配置项确实生效。
          chart.setOption(structuredClone(optionRef.current), { notMerge: true });
          setError(null);
        } catch (cause: unknown) {
          chart?.dispose();
          chart = undefined;
          const message = cause instanceof Error ? cause.message : "请检查 option 内容";
          setError(`图表配置有误：${message}`);
        }
      };
      renderRef.current = render;
      observer = new ResizeObserver((): void => {
        if (chart === undefined) render();
        else if (host.clientWidth > 0 && host.clientHeight > 0) chart.resize();
      });
      observer.observe(host);
      render();
    }).catch((): void => { if (active) setError("图表加载失败，请刷新后重试"); });
    return (): void => {
      active = false;
      renderRef.current = null;
      observer?.disconnect();
      chart?.dispose();
    };
  }, []);

  return (
    <div ref={ref} className={className} style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden", ...style }}>
      <div ref={hostRef} role="img" aria-label={label || "折线图"} style={{ width: "100%", height: "100%" }} />
      {error !== null ? <div role="alert" style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", padding: 16, background: "#fff", color: "#b42318", fontSize: 13, overflow: "auto" }}>{error}</div> : null}
    </div>
  );
});

LineChart.displayName = "LineChart";
