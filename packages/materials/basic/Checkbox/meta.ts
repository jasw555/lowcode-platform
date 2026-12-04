import type { JsonObject, MaterialMeta } from "@low-code/core";
import { z } from "zod";
import {
  LEAF_NESTING_RULES,
  STANDARD_EDITOR_BEHAVIORS,
  STANDARD_MATERIAL_CAPABILITIES,
} from "../../metaDefaults";
import checkboxSource from "./prod.tsx?raw";
import type { CheckboxVisualProps } from "./prod";

export interface CheckboxMaterialProps extends JsonObject, CheckboxVisualProps {
  readonly label: string;
  readonly checked: boolean;
  readonly disabled: boolean;
}

export const checkboxDefaultProps: CheckboxMaterialProps = {
  label: "同意此选项",
  checked: false,
  disabled: false,
};

export const checkboxPropsSchema = z
  .object({
    label: z.string(),
    checked: z.boolean(),
    disabled: z.boolean(),
  })
  .strict();

export const checkboxMeta = {
  metaVersion: 2,
  componentName: "Checkbox",
  title: "复选框",
  description: "支持勾选状态和变更事件的复选框。",
  category: "表单组件",
  defaultProps: checkboxDefaultProps,
  defaultLayout: { width: 200, height: 32 },
  propsSchema: checkboxPropsSchema,
  propsConfig: [
    { propName: "label", label: "标签", setter: "InputSetter" },
    { propName: "checked", label: "默认选中", setter: "SwitchSetter" },
    { propName: "disabled", label: "禁用", setter: "SwitchSetter" },
  ],
  eventsConfig: [
    { eventName: "change", label: "值变更", setter: "EventSetter", propName: "onChange" },
  ],
  capabilities: STANDARD_MATERIAL_CAPABILITIES,
  nestingRules: LEAF_NESTING_RULES,
  editorBehaviors: STANDARD_EDITOR_BEHAVIORS,
  methods: [],
  exportConfig: {
    exportName: "Checkbox",
    fileName: "Checkbox.tsx",
    source: checkboxSource,
    dependencies: {},
  },
} as const satisfies MaterialMeta<CheckboxMaterialProps>;
