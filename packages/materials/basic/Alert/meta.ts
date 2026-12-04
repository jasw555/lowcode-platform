import type { JsonObject, MaterialMeta } from "@low-code/core";
import { z } from "zod";
import {
  LEAF_NESTING_RULES,
  STANDARD_EDITOR_BEHAVIORS,
  STANDARD_MATERIAL_CAPABILITIES,
} from "../../metaDefaults";
import alertSource from "./prod.tsx?raw";
import type { AlertVisualProps } from "./prod";

export interface AlertMaterialProps extends JsonObject, AlertVisualProps {}

export const alertDefaultProps: AlertMaterialProps = {
  title: "通知",
  description: "",
  type: "info",
  showIcon: true,
  fontSize: 14,
  borderRadius: 6,
};

export const alertPropsSchema = z.object({
  title: z.string().max(500),
  description: z.string().max(5000),
  type: z.enum(["success", "info", "warning", "error"]),
  showIcon: z.boolean(),
  fontSize: z.number().finite().min(10).max(48),
  borderRadius: z.number().finite().min(0).max(100),
}).strict();

export const alertMeta = {
  metaVersion: 2,
  componentName: "Alert",
  title: "提示信息",
  description: "展示成功、信息、警告或错误提示，支持辅助描述。",
  category: "反馈组件",
  defaultProps: alertDefaultProps,
  defaultLayout: { width: 400, height: 96 },
  propsSchema: alertPropsSchema,
  propsConfig: [
    { propName: "title", label: "提示标题", setter: "InputSetter" },
    { propName: "description", label: "描述信息", setter: "InputSetter" },
    {
      propName: "type",
      label: "提示类型",
      setter: "SelectSetter",
      options: [
        { label: "成功", value: "success" },
        { label: "信息", value: "info" },
        { label: "警告", value: "warning" },
        { label: "错误", value: "error" },
      ],
    },
    { propName: "showIcon", label: "显示图标", setter: "SwitchSetter" },
    { propName: "fontSize", label: "字号", setter: "NumberSetter", min: 10, max: 48, step: 1 },
    { propName: "borderRadius", label: "圆角", setter: "NumberSetter", min: 0, max: 100, step: 1 },
  ],
  eventsConfig: [],
  capabilities: STANDARD_MATERIAL_CAPABILITIES,
  nestingRules: LEAF_NESTING_RULES,
  editorBehaviors: STANDARD_EDITOR_BEHAVIORS,
  methods: [],
  exportConfig: {
    exportName: "Alert",
    fileName: "Alert.tsx",
    source: alertSource,
    dependencies: {},
  },
} as const satisfies MaterialMeta<AlertMaterialProps>;
