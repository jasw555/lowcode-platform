import { jsonObjectSchema, type JsonObject, type MaterialMeta } from "@low-code/core";
import { z } from "zod";
import { LEAF_NESTING_RULES, STANDARD_EDITOR_BEHAVIORS, STANDARD_MATERIAL_CAPABILITIES } from "../../metaDefaults";
import chartSource from "./prod.tsx?raw";
import type { PieChartVisualProps } from "./prod";

export interface PieChartMaterialProps extends JsonObject, PieChartVisualProps {}

const legacyPropsSchema = z.object({
  title: z.string().max(200),
  data: z.array(z.object({ name: z.string().min(1).max(100), value: z.number().finite().min(0) }).strict()).max(100),
  colors: z.array(z.string().min(1)).min(1).max(20), innerRadius: z.number().finite().min(0).max(70),
  textColor: z.string().min(1), backgroundColor: z.string().min(1), showLegend: z.boolean(), showLabel: z.boolean(),
}).strict();

/** 旧页面在读取时转换为标准 option，保留已有数据和样式。 */
function convertLegacyProps({ title, data, colors, innerRadius, textColor, backgroundColor, showLegend, showLabel }: z.infer<typeof legacyPropsSchema>): PieChartMaterialProps {
  return { option: {
    animation: false, backgroundColor, textStyle: { color: textColor },
    title: { show: title.length > 0, text: title, left: 16, top: 12, textStyle: { color: textColor, fontSize: 16, fontWeight: 600 } },
    tooltip: { trigger: "item", renderMode: "richText", confine: true },
    legend: { show: showLegend, bottom: 6, type: "scroll", textStyle: { color: textColor } },
    color: colors,
    series: [{ type: "pie", top: title ? 44 : 12, bottom: showLegend ? 40 : 12,
      radius: [`${innerRadius}%`, "76%"], center: ["50%", "50%"],
      stillShowZeroSum: false, data: data.map((item): { name: string; value: number } => ({ name: item.name, value: item.value })),
      label: { show: showLabel, color: textColor, formatter: "{b}: {d}%", alignTo: "edge", edgeDistance: 12 },
      labelLine: { show: showLabel }, avoidLabelOverlap: true,
    }],
  } };
}

export const pieChartDefaultProps: PieChartMaterialProps = convertLegacyProps({
  title: "访问来源",
  data: [{ name: "直接访问", value: 335 }, { name: "搜索引擎", value: 480 }, { name: "社交媒体", value: 180 }, { name: "其他", value: 105 }],
  colors: ["#1677FF", "#52C41A", "#FAAD14", "#722ED1", "#13C2C2"], innerRadius: 0,
  textColor: "#475569", backgroundColor: "#FFFFFF", showLegend: true, showLabel: true,
});

/** option 只要求 JSON 对象，不裁剪 ECharts 字段；显式 option 优先于旧字段。 */
export const pieChartPropsSchema = z.union([
  z.object({ option: jsonObjectSchema }),
  legacyPropsSchema.transform(convertLegacyProps),
]);

export const pieChartMeta = {
  metaVersion: 2, componentName: "PieChart", title: "饼图",
  description: "使用标准 ECharts option JSON 自由配置图表。",
  category: "图表", defaultProps: pieChartDefaultProps, defaultLayout: { width: 480, height: 300 },
  propsSchema: pieChartPropsSchema,
  propsConfig: [
    { propName: "option", label: "ECharts option", setter: "JsonSetter" },
  ],
  eventsConfig: [], capabilities: STANDARD_MATERIAL_CAPABILITIES, nestingRules: LEAF_NESTING_RULES,
  editorBehaviors: STANDARD_EDITOR_BEHAVIORS, methods: [],
  exportConfig: { exportName: "PieChart", fileName: "PieChart.tsx", source: chartSource, dependencies: { echarts: "6.1.0" } },
} as const satisfies MaterialMeta<PieChartMaterialProps>;
