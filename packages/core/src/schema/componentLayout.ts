import { z } from "zod";

/** DSL 布局使用未缩放的 CSS 像素；x/y 相对于直属父容器，编辑器视图缩放与平移不写入此处。 */
export interface ComponentLayout {
  readonly mode: "absolute";
  readonly x: number;
  readonly y: number;
  readonly zIndex?: number | undefined;
  /** 整体不透明度：0 完全透明但仍接收交互，1 完全不透明。 */
  readonly opacity?: number | undefined;
  readonly width?: number | undefined;
  readonly height?: number | undefined;
}

export interface MaterialDefaultLayout {
  readonly width?: number | undefined;
  readonly height?: number | undefined;
}

/** 运行时命令使用的非空局部布局修改；与编辑内核 setLayout 接收的完整布局不同。 */
export interface ComponentLayoutPatch {
  readonly x?: number | undefined;
  readonly y?: number | undefined;
  readonly zIndex?: number | undefined;
  readonly opacity?: number | undefined;
  readonly width?: number | undefined;
  readonly height?: number | undefined;
}

export const componentLayoutSchema = z.strictObject({
  mode: z.literal("absolute"),
  x: z.number().finite().min(0).max(100_000),
  y: z.number().finite().min(0).max(100_000),
  zIndex: z.number().finite().int().min(-9_999).max(9_999).default(0),
  opacity: z.number().finite().min(0).max(1).optional(),
  width: z.number().finite().positive().max(100_000).optional(),
  height: z.number().finite().positive().max(100_000).optional(),
}) satisfies z.ZodType<ComponentLayout>;

export const componentLayoutPatchSchema = z
  .strictObject({
    x: z.number().finite().min(0).max(100_000).optional(),
    y: z.number().finite().min(0).max(100_000).optional(),
    zIndex: z.number().finite().int().min(-9_999).max(9_999).optional(),
    opacity: z.number().finite().min(0).max(1).optional(),
    width: z.number().finite().positive().max(100_000).optional(),
    height: z.number().finite().positive().max(100_000).optional(),
  })
  .refine((patch) => Object.keys(patch).length > 0, {
    message: "布局补丁至少需要一个字段",
  }) satisfies z.ZodType<ComponentLayoutPatch>;
