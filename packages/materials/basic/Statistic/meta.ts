import type { JsonObject, MaterialMeta } from "@low-code/core";
import { z } from "zod";
import {
  LEAF_NESTING_RULES,
  STANDARD_EDITOR_BEHAVIORS,
  STANDARD_MATERIAL_CAPABILITIES,
} from "../../metaDefaults";
import statisticSource from "./prod.tsx?raw";
import type { StatisticVisualProps } from "./prod";

export interface StatisticMaterialProps extends JsonObject, StatisticVisualProps {}

export const statisticDefaultProps: StatisticMaterialProps = {
  title: "累计访问量",
  value: 12345,
  precision: 0,
  prefix: "",
  suffix: "次",
  useGrouping: true,
  valueColor: "#1F2937",
  titleColor: "#6B7280",
  fontSize: 32,
};

export const statisticPropsSchema = z.object({
  title: z.string().max(200),
  value: z.number().finite().min(-1e15).max(1e15),
  precision: z.number().int().min(0).max(6),
  prefix: z.string().max(50),
  suffix: z.string().max(50),
  useGrouping: z.boolean(),
  valueColor: z.string().min(1),
  titleColor: z.string().min(1),
  fontSize: z.number().finite().min(12).max(120),
}).strict();

export const statisticMeta = {
  metaVersion: 2,
  componentName: "Statistic",
  title: "统计数值",
  description: "展示关键数值，支持千分位、小数位、前缀和单位。",
  category: "数据展示",
  defaultProps: statisticDefaultProps,
  defaultLayout: { width: 220, height: 88 },
  propsSchema: statisticPropsSchema,
  propsConfig: [
    { propName: "title", label: "标题", setter: "InputSetter" },
    { propName: "value", label: "数值", setter: "NumberSetter", min: -1000000000000000, max: 1000000000000000, step: 1 },
    { propName: "precision", label: "小数位数", setter: "NumberSetter", min: 0, max: 6, step: 1 },
    { propName: "prefix", label: "数值前缀", setter: "InputSetter" },
    { propName: "suffix", label: "单位后缀", setter: "InputSetter" },
    { propName: "useGrouping", label: "千分位分隔", setter: "SwitchSetter" },
    { propName: "valueColor", label: "数值颜色", setter: "ColorSetter" },
    { propName: "titleColor", label: "标题颜色", setter: "ColorSetter" },
    { propName: "fontSize", label: "数值字号", setter: "NumberSetter", min: 12, max: 120, step: 1 },
  ],
  eventsConfig: [],
  capabilities: STANDARD_MATERIAL_CAPABILITIES,
  nestingRules: LEAF_NESTING_RULES,
  editorBehaviors: STANDARD_EDITOR_BEHAVIORS,
  methods: [],
  exportConfig: {
    exportName: "Statistic",
    fileName: "Statistic.tsx",
    source: statisticSource,
    dependencies: {},
  },
} as const satisfies MaterialMeta<StatisticMaterialProps>;

