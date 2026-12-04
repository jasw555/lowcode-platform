import type { JsonObject, MaterialMeta } from "@low-code/core";
import { z } from "zod";
import {
  LEAF_NESTING_RULES,
  STANDARD_EDITOR_BEHAVIORS,
  STANDARD_MATERIAL_CAPABILITIES,
} from "../../metaDefaults";
import textAreaSource from "./prod.tsx?raw";
import type { TextAreaVisualProps } from "./prod";

export interface TextAreaMaterialProps extends JsonObject, TextAreaVisualProps {
  readonly label: string;
  readonly value: string;
  readonly placeholder: string;
  readonly rows: number;
  readonly disabled: boolean;
}

export const textAreaDefaultProps: TextAreaMaterialProps = {
  label: "备注",
  value: "",
  placeholder: "请输入备注",
  rows: 3,
  disabled: false,
};

export const textAreaPropsSchema = z
  .object({
    label: z.string(),
    value: z.string(),
    placeholder: z.string(),
    rows: z.number().finite().int().min(1).max(30),
    disabled: z.boolean(),
  })
  .strict();

export const textAreaMeta = {
  metaVersion: 2,
  componentName: "TextArea",
  title: "多行文本",
  description: "输入多行备注或说明，支持配置行数。",
  category: "表单组件",
  defaultProps: textAreaDefaultProps,
  defaultLayout: { width: 280, height: 100 },
  propsSchema: textAreaPropsSchema,
  propsConfig: [
    { propName: "label", label: "标签", setter: "InputSetter" },
    { propName: "value", label: "默认值", setter: "InputSetter" },
    { propName: "placeholder", label: "占位提示", setter: "InputSetter" },
    { propName: "rows", label: "行数", setter: "NumberSetter", min: 1, max: 30, step: 1 },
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
      description: "将键盘焦点移动到多行文本。",
      parameters: [],
      returns: "void",
    },
  ],
  exportConfig: {
    exportName: "TextArea",
    fileName: "TextArea.tsx",
    source: textAreaSource,
    dependencies: {},
  },
} as const satisfies MaterialMeta<TextAreaMaterialProps>;
