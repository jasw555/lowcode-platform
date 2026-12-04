import type { JsonObject, MaterialMeta } from "@low-code/core";
import { z } from "zod";
import {
  LEAF_NESTING_RULES,
  STANDARD_EDITOR_BEHAVIORS,
  STANDARD_MATERIAL_CAPABILITIES,
} from "../../metaDefaults";
import textSource from "./prod.tsx?raw";
import type { TextAlign, TextTag, TextVisualProps } from "./prod";

export interface TextMaterialProps extends JsonObject, TextVisualProps {
  readonly text: string;
  readonly tag: TextTag;
  readonly fontSize: number;
  readonly fontWeight: number;
  readonly color: string;
  readonly textAlign: TextAlign;
}

export const textDefaultProps: TextMaterialProps = {
  text: "文本",
  tag: "p",
  fontSize: 16,
  fontWeight: 400,
  color: "#1F1F1F",
  textAlign: "left",
};

export const textPropsSchema = z
  .object({
    text: z.string(),
    tag: z.enum(["span", "p", "h1", "h2", "h3"]),
    fontSize: z.number().finite().min(8).max(240),
    fontWeight: z.number().finite().int().min(100).max(900),
    color: z.string().min(1),
    textAlign: z.enum(["left", "center", "right"]),
  })
  .strict();

export const textMeta = {
  metaVersion: 2,
  componentName: "Text",
  title: "文本",
  description: "支持字体、颜色和对齐方式的文本组件。",
  category: "基础组件",
  defaultProps: textDefaultProps,
  defaultLayout: { width: 200 },
  propsSchema: textPropsSchema,
  propsConfig: [
    {
      propName: "text",
      label: "内容",
      setter: "InputSetter",
      placeholder: "请输入文本内容",
    },
    {
      propName: "tag",
      label: "标签",
      setter: "SelectSetter",
      options: [
        { label: "行内文本", value: "span" },
        { label: "段落", value: "p" },
        { label: "一级标题", value: "h1" },
        { label: "二级标题", value: "h2" },
        { label: "三级标题", value: "h3" },
      ],
    },
    {
      propName: "fontSize",
      label: "字号",
      setter: "NumberSetter",
      min: 8,
      max: 240,
      step: 1,
    },
    {
      propName: "fontWeight",
      label: "字重",
      setter: "SelectSetter",
      options: [
        { label: "细体", value: 300 },
        { label: "常规", value: 400 },
        { label: "中等", value: 500 },
        { label: "粗体", value: 700 },
      ],
    },
    {
      propName: "color",
      label: "文字颜色",
      setter: "ColorSetter",
    },
    {
      propName: "textAlign",
      label: "对齐方式",
      setter: "SelectSetter",
      options: [
        { label: "左对齐", value: "left" },
        { label: "居中", value: "center" },
        { label: "右对齐", value: "right" },
      ],
    },
  ],
  eventsConfig: [],
  capabilities: STANDARD_MATERIAL_CAPABILITIES,
  nestingRules: LEAF_NESTING_RULES,
  editorBehaviors: STANDARD_EDITOR_BEHAVIORS,
  methods: [],
  exportConfig: {
    exportName: "Text",
    fileName: "Text.tsx",
    source: textSource,
    dependencies: {
      "@emotion/react": "11.14.0",
      "@emotion/styled": "11.14.1",
    },
  },
} as const satisfies MaterialMeta<TextMaterialProps>;
