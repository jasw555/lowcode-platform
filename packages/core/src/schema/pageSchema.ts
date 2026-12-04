import { z } from "zod";

import { componentSchema, type ComponentSchema } from "./componentSchema";
import {
  DEFAULT_PAGE_CANVAS,
  pageCanvasSchema,
  type PageCanvas,
} from "./pageCanvas";

export interface PageSchema {
  readonly schemaVersion: 1;
  readonly id: string;
  readonly title: string;
  readonly canvas: PageCanvas;
  readonly components: ComponentSchema[];
}

export const pageSchemaSchema: z.ZodType<PageSchema> = z.strictObject({
  schemaVersion: z.literal(1),
  id: z.string().min(1, "页面 ID 不能为空"),
  title: z.string(),
  canvas: pageCanvasSchema.default({ ...DEFAULT_PAGE_CANVAS }),
  components: z.array(componentSchema),
});
