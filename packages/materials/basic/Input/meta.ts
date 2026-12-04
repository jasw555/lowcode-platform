import type { JsonObject, MaterialMeta } from "@low-code/core";
import { z } from "zod";
import {
  LEAF_NESTING_RULES,
  STANDARD_EDITOR_BEHAVIORS,
  STANDARD_MATERIAL_CAPABILITIES,
} from "../../metaDefaults";
import inputSource from "./prod.tsx?raw";
import type { InputVisualProps } from "./prod";

export interface InputMaterialProps extends JsonObject, InputVisualProps {
  readonly label: string;
  readonly value: string;
  readonly placeholder: string;
  readonly type: "text" | "password" | "email";
  readonly disabled: boolean;
}

export const inputDefaultProps: InputMaterialProps = {
  label: "姓名",
  value: "",
  placeholder: "请输入姓名",
  type: "text",
  disabled: false,
};

export const inputPropsSchema = z
  .object({
    label: z.string(),
    value: z.string(),
    placeholder: z.string(),
    type: z.enum(["text", "password", "email"]),
    disabled: z.boolean(),
  })
  .strict();

export const inputMeta = {
  metaVersion: 2,
  componentName: "Input",
  title: "输入框",
  description: "支持文本、密码和邮箱输入的表单控件。",
  category: "表单组件",
  defaultProps: inputDefaultProps,
  defaultLayout: { width: 240, height: 40 },
  propsSchema: inputPropsSchema,
  propsConfig: [
    { propName: "label", label: "标签", setter: "InputSetter" },
    { propName: "value", label: "默认值", setter: "InputSetter" },
    { propName: "placeholder", label: "占位提示", setter: "InputSetter" },
    { propName: "type", label: "输入类型", setter: "SelectSetter", options: [{ label: "文本", value: "text" }, { label: "密码", value: "password" }, { label: "邮箱", value: "email" }] },
    { propName: "disabled", label: "禁用", setter: "SwitchSetter" },
  ],
  eventsConfig: [
    { eventName: "change", label: "值变更", setter: "EventSetter", propName: "onChange" },
  ],
  capabilities: STANDARD_MATERIAL_CAPABILITIES,
  nestingRules: LEAF_NESTING_RULES,
  editorBehaviors: STANDARD_EDITOR_BEHAVIORS,
  methods: [
    {
      name: "focus",
      label: "聚焦",
      description: "将键盘焦点移动到输入框。",
      parameters: [],
      returns: "void",
    },
  ],
  exportConfig: {
    exportName: "Input",
    fileName: "Input.tsx",
    source: inputSource,
    dependencies: {},
  },
} as const satisfies MaterialMeta<InputMaterialProps>;
