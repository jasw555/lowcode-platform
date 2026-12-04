import type { JsonObject, MaterialMeta } from "@low-code/core";
import { z } from "zod";
import {
  CONTAINER_NESTING_RULES,
  STANDARD_EDITOR_BEHAVIORS,
  STANDARD_MATERIAL_CAPABILITIES,
} from "../../metaDefaults";
import cardSource from "./prod.tsx?raw";
import type { CardVisualProps } from "./prod";

export interface CardMaterialProps extends JsonObject, CardVisualProps {}

export const cardDefaultProps: CardMaterialProps = {
  title: "卡片标题",
  showTitle: true,
  backgroundColor: "#FFFFFF",
  borderColor: "#E5E7EB",
  borderRadius: 8,
  shadow: false,
};

export const cardPropsSchema = z.object({
  title: z.string().max(200),
  showTitle: z.boolean(),
  backgroundColor: z.string().min(1),
  borderColor: z.string().min(1),
  borderRadius: z.number().finite().min(0).max(100),
  shadow: z.boolean(),
}).strict();

export const cardMeta = {
  metaVersion: 2,
  componentName: "Card",
  title: "卡片",
  description: "带标题、边框和阴影的自由布局卡片，可放入其他物料。",
  category: "布局组件",
  defaultProps: cardDefaultProps,
  defaultLayout: { width: 400, height: 260 },
  propsSchema: cardPropsSchema,
  propsConfig: [
    { propName: "title", label: "标题", setter: "InputSetter" },
    { propName: "showTitle", label: "显示标题", setter: "SwitchSetter" },
    { propName: "backgroundColor", label: "背景颜色", setter: "ColorSetter" },
    { propName: "borderColor", label: "边框颜色", setter: "ColorSetter" },
    { propName: "borderRadius", label: "圆角", setter: "NumberSetter", min: 0, max: 100, step: 1 },
    { propName: "shadow", label: "显示阴影", setter: "SwitchSetter" },
  ],
  eventsConfig: [],
  capabilities: STANDARD_MATERIAL_CAPABILITIES,
  nestingRules: CONTAINER_NESTING_RULES,
  editorBehaviors: STANDARD_EDITOR_BEHAVIORS,
  methods: [],
  exportConfig: {
    exportName: "Card",
    fileName: "Card.tsx",
    source: cardSource,
    dependencies: {},
  },
} as const satisfies MaterialMeta<CardMaterialProps>;

