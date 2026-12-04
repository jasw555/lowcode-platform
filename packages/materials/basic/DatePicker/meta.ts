import type { JsonObject, MaterialMeta } from "@low-code/core";
import { z } from "zod";
import {
  LEAF_NESTING_RULES,
  STANDARD_EDITOR_BEHAVIORS,
  STANDARD_MATERIAL_CAPABILITIES,
} from "../../metaDefaults";
import datePickerSource from "./prod.tsx?raw";
import type { DatePickerVisualProps } from "./prod";

export interface DatePickerMaterialProps extends JsonObject, DatePickerVisualProps {
  readonly label: string;
  readonly value: string;
  readonly placeholder: string;
  readonly disabled: boolean;
}

export const datePickerDefaultProps: DatePickerMaterialProps = {
  label: "日期",
  value: "",
  placeholder: "请选择日期",
  disabled: false,
};

export const datePickerPropsSchema = z
  .object({
    label: z.string(),
    value: z.union([z.literal(""), z.iso.date()]),
    placeholder: z.string(),
    disabled: z.boolean(),
  })
  .strict();

export const datePickerMeta = {
  metaVersion: 2,
  componentName: "DatePicker",
  title: "日期选择",
  description: "使用浏览器原生日期面板选择日期。",
  category: "表单组件",
  defaultProps: datePickerDefaultProps,
  defaultLayout: { width: 220, height: 40 },
  propsSchema: datePickerPropsSchema,
  propsConfig: [
    { propName: "label", label: "标签", setter: "InputSetter" },
    { propName: "value", label: "默认日期", setter: "InputSetter" },
    { propName: "placeholder", label: "占位提示", setter: "InputSetter" },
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
      description: "将键盘焦点移动到日期选择。",
      parameters: [],
      returns: "void",
    },
  ],
  exportConfig: {
    exportName: "DatePicker",
    fileName: "DatePicker.tsx",
    source: datePickerSource,
    dependencies: {},
  },
} as const satisfies MaterialMeta<DatePickerMaterialProps>;
