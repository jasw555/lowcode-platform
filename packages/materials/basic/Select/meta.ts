import type { JsonObject, MaterialMeta } from "@low-code/core";
import { z } from "zod";
import {
  LEAF_NESTING_RULES,
  STANDARD_EDITOR_BEHAVIORS,
  STANDARD_MATERIAL_CAPABILITIES,
} from "../../metaDefaults";
import selectSource from "./prod.tsx?raw";
import type { SelectVisualProps } from "./prod";

export interface SelectMaterialProps extends JsonObject, SelectVisualProps {
  readonly label: string;
  readonly value: string;
  readonly placeholder: string;
  readonly options: { label: string; value: string }[];
  readonly disabled: boolean;
}

export const selectDefaultProps: SelectMaterialProps = {
  label: "状态",
  value: "",
  placeholder: "请选择",
  options: [{ label: "进行中", value: "option-1" }, { label: "已完成", value: "option-2" }],
  disabled: false,
};

// 默认 value 可以先于选项配置存在；运行时负责空态解析，但选项值必须非空且唯一。
export const selectPropsSchema = z
  .object({
    label: z.string(),
    value: z.string(),
    placeholder: z.string(),
    options: z.array(z.object({ label: z.string().min(1), value: z.string().min(1) }).strict()).max(100).refine((options: { label: string; value: string }[]): boolean => new Set(options.map((option: { label: string; value: string }): string => option.value)).size === options.length, { message: "选项值不能重复" }),
    disabled: z.boolean(),
  })
  .strict();

export const selectMeta = {
  metaVersion: 2,
  componentName: "Select",
  title: "下拉选择",
  description: "可配置选项的单选下拉框。",
  category: "表单组件",
  defaultProps: selectDefaultProps,
  defaultLayout: { width: 240, height: 40 },
  propsSchema: selectPropsSchema,
  propsConfig: [
    { propName: "label", label: "标签", setter: "InputSetter" },
    { propName: "value", label: "默认值", setter: "InputSetter" },
    { propName: "placeholder", label: "占位提示", setter: "InputSetter" },
    { propName: "options", label: "选项", setter: "JsonSetter" },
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
      description: "将键盘焦点移动到下拉选择。",
      parameters: [],
      returns: "void",
    },
  ],
  exportConfig: {
    exportName: "Select",
    fileName: "Select.tsx",
    source: selectSource,
    dependencies: {},
  },
} as const satisfies MaterialMeta<SelectMaterialProps>;
