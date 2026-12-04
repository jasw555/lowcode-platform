import type { JsonObject, MaterialMeta } from "@low-code/core";
import { z } from "zod";
import {
  LEAF_NESTING_RULES,
  STANDARD_EDITOR_BEHAVIORS,
  STANDARD_MATERIAL_CAPABILITIES,
} from "../../metaDefaults";
import progressSource from "./prod.tsx?raw";
import type { ProgressVisualProps } from "./prod";

export interface ProgressMaterialProps extends JsonObject, ProgressVisualProps {}

export const progressDefaultProps: ProgressMaterialProps = {
  label: "完成进度",
  percent: 60,
  showInfo: true,
  strokeColor: "#1677FF",
  trailColor: "#F0F0F0",
  strokeWidth: 10,
  lineCap: "round",
};

export const progressPropsSchema = z.object({
  label: z.string().min(1).max(200),
  percent: z.number().finite().min(0).max(100),
  showInfo: z.boolean(),
  strokeColor: z.string().min(1),
  trailColor: z.string().min(1),
  strokeWidth: z.number().finite().min(1).max(48),
  lineCap: z.enum(["round", "square"]),
}).strict();

export const progressMeta = {
  metaVersion: 2,
  componentName: "Progress",
  title: "进度条",
  description: "展示 0 到 100 的完成百分比，支持颜色和线宽配置。",
  category: "反馈组件",
  defaultProps: progressDefaultProps,
  defaultLayout: { width: 320, height: 36 },
  propsSchema: progressPropsSchema,
  propsConfig: [
    { propName: "label", label: "无障碍名称", setter: "InputSetter" },
    { propName: "percent", label: "完成百分比", setter: "NumberSetter", min: 0, max: 100, step: 1 },
    { propName: "showInfo", label: "显示百分比", setter: "SwitchSetter" },
    { propName: "strokeColor", label: "进度颜色", setter: "ColorSetter" },
    { propName: "trailColor", label: "轨道颜色", setter: "ColorSetter" },
    { propName: "strokeWidth", label: "进度条高度", setter: "NumberSetter", min: 1, max: 48, step: 1 },
    {
      propName: "lineCap",
      label: "端点样式",
      setter: "SelectSetter",
      options: [
        { label: "圆角", value: "round" },
        { label: "方角", value: "square" },
      ],
    },
  ],
  eventsConfig: [],
  capabilities: STANDARD_MATERIAL_CAPABILITIES,
  nestingRules: LEAF_NESTING_RULES,
  editorBehaviors: STANDARD_EDITOR_BEHAVIORS,
  methods: [],
  exportConfig: {
    exportName: "Progress",
    fileName: "Progress.tsx",
    source: progressSource,
    dependencies: {},
  },
} as const satisfies MaterialMeta<ProgressMaterialProps>;

