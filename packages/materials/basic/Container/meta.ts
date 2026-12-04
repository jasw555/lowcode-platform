import type { JsonObject, MaterialMeta } from "@low-code/core";
import { z } from "zod";
import {
  CONTAINER_NESTING_RULES,
  STANDARD_EDITOR_BEHAVIORS,
  STANDARD_MATERIAL_CAPABILITIES,
} from "../../metaDefaults";
import containerSource from "./prod.tsx?raw";
import type {
  ContainerAlignItems,
  ContainerBackgroundSize,
  ContainerDirection,
  ContainerJustifyContent,
  ContainerVisualProps,
} from "./prod";

export interface ContainerMaterialProps extends JsonObject, ContainerVisualProps {
  readonly direction: ContainerDirection;
  readonly gap: number;
  readonly padding: number;
  readonly backgroundColor: string;
  readonly backgroundImage: string;
  readonly backgroundSize: ContainerBackgroundSize;
  readonly minHeight: number;
  readonly alignItems: ContainerAlignItems;
  readonly justifyContent: ContainerJustifyContent;
}

export const containerDefaultProps: ContainerMaterialProps = {
  direction: "column",
  gap: 12,
  padding: 16,
  backgroundColor: "#FFFFFF",
  backgroundImage: "",
  backgroundSize: "cover",
  minHeight: 120,
  alignItems: "stretch",
  justifyContent: "flex-start",
};

export const containerPropsSchema = z
  .object({
    direction: z.enum(["row", "column"]),
    gap: z.number().finite().min(0).max(200),
    padding: z.number().finite().min(0).max(240),
    backgroundColor: z.string().min(1),
    backgroundImage: z.string().default(""),
    backgroundSize: z.enum(["cover", "contain", "stretch", "auto"]).default("cover"),
    minHeight: z.number().finite().min(0).max(5000),
    alignItems: z.enum(["stretch", "flex-start", "center", "flex-end"]),
    justifyContent: z.enum([
      "flex-start",
      "center",
      "flex-end",
      "space-between",
      "space-around",
    ]),
  })
  .strict();

export const containerMeta = {
  metaVersion: 2,
  componentName: "Container",
  title: "容器",
  description: "可接收子组件的自由布局容器。",
  category: "布局组件",
  defaultProps: containerDefaultProps,
  defaultLayout: { width: 320, height: 200 },
  propsSchema: containerPropsSchema,
  propsConfig: [
    {
      propName: "direction",
      label: "排列方向",
      setter: "SelectSetter",
      options: [
        { label: "横向", value: "row" },
        { label: "纵向", value: "column" },
      ],
    },
    {
      propName: "gap",
      label: "元素间距",
      setter: "NumberSetter",
      min: 0,
      max: 200,
      step: 1,
    },
    {
      propName: "padding",
      label: "内边距",
      setter: "NumberSetter",
      min: 0,
      max: 240,
      step: 1,
    },
    {
      propName: "backgroundColor",
      label: "背景颜色",
      setter: "ColorSetter",
    },
    {
      propName: "backgroundImage",
      label: "背景图片",
      setter: "ImageSetter",
      placeholder: "请输入图片 URL 或 Data URL",
    },
    {
      propName: "backgroundSize",
      label: "图片填充",
      setter: "SelectSetter",
      options: [
        { label: "覆盖容器", value: "cover" },
        { label: "完整显示", value: "contain" },
        { label: "拉伸铺满", value: "stretch" },
        { label: "原始尺寸", value: "auto" },
      ],
    },
    {
      propName: "minHeight",
      label: "最小高度",
      setter: "NumberSetter",
      min: 0,
      max: 5000,
      step: 4,
    },
    {
      propName: "alignItems",
      label: "交叉轴对齐",
      setter: "SelectSetter",
      options: [
        { label: "拉伸", value: "stretch" },
        { label: "起点", value: "flex-start" },
        { label: "居中", value: "center" },
        { label: "终点", value: "flex-end" },
      ],
    },
    {
      propName: "justifyContent",
      label: "主轴对齐",
      setter: "SelectSetter",
      options: [
        { label: "起点", value: "flex-start" },
        { label: "居中", value: "center" },
        { label: "终点", value: "flex-end" },
        { label: "两端对齐", value: "space-between" },
        { label: "环绕分布", value: "space-around" },
      ],
    },
  ],
  eventsConfig: [],
  capabilities: STANDARD_MATERIAL_CAPABILITIES,
  nestingRules: CONTAINER_NESTING_RULES,
  editorBehaviors: STANDARD_EDITOR_BEHAVIORS,
  methods: [],
  exportConfig: {
    exportName: "Container",
    fileName: "Container.tsx",
    source: containerSource,
    dependencies: {
      "@emotion/react": "11.14.0",
      "@emotion/styled": "11.14.1",
    },
  },
} as const satisfies MaterialMeta<ContainerMaterialProps>;
