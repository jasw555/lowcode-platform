import type { JsonObject, MaterialMeta } from "@low-code/core";
import { z } from "zod";
import {
  LEAF_NESTING_RULES,
  STANDARD_EDITOR_BEHAVIORS,
  STANDARD_MATERIAL_CAPABILITIES,
} from "../../metaDefaults";
import numberInputSource from "./prod.tsx?raw";
import type { NumberInputVisualProps } from "./prod";

export interface NumberInputMaterialProps extends JsonObject, NumberInputVisualProps {
  readonly label: string;
  readonly value: number;
  readonly placeholder: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly disabled: boolean;
}

export const numberInputDefaultProps: NumberInputMaterialProps = {
  label: "数量",
  value: 0,
  placeholder: "请输入数量",
  min: 0,
  max: 100,
  step: 1,
  disabled: false,
};

export const numberInputPropsSchema = z
  .object({
    label: z.string(),
    value: z.number().finite(),
    placeholder: z.string(),
    min: z.number().finite(),
    max: z.number().finite(),
    step: z.number().finite().positive(),
    disabled: z.boolean(),
  })
  .strict()
  .refine((props: NumberInputMaterialProps): boolean => props.min <= props.max, { message: "最小值不能大于最大值", path: ["min"] })
  .refine((props: NumberInputMaterialProps): boolean => props.value >= props.min && props.value <= props.max, { message: "默认值必须在最小值和最大值之间", path: ["value"] });

export const numberInputMeta = {
  metaVersion: 2,
  componentName: "NumberInput",
  title: "数字输入",
  description: "支持步进和范围约束的原生数字输入控件。",
  category: "表单组件",
  defaultProps: numberInputDefaultProps,
  defaultLayout: { width: 180, height: 40 },
  propsSchema: numberInputPropsSchema,
  propsConfig: [
    { propName: "label", label: "标签", setter: "InputSetter" },
    { propName: "value", label: "默认值", setter: "NumberSetter" },
    { propName: "placeholder", label: "占位提示", setter: "InputSetter" },
    { propName: "min", label: "最小值", setter: "NumberSetter" },
    { propName: "max", label: "最大值", setter: "NumberSetter" },
    { propName: "step", label: "步长", setter: "NumberSetter", min: 0.01, step: 1 },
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
      description: "将键盘焦点移动到数字输入。",
      parameters: [],
      returns: "void",
    },
  ],
  exportConfig: {
    exportName: "NumberInput",
    fileName: "NumberInput.tsx",
    source: numberInputSource,
    dependencies: {},
  },
} as const satisfies MaterialMeta<NumberInputMaterialProps>;
