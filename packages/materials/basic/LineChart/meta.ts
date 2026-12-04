import { jsonObjectSchema, type JsonObject, type MaterialMeta } from "@low-code/core";
import { z } from "zod";
import { LEAF_NESTING_RULES, STANDARD_EDITOR_BEHAVIORS, STANDARD_MATERIAL_CAPABILITIES } from "../../metaDefaults";
import chartSource from "./prod.tsx?raw";
import type { LineChartVisualProps } from "./prod";

export interface LineChartMaterialProps extends JsonObject, LineChartVisualProps {}

const legacyPropsSchema = z.object({
  title: z.string().max(200),
  data: z.array(z.object({ name: z.string().min(1).max(100), value: z.number().finite() }).strict()).max(1000),
  seriesName: z.string().min(1).max(100), color: z.string().min(1),
  smooth: z.boolean(), area: z.boolean(),
  textColor: z.string().min(1), backgroundColor: z.string().min(1), showLegend: z.boolean(), showLabel: z.boolean(),
}).strict();

/** 旧页面在读取时转换为标准 option，保留已有数据和样式。 */
function convertLegacyProps({ title, data, seriesName, color, smooth, area, textColor, backgroundColor, showLegend, showLabel }: z.infer<typeof legacyPropsSchema>): LineChartMaterialProps {
  return { option: {
    animation: false, backgroundColor, textStyle: { color: textColor },
    title: { show: title.length > 0, text: title, left: 16, top: 12, textStyle: { color: textColor, fontSize: 16, fontWeight: 600 } },
    tooltip: { trigger: "axis", renderMode: "richText", confine: true },
    legend: { show: showLegend, bottom: 6, type: "scroll", textStyle: { color: textColor } },
    color: [color],
    grid: { top: title ? 64 : 28, left: 18, right: 24, bottom: showLegend ? 48 : 20, containLabel: true },
    xAxis: { type: "category", data: data.map((item): string => item.name),
      axisLabel: { color: textColor, hideOverlap: true }, axisLine: { lineStyle: { color: "#cbd5e1" } }, axisTick: { show: false } },
    yAxis: { type: "value", axisLabel: { color: textColor }, splitLine: { lineStyle: { color: "#e8edf4", type: "dashed" } } },
    series: [{ type: "line", smooth, symbolSize: 7, itemStyle: { color }, lineStyle: { width: 3 }, ...(area ? { areaStyle: { opacity: 0.12 } } : {}), name: seriesName,
      data: data.map((item): number => item.value), label: { show: showLabel, position: "top", color: textColor },
    }],
  } };
}

export const lineChartDefaultProps: LineChartMaterialProps = convertLegacyProps({
  title: "销量趋势",
  data: [{ name: "一月", value: 120 }, { name: "二月", value: 200 }, { name: "三月", value: 150 }, { name: "四月", value: 260 }, { name: "五月", value: 180 }, { name: "六月", value: 320 }],
  seriesName: "销量", color: "#1677FF",
  smooth: true, area: false,
  textColor: "#475569", backgroundColor: "#FFFFFF", showLegend: false, showLabel: false,
});

/** option 只要求 JSON 对象，不裁剪 ECharts 字段；显式 option 优先于旧字段。 */
export const lineChartPropsSchema = z.union([
  z.object({ option: jsonObjectSchema }),
  legacyPropsSchema.transform(convertLegacyProps),
]);

export const lineChartMeta = {
  metaVersion: 2, componentName: "LineChart", title: "折线图",
  description: "使用标准 ECharts option JSON 自由配置图表。",
  category: "图表", defaultProps: lineChartDefaultProps, defaultLayout: { width: 480, height: 300 },
  propsSchema: lineChartPropsSchema,
  propsConfig: [
    { propName: "option", label: "ECharts option", setter: "JsonSetter" },
  ],
  eventsConfig: [], capabilities: STANDARD_MATERIAL_CAPABILITIES, nestingRules: LEAF_NESTING_RULES,
  editorBehaviors: STANDARD_EDITOR_BEHAVIORS, methods: [],
  exportConfig: { exportName: "LineChart", fileName: "LineChart.tsx", source: chartSource, dependencies: { echarts: "6.1.0" } },
} as const satisfies MaterialMeta<LineChartMaterialProps>;
