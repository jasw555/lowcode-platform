import type { JsonObject, MaterialMeta } from "@low-code/core";
import { z } from "zod";
import {
  LEAF_NESTING_RULES,
  STANDARD_EDITOR_BEHAVIORS,
  STANDARD_MATERIAL_CAPABILITIES,
} from "../../metaDefaults";
import tagSource from "./prod.tsx?raw";
import type { TagVisualProps } from "./prod";

export interface TagMaterialProps extends JsonObject, TagVisualProps {}

export const tagDefaultProps: TagMaterialProps = {
  text: "标签",
  textColor: "#1677FF",
  backgroundColor: "#E6F4FF",
  borderColor: "#91CAFF",
  borderRadius: 4,
  fontSize: 14,
};

export const tagPropsSchema = z.object({
  text: z.string().max(200),
  textColor: z.string().min(1),
  backgroundColor: z.string().min(1),
  borderColor: z.string().min(1),
  borderRadius: z.number().finite().min(0).max(100),
  fontSize: z.number().finite().min(10).max(72),
}).strict();

export const tagMeta = {
  metaVersion: 2,
  componentName: "Tag",
  title: "标签",
  description: "用于状态、分类和关键词展示的彩色标签。",
  category: "数据展示",
  defaultProps: tagDefaultProps,
  defaultLayout: { width: 88, height: 32 },
  propsSchema: tagPropsSchema,
  propsConfig: [
    { propName: "text", label: "标签文本", setter: "InputSetter" },
    { propName: "textColor", label: "文字颜色", setter: "ColorSetter" },
    { propName: "backgroundColor", label: "背景颜色", setter: "ColorSetter" },
    { propName: "borderColor", label: "边框颜色", setter: "ColorSetter" },
    { propName: "borderRadius", label: "圆角", setter: "NumberSetter", min: 0, max: 100, step: 1 },
    { propName: "fontSize", label: "字号", setter: "NumberSetter", min: 10, max: 72, step: 1 },
  ],
  eventsConfig: [],
  capabilities: STANDARD_MATERIAL_CAPABILITIES,
  nestingRules: LEAF_NESTING_RULES,
  editorBehaviors: STANDARD_EDITOR_BEHAVIORS,
  methods: [],
  exportConfig: {
    exportName: "Tag",
    fileName: "Tag.tsx",
    source: tagSource,
    dependencies: {},
  },
} as const satisfies MaterialMeta<TagMaterialProps>;

