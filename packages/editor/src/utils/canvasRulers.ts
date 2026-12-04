/**
 * 标尺刻度计算与独立参考线存储协议。
 * 刻度仅生成可见范围；本地数据按项目/页面隔离并校验，损坏或不可写的存储不阻断编辑。
 */
export const CANVAS_RULER_SIZE = 24;

export type CanvasGuideAxis = "horizontal" | "vertical";

export interface CanvasGuide {
  readonly id: string;
  readonly axis: CanvasGuideAxis;
  readonly position: number;
}

export interface RulerTick {
  readonly value: number;
  readonly offset: number;
  readonly major: boolean;
}

export interface RulerTickOptions {
  readonly length: number;
  readonly zoom: number;
  readonly origin: number;
  readonly viewportLength: number;
}

/** 选择 1/2/5 系列的主刻度，使其屏幕间距至少约 64px，再只生成可见区内的五等分小刻度。 */
export function createRulerTicks({ length, zoom, origin, viewportLength }: RulerTickOptions): RulerTick[] {
  if (![length, zoom, origin, viewportLength].every(Number.isFinite) || length <= 0 || zoom <= 0) {
    return [];
  }
  const targetInterval = 64 / zoom;
  const magnitude = 10 ** Math.floor(Math.log10(targetInterval));
  const factor = [1, 2, 5, 10].find((candidate: number): boolean => candidate * magnitude >= targetInterval) ?? 10;
  const minorInterval = factor * magnitude / 5;
  const minimum = Math.max(0, (CANVAS_RULER_SIZE - origin) / zoom);
  const maximum = Math.min(length, (viewportLength - origin) / zoom);
  const ticks: RulerTick[] = [];
  for (let index = Math.ceil(minimum / minorInterval); index <= Math.floor(maximum / minorInterval); index += 1) {
    const value = Number((index * minorInterval).toFixed(6));
    ticks.push({ value, offset: origin + value * zoom, major: index % 5 === 0 });
  }
  return ticks;
}

/** 对项目和页面分别编码，避免标识中的分隔符造成存储键碰撞。 */
export function getCanvasGuideStorageKey(projectId: string, pageId: string): string {
  return `low-code:canvas-guides:v1:${encodeURIComponent(projectId)}:${encodeURIComponent(pageId)}`;
}

function isCanvasGuide(value: unknown): value is CanvasGuide {
  return typeof value === "object" && value !== null &&
    "id" in value && typeof value.id === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(value.id) &&
    "axis" in value && (value.axis === "horizontal" || value.axis === "vertical") &&
    "position" in value && typeof value.position === "number" && Number.isFinite(value.position) && value.position >= 0;
}

/** 本地存储是不可信输入：检查版本、数值、轴和重复 ID，并限制单页参考线数量。 */
export function loadCanvasGuides(storage: Pick<Storage, "getItem">, projectId: string, pageId: string): CanvasGuide[] {
  try {
    const stored = storage.getItem(getCanvasGuideStorageKey(projectId, pageId));
    const parsed: unknown = stored === null ? null : JSON.parse(stored);
    if (typeof parsed !== "object" || parsed === null || !("version" in parsed) || parsed.version !== 1 || !("guides" in parsed) || !Array.isArray(parsed.guides)) {
      return [];
    }
    const seen = new Set<string>();
    return parsed.guides.filter((guide: unknown): guide is CanvasGuide => {
      if (!isCanvasGuide(guide) || seen.has(guide.id)) return false;
      seen.add(guide.id);
      return true;
    }).slice(0, 200);
  } catch {
    return [];
  }
}

/** 只持久化已提交的参考线；配额或隐私模式失败时保留当前内存会话。 */
export function saveCanvasGuides(storage: Pick<Storage, "setItem">, projectId: string, pageId: string, guides: readonly CanvasGuide[]): void {
  try {
    storage.setItem(getCanvasGuideStorageKey(projectId, pageId), JSON.stringify({ version: 1, guides }));
  } catch {
    // 存储不可用时仍允许在当前编辑会话中操作参考线。
  }
}
