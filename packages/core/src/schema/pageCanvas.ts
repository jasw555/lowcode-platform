import { z } from "zod";

export const PAGE_CANVAS_LIMITS = {
  minWidth: 320,
  maxWidth: 3840,
  minHeight: 320,
  maxHeight: 5000,
} as const;

export const DEFAULT_PAGE_CANVAS = {
  width: 1024,
  height: 768,
} as const;

export interface PageCanvas {
  readonly width: number;
  readonly height: number;
}

export const pageCanvasSchema = z.strictObject({
  width: z
    .number()
    .finite()
    .int()
    .min(PAGE_CANVAS_LIMITS.minWidth)
    .max(PAGE_CANVAS_LIMITS.maxWidth),
  height: z
    .number()
    .finite()
    .int()
    .min(PAGE_CANVAS_LIMITS.minHeight)
    .max(PAGE_CANVAS_LIMITS.maxHeight),
}) satisfies z.ZodType<PageCanvas>;

