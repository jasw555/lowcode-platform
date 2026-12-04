import type { JsonObject, MaterialMeta } from "@low-code/core";
import { z } from "zod";
import {
  LEAF_NESTING_RULES,
  STANDARD_EDITOR_BEHAVIORS,
  STANDARD_MATERIAL_CAPABILITIES,
} from "../../metaDefaults";
import dividerSource from "./prod.tsx?raw";
import type { DividerVisualProps } from "./prod";

export interface DividerMaterialProps extends JsonObject, DividerVisualProps {}

export const dividerDefaultProps: DividerMaterialProps = {
  text: "",
  lineStyle: "solid",
  color: "#E5E7EB",
  textColor: "#6B7280",
  thickness: 1,
  fontSize: 14,
};

export const dividerPropsSchema = z.object({
  text: z.string().max(200),
  lineStyle: z.enum(["solid", "dashed", "dotted"]),
  color: z.string().min(1),
  textColor: z.string().min(1),
  thickness: z.number().finite().min(1).max(12),
  fontSize: z.number().finite().min(10).max(72),
}).strict();

export const dividerMeta = {
  metaVersion: 2,
  componentName: "Divider",
  title: "分割线",
  description: "支持文字、线型与颜色配置的水平分割线。",
  category: "布局组件",
  defaultProps: dividerDefaultProps,
  defaultLayout: { width: 320, height: 32 },
  propsSchema: dividerPropsSchema,
  propsConfig: [
    { propName: "text", label: "分割文字", setter: "InputSetter" },
    {
      propName: "lineStyle",
      label: "线条样式",
      setter: "SelectSetter",
      options: [
        { label: "实线", value: "solid" },
        { label: "虚线", value: "dashed" },
        { label: "点线", value: "dotted" },
      ],
    },
    { propName: "color", label: "线条颜色", setter: "ColorSetter" },
    { propName: "textColor", label: "文字颜色", setter: "ColorSetter" },
    { propName: "thickness", label: "线条粗细", setter: "NumberSetter", min: 1, max: 12, step: 1 },
    { propName: "fontSize", label: "字号", setter: "NumberSetter", min: 10, max: 72, step: 1 },
  ],
  eventsConfig: [],
  capabilities: STANDARD_MATERIAL_CAPABILITIES,
  nestingRules: LEAF_NESTING_RULES,
  editorBehaviors: STANDARD_EDITOR_BEHAVIORS,
  methods: [],
  exportConfig: {
    exportName: "Divider",
    fileName: "Divider.tsx",
    source: dividerSource,
    dependencies: {},
  },
} as const satisfies MaterialMeta<DividerMaterialProps>;

