import type { JsonObject, MaterialMeta } from "@low-code/core";
import { z } from "zod";
import {
  LEAF_NESTING_RULES,
  STANDARD_EDITOR_BEHAVIORS,
  STANDARD_MATERIAL_CAPABILITIES,
} from "../../metaDefaults";
import buttonSource from "./prod.tsx?raw";
import type { ButtonSize, ButtonVariant, ButtonVisualProps } from "./prod";

export interface ButtonMaterialProps extends JsonObject, ButtonVisualProps {
  readonly text: string;
  readonly variant: ButtonVariant;
  readonly size: ButtonSize;
  readonly backgroundColor: string;
  readonly textColor: string;
  readonly disabled: boolean;
}

export const buttonDefaultProps: ButtonMaterialProps = {
  text: "按钮",
  variant: "solid",
  size: "medium",
  backgroundColor: "#1677FF",
  textColor: "#FFFFFF",
  disabled: false,
};

export const buttonPropsSchema = z
  .object({
    text: z.string(),
    variant: z.enum(["solid", "outline", "ghost"]),
    size: z.enum(["small", "medium", "large"]),
    backgroundColor: z.string().min(1),
    textColor: z.string().min(1),
    disabled: z.boolean(),
  })
  .strict();

export const buttonMeta = {
  metaVersion: 2,
  componentName: "Button",
  title: "按钮",
  description: "触发点击事件的基础按钮。",
  category: "基础组件",
  defaultProps: buttonDefaultProps,
  defaultLayout: { width: 120 },
  propsSchema: buttonPropsSchema,
  propsConfig: [
    {
      propName: "text",
      label: "文本",
      setter: "InputSetter",
      placeholder: "请输入按钮文本",
    },
    {
      propName: "variant",
      label: "样式",
      setter: "SelectSetter",
      options: [
        { label: "实心", value: "solid" },
        { label: "描边", value: "outline" },
        { label: "幽灵", value: "ghost" },
      ],
    },
    {
      propName: "size",
      label: "尺寸",
      setter: "SelectSetter",
      options: [
        { label: "小", value: "small" },
        { label: "中", value: "medium" },
        { label: "大", value: "large" },
      ],
    },
    {
      propName: "backgroundColor",
      label: "主题色",
      setter: "ColorSetter",
    },
    {
      propName: "textColor",
      label: "文字颜色",
      setter: "ColorSetter",
    },
    {
      propName: "disabled",
      label: "禁用",
      setter: "SwitchSetter",
    },
  ],
  eventsConfig: [
    {
      eventName: "click",
      label: "点击事件",
      setter: "EventSetter",
      propName: "onClick",
    },
  ],
  capabilities: STANDARD_MATERIAL_CAPABILITIES,
  nestingRules: LEAF_NESTING_RULES,
  editorBehaviors: STANDARD_EDITOR_BEHAVIORS,
  methods: [
    {
      name: "focus",
      label: "聚焦",
      description: "将键盘焦点移动到按钮。",
      parameters: [],
      returns: "void",
    },
  ],
  exportConfig: {
    exportName: "Button",
    fileName: "Button.tsx",
    source: buttonSource,
    dependencies: {
      "@emotion/react": "11.14.0",
      "@emotion/styled": "11.14.1",
    },
  },
} as const satisfies MaterialMeta<ButtonMaterialProps>;
