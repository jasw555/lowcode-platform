import type { JsonObject, MaterialMeta } from "@low-code/core";
import { z } from "zod";
import {
  LEAF_NESTING_RULES,
  STANDARD_EDITOR_BEHAVIORS,
  STANDARD_MATERIAL_CAPABILITIES,
} from "../../metaDefaults";
import imageSource from "./prod.tsx?raw";
import type { ImageObjectFit, ImageVisualProps } from "./prod";

export interface ImageMaterialProps extends JsonObject, ImageVisualProps {
  readonly src: string;
  readonly alt: string;
  readonly objectFit: ImageObjectFit;
  readonly borderRadius: number;
}

export const imageDefaultProps: ImageMaterialProps = {
  src: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='640' height='360' viewBox='0 0 640 360'%3E%3Crect width='640' height='360' fill='%23E6F4FF'/%3E%3Cpath d='M220 245l70-75 48 48 35-36 67 63H220z' fill='%2391CAFF'/%3E%3Ccircle cx='395' cy='125' r='28' fill='%2369B1FF'/%3E%3C/svg%3E",
  alt: "山形插画",
  objectFit: "cover",
  borderRadius: 8,
};

export const imagePropsSchema = z
  .object({
    src: z.string(),
    alt: z.string(),
    objectFit: z.enum(["cover", "contain", "fill", "none", "scale-down"]),
    borderRadius: z.number().finite().min(0).max(1000),
  })
  .strict();

export const imageMeta = {
  metaVersion: 2,
  componentName: "Image",
  title: "图片",
  description: "支持本地上传、URL 或 Data URL 的图片组件。",
  category: "媒体组件",
  defaultProps: imageDefaultProps,
  defaultLayout: { width: 320, height: 180 },
  propsSchema: imagePropsSchema,
  propsConfig: [
    {
      propName: "src",
      label: "图片地址",
      setter: "ImageSetter",
      placeholder: "请输入图片 URL 或 Data URL",
    },
    {
      propName: "alt",
      label: "替代文本",
      setter: "InputSetter",
      placeholder: "图片无法显示时的说明",
    },
    {
      propName: "objectFit",
      label: "填充方式",
      setter: "SelectSetter",
      options: [
        { label: "覆盖区域", value: "cover" },
        { label: "完整显示", value: "contain" },
        { label: "拉伸铺满", value: "fill" },
        { label: "原始尺寸", value: "none" },
        { label: "自适应缩小", value: "scale-down" },
      ],
    },
    {
      propName: "borderRadius",
      label: "圆角",
      setter: "NumberSetter",
      min: 0,
      max: 1000,
      step: 1,
    },
  ],
  eventsConfig: [],
  capabilities: STANDARD_MATERIAL_CAPABILITIES,
  nestingRules: LEAF_NESTING_RULES,
  editorBehaviors: STANDARD_EDITOR_BEHAVIORS,
  methods: [],
  exportConfig: {
    exportName: "Image",
    fileName: "Image.tsx",
    source: imageSource,
    dependencies: {
      "@emotion/react": "11.14.0",
      "@emotion/styled": "11.14.1",
    },
  },
} as const satisfies MaterialMeta<ImageMaterialProps>;
