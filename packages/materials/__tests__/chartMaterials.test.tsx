// @vitest-environment jsdom

import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import type { JsonObject } from "@low-code/core";
import { createElement, createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BarChart } from "../basic/BarChart/prod";
import { LineChart } from "../basic/LineChart/prod";
import { PieChart } from "../basic/PieChart/prod";
import { barChartDefaultProps, barChartPropsSchema } from "../basic/BarChart/meta";
import { lineChartDefaultProps, lineChartPropsSchema } from "../basic/LineChart/meta";
import { pieChartDefaultProps, pieChartPropsSchema } from "../basic/PieChart/meta";

const engine = vi.hoisted(() => ({
  init: vi.fn(() => ({ setOption: vi.fn(), resize: vi.fn(), dispose: vi.fn() })),
}));
vi.mock("echarts", () => engine);

class ChartResizeObserver implements ResizeObserver {
  static instances: ChartResizeObserver[] = [];
  observe = vi.fn((target: Element): void => { void target; });
  unobserve = vi.fn((target: Element): void => { void target; });
  disconnect = vi.fn((): void => undefined);
  constructor(readonly callback: ResizeObserverCallback) { ChartResizeObserver.instances.push(this); }
}

beforeEach((): void => {
  engine.init.mockClear();
  ChartResizeObserver.instances = [];
  vi.stubGlobal("ResizeObserver", ChartResizeObserver);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(480);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(300);
});
afterEach((): void => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const legacyProps = {
  title: "旧标题", data: [{ name: "保留数据", value: 42 }], seriesName: "原系列", color: "#123456",
  textColor: "#654321", backgroundColor: "#fafafa", showLegend: true, showLabel: true,
};

describe("ECharts option 与生命周期", () => {
  it.each([
    ["柱状图", barChartPropsSchema, barChartDefaultProps],
    ["折线图", lineChartPropsSchema, lineChartDefaultProps],
    ["饼图", pieChartPropsSchema, pieChartDefaultProps],
  ] as const)("%s 接受自由 option，拒绝非对象和不可序列化数据", (_name, schema, props): void => {
    const option = {
      title: [{ text: "多系列" }], color: ["red", "blue"], backgroundColor: "transparent",
      dataset: { source: [["地区", "收入", "支出"], ["北区", 42, 12]] },
      xAxis: { type: "category" }, yAxis: { type: "value" }, dataZoom: [{ type: "inside" }],
      series: [{ type: "bar", stack: "合计", encode: { x: 0, y: 1 } }, { type: "line", encode: { x: 0, y: 2 } }],
      tooltip: { formatter: "{b}: {c}" }, graphic: { type: "text", style: { text: "备注" } },
    };
    expect(schema.parse({ option })).toEqual({ option });
    expect(schema.parse({ option: {} })).toEqual({ option: {} });
    expect(schema.parse(props)).toEqual(props);
    for (const invalid of [null, [], "{}", { value: Number.NaN }, { formatter: (): string => "函数" }]) {
      expect(schema.safeParse({ option: invalid }).success).toBe(false);
    }
    expect(schema.safeParse({ ...legacyProps, option: [] }).success).toBe(false);
  });

  it("旧柱状图、折线图和饼图转换为 option，显式 option 优先", (): void => {
    expect(barChartPropsSchema.parse(legacyProps).option).toMatchObject({
      title: { text: "旧标题" }, color: ["#123456"], series: [{ name: "原系列", data: [42] }],
    });
    expect(lineChartPropsSchema.parse({ ...legacyProps, smooth: true, area: true }).option).toMatchObject({
      series: [{ smooth: true, areaStyle: { opacity: 0.12 }, data: [42] }],
    });
    const { seriesName, color, ...pieLegacy } = legacyProps;
    expect(pieChartPropsSchema.parse({ ...pieLegacy, colors: [color], innerRadius: 45 }).option).toMatchObject({
      color: [color], series: [{ radius: ["45%", "76%"], data: [{ name: "保留数据", value: 42 }] }],
    });
    expect(seriesName).toBe("原系列");
    expect(barChartPropsSchema.parse({ ...legacyProps, option: { title: { text: "新标题" } } })).toEqual({
      option: { title: { text: "新标题" } },
    });
  });

  it.each(["BarChart", "LineChart", "PieChart"] as const)("%s 原样传递 option，更新不重建且卸载释放", async (name): Promise<void> => {
    const ref = createRef<HTMLDivElement>();
    const element = (option: JsonObject): React.ReactElement => name === "BarChart"
      ? <BarChart option={option} ref={ref} />
      : name === "LineChart" ? <LineChart option={option} ref={ref} /> : <PieChart option={option} ref={ref} />;
    const initial = { title: { text: "初始标题" }, series: [{ type: "scatter", data: [[1, 2]] }] };
    const view = render(element(initial));
    await waitFor((): void => { expect(engine.init).toHaveBeenCalledOnce(); });
    const instance = engine.init.mock.results[0]?.value;
    expect(ref.current?.contains(screen.getByRole("img", { name: "初始标题" }))).toBe(true);
    expect(instance?.setOption).toHaveBeenCalledWith(initial, { notMerge: true });
    expect(instance?.setOption.mock.calls[0]?.[0]).not.toBe(initial);
    const next = { title: [{ text: "已更新标题" }], graphic: { type: "text", style: { text: "无系列也可渲染" } } };
    view.rerender(element(next));
    expect(instance?.setOption).toHaveBeenLastCalledWith(next, { notMerge: true });
    expect(screen.getByRole("img", { name: "已更新标题" })).toBeDefined();
    expect(screen.queryByRole("status")).toBeNull();
    const observer = ChartResizeObserver.instances[0];
    if (observer === undefined) throw new Error("没有观察图表尺寸");
    act((): void => observer.callback([], observer));
    expect(instance?.resize).toHaveBeenCalledOnce();
    expect(engine.init).toHaveBeenCalledOnce();
    view.unmount();
    expect(instance?.dispose).toHaveBeenCalledOnce();
    expect(observer.disconnect).toHaveBeenCalledOnce();
  });

  it("配置错误局部提示，修正后重建并恢复图表", async (): Promise<void> => {
    const view = render(<BarChart {...barChartDefaultProps} />);
    await waitFor((): void => { expect(engine.init).toHaveBeenCalledOnce(); });
    const instance = engine.init.mock.results[0]?.value;
    instance?.setOption.mockImplementationOnce((): never => { throw new Error("缺少坐标轴"); });
    view.rerender(<BarChart option={{ series: [{ type: "bar" }] }} />);
    expect(screen.getByRole("alert").textContent).toContain("缺少坐标轴");
    expect(instance?.dispose).toHaveBeenCalledOnce();
    view.rerender(<BarChart {...barChartDefaultProps} />);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(engine.init).toHaveBeenCalledTimes(2);
  });

  it("模块加载完成前卸载时不创建实例", async (): Promise<void> => {
    render(createElement(BarChart, barChartDefaultProps)).unmount();
    await act(async (): Promise<void> => { await vi.dynamicImportSettled(); });
    expect(engine.init).not.toHaveBeenCalled();
  });
});
