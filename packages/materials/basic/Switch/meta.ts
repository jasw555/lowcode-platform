import type { JsonObject, MaterialMeta } from "@low-code/core";
import { z } from "zod";
import {
  LEAF_NESTING_RULES,
  STANDARD_EDITOR_BEHAVIORS,
  STANDARD_MATERIAL_CAPABILITIES,
} from "../../metaDefaults";
import switchSource from "./prod.tsx?raw";
import type { SwitchVisualProps } from "./prod";

export interface SwitchMaterialProps extends JsonObject, SwitchVisualProps {
  readonly label: string;
  readonly checked: boolean;
  readonly activeColor: string;
  readonly disabled: boolean;
}

export const switchDefaultProps: SwitchMaterialProps = {
  label: "启用",
  checked: false,
  activeColor: "#1677FF",
  disabled: false,
};

export const switchPropsSchema = z
  .object({
    label: z.string(),
    checked: z.boolean(),
    activeColor: z.string().min(1),
    disabled: z.boolean(),
  })
  .strict();

export const switchMeta = {
  metaVersion: 2,
  componentName: "Switch",
  title: "开关",
  description: "支持键盘交互和自定义主题色的状态开关。",
  category: "表单组件",
  defaultProps: switchDefaultProps,
  defaultLayout: { width: 160, height: 32 },
  propsSchema: switchPropsSchema,
  propsConfig: [
    { propName: "label", label: "标签", setter: "InputSetter" },
    { propName: "checked", label: "默认开启", setter: "SwitchSetter" },
    { propName: "activeColor", label: "开启颜色", setter: "ColorSetter" },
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
    exportName: "Switch",
    fileName: "Switch.tsx",
    source: switchSource,
    dependencies: {},
  },
} as const satisfies MaterialMeta<SwitchMaterialProps>;
