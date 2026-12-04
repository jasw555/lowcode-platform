import { openEditor } from "./workspaceHelpers";
import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";

interface Point {
  readonly x: number;
  readonly y: number;
}

interface Bounds extends Point {
  readonly width: number;
  readonly height: number;
}

type GuideAxis = "horizontal" | "vertical";

const projectId = "canvas-tools-project";

function textNode(id: string, text: string, x: number, y: number): object {
  return {
    id, componentName: "Text",
    layout: { mode: "absolute", x, y, width: 180, height: 32 },
    props: { text, tag: "p", fontSize: 16, fontWeight: 400, color: "#000000", textAlign: "left" },
    children: [],
  };
}

function pageSchema(id: string, title: string, components: readonly object[]): object {
  return { schemaVersion: 1, id, title, canvas: { width: 2400, height: 1800 }, components };
}

async function importProject(page: Page, components: readonly object[] = []): Promise<void> {
  await page.locator('header input[type="file"]').setInputFiles({
    name: "canvas-tools.schema.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({
      schemaVersion: 1, id: projectId, title: "画布工具测试",
      pages: [
        { path: "/", page: pageSchema("canvas-home", "首页", components) },
        { path: "/about", page: pageSchema("canvas-about", "关于页", []) },
      ],
    }), "utf8"),
  });
  await expect(page.getByRole("navigation", { name: "页面导航" })
    .getByRole("link", { name: "关于页", exact: true })).toBeVisible();
  await expect(page.getByTestId("preview-frame")).toHaveAttribute("data-canvas-width", "2400");
  await expect(page.frameLocator('[data-testid="preview-frame"]').getByTestId("canvas-root")).toBeVisible();
}

async function bounds(locator: Locator): Promise<Bounds> {
  const value = await locator.boundingBox();
  if (value === null) throw new Error("目标元素没有可见边界");
  return value;
}

async function setZoom(page: Page, zoom: number): Promise<void> {
  await page.locator('.ant-select[aria-label="画布缩放"]').click();
  await page.getByRole("option", { name: `${zoom * 100}%`, exact: true }).click();
  await expect(page.getByTestId("preview-frame")).toHaveAttribute("data-canvas-zoom", String(zoom));
}

async function drag(page: Page, start: Point, end: Point): Promise<void> {
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 16 });
  await page.mouse.up();
}

async function createGuide(page: Page, axis: GuideAxis, position: number): Promise<Locator> {
  const rulerLocator = page.getByTestId(`canvas-ruler-${axis}`);
  // 标尺在视口完成测量前尺寸为零，必须等待布局就绪再计算真实拖动起点。
  await expect(rulerLocator).toBeVisible();
  const ruler = await bounds(rulerLocator);
  const frame = await bounds(page.getByTestId("preview-frame"));
  const zoom = Number(await page.getByTestId("preview-frame").getAttribute("data-canvas-zoom"));
  const start = { x: ruler.x + ruler.width / 2, y: ruler.y + ruler.height / 2 };
  const end = axis === "horizontal"
    ? { x: start.x, y: frame.y + position * zoom }
    : { x: frame.x + position * zoom, y: start.y };
  await drag(page, start, end);
  // 参考线的坐标数据与实际位置分开验证，避免仅确认页面上出现了一条线。
  const result = page.locator(`[data-testid="canvas-guide"][data-axis="${axis}"]`).last();
  await expect(result).toBeVisible();
  await expect.poll(async (): Promise<number> =>
    Math.abs(Number(await result.getAttribute("data-position")) - position)).toBeLessThanOrEqual(1);
  return result;
}

async function expectGuidePosition(page: Page, guide: Locator, axis: GuideAxis, position: number, zoom: number): Promise<void> {
  await expect.poll(async (): Promise<number> => {
    const frame = await bounds(page.getByTestId("preview-frame"));
    const line = await bounds(guide);
    const actual = axis === "horizontal" ? line.y + line.height / 2 : line.x + line.width / 2;
    const expected = (axis === "horizontal" ? frame.y : frame.x) + position * zoom;
    return Math.abs(actual - expected);
  }).toBeLessThanOrEqual(2);
}

async function expectRulerTick(page: Page, axis: GuideAxis, position: number, zoom: number): Promise<void> {
  await expect.poll(async (): Promise<number> => {
    const frame = await bounds(page.getByTestId("preview-frame"));
    const tick = await bounds(page.getByTestId(`canvas-ruler-${axis}`)
      .locator(`[data-ruler-value="${position}"] line`));
    return Math.abs(axis === "horizontal"
      ? tick.x - frame.x - position * zoom
      : tick.y - frame.y - position * zoom);
  }).toBeLessThanOrEqual(2);
}

async function readPosition(node: Locator): Promise<Point> {
  return node.evaluate((element): Point => ({
    x: Number.parseFloat(getComputedStyle(element).left),
    y: Number.parseFloat(getComputedStyle(element).top),
  }));
}

async function readScroll(stage: Locator): Promise<Point> {
  return stage.evaluate((element): Point => ({ x: element.scrollLeft, y: element.scrollTop }));
}

async function exportProject(page: Page): Promise<unknown> {
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出 DSL" }).click();
  const download = await downloading;
  const path = await download.path();
  if (path === null) throw new Error("DSL 未生成下载文件");
  const input: unknown = JSON.parse(await readFile(path, "utf8"));
  return input;
}

async function expectCanvasFits(page: Page): Promise<void> {
  await expect.poll(async (): Promise<boolean> => {
    const viewport = await bounds(page.getByTestId("canvas-stage"));
    const frame = await bounds(page.getByTestId("preview-frame"));
    return frame.x >= viewport.x - 1 && frame.y >= viewport.y - 1
      && frame.x + frame.width <= viewport.x + viewport.width + 1
      && frame.y + frame.height <= viewport.y + viewport.height + 1;
  }).toBe(true);
}

test.use({ viewport: { width: 1440, height: 960 } });

test.beforeEach(async ({ page }): Promise<void> => {
  await openEditor(page);
  await expect(page.getByTestId("editor-app")).toBeVisible();
  await expect(page.frameLocator('[data-testid="preview-frame"]').getByTestId("canvas-root")).toBeVisible();
});

test("缩放支持自定义百分比、失焦提交、非法值恢复和预设选择", async ({ page }): Promise<void> => {
  const input = page.getByRole("combobox", { name: "画布缩放", exact: true });
  const frame = page.getByTestId("preview-frame");
  await input.fill("63.5%");
  await expect(frame).toHaveAttribute("data-canvas-zoom", "1");
  await input.press("Enter");
  await expect(frame).toHaveAttribute("data-canvas-zoom", "0.635");
  await expect(input).toHaveValue("63.5%");
  await input.fill("87");
  await expect(input).toHaveValue("87");
  await input.press("Tab");
  await expect(frame).toHaveAttribute("data-canvas-zoom", "0.87");
  for (const invalid of ["", "abc", "1e2", "-50"]) {
    await input.fill(invalid);
    await input.press("Tab");
    await expect(input).toHaveValue("87%");
    await expect(frame).toHaveAttribute("data-canvas-zoom", "0.87");
  }
  await input.fill("999");
  await input.press("Enter");
  await expect(frame).toHaveAttribute("data-canvas-zoom", "2");
  await input.fill("0");
  await input.press("Enter");
  await expect(frame).toHaveAttribute("data-canvas-zoom", "0.01");
  await input.fill("80");
  await input.press("Escape");
  await input.press("Tab");
  await expect(frame).toHaveAttribute("data-canvas-zoom", "0.01");
  await setZoom(page, 0.5);
  await expect(input).toHaveValue("50%");
  await page.getByRole("button", { name: "放大画布" }).click();
  await expect(input).toHaveValue("75%");
  await input.fill("");
  await input.press("ArrowDown");
  await input.press("Enter");
  await expect(frame).toHaveAttribute("data-canvas-zoom", "0.1");
});

for (const zoom of [1, 0.5]) {
  test(`${zoom * 100}% 缩放滚动后，嵌套组件拖动投影到标尺且结束或取消后清除`, async ({ page }): Promise<void> => {
    await importProject(page, [{
      id: "guide-container", componentName: "Container",
      layout: { mode: "absolute", x: 220, y: 180, width: 600, height: 400 },
      props: { direction: "column", gap: 12, padding: 16, backgroundColor: "#fff", minHeight: 240, alignItems: "stretch", justifyContent: "flex-start" },
      children: [textNode("guide-child", "拖动坐标测试", 60, 80)],
    }]);
    await setZoom(page, zoom);
    await page.getByTestId("canvas-stage").evaluate((element): void => { element.scrollLeft = 60; element.scrollTop = 40; });
    const node = page.frameLocator('[data-testid="preview-frame"]').locator('[data-free-canvas-node-id="guide-child"]');
    const initial = await readPosition(node);
    const nodeBounds = await bounds(node);
    const start = { x: nodeBounds.x + 15, y: nodeBounds.y + 8 };
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + 40, start.y + 25, { steps: 8 });
    const guides = page.getByTestId("canvas-drag-guides");
    await expect(guides).toHaveAttribute("data-node-id", "guide-child");
    // 手势预览按动画帧合并，等最后一次移动落到 DOM 后再比较投影。
    await expect.poll((): Promise<Point> => readPosition(node)).toEqual({ x: initial.x + 40 / zoom, y: initial.y + 25 / zoom });
    const logical = await node.evaluate((element): Point => { const rect = element.getBoundingClientRect(); return { x: Math.round(rect.x), y: Math.round(rect.y) }; });
    await expect(page.getByTestId("canvas-drag-x")).toHaveText(`${logical.x} px`);
    await expect(page.getByTestId("canvas-drag-y")).toHaveText(`${logical.y} px`);
    const workspace = await bounds(page.getByTestId("canvas-workspace"));
    const moved = await bounds(node);
    expect(Number(await guides.locator('line[data-axis="x"]').first().getAttribute("x1")) + workspace.x).toBeCloseTo(moved.x, 0);
    expect(Number(await guides.locator('line[data-axis="y"]').first().getAttribute("y1")) + workspace.y).toBeCloseTo(moved.y, 0);

    await page.mouse.up();
    await expect(guides).toHaveCount(0);
    await expect.poll((): Promise<Point> => readPosition(node)).toEqual({ x: initial.x + 40 / zoom, y: initial.y + 25 / zoom });
    await page.getByRole("button", { name: "撤销", exact: true }).click();
    await expect.poll((): Promise<Point> => readPosition(node)).toEqual(initial);
    const restored = await bounds(node);
    await page.mouse.move(restored.x + 15, restored.y + 8);
    await page.mouse.down();
    await page.mouse.move(restored.x + 55, restored.y + 33, { steps: 8 });
    await expect(guides).toBeVisible();
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect(guides).toHaveCount(0);
    await expect.poll((): Promise<Point> => readPosition(node)).toEqual(initial);
  });
}

test("100% 与 50% 缩放及滚动后，标尺和双向参考线保持画布逻辑坐标", async ({ page }): Promise<void> => {
  await importProject(page);
  const stage = page.getByTestId("canvas-stage");
  await expect(page.getByTestId("canvas-workspace")).toBeVisible();
  const horizontal = await createGuide(page, "horizontal", 300);
  const vertical = await createGuide(page, "vertical", 500);

  for (const zoom of [1, 0.5]) {
    await setZoom(page, zoom);
    await stage.evaluate((element): void => { element.scrollLeft = 0; element.scrollTop = 0; });
    await expectRulerTick(page, "horizontal", 0, zoom);
    await expectRulerTick(page, "vertical", 0, zoom);
    // 页面栏移到左侧后画布更高，50% 下可滚动范围随视口变化；取稳定的内部位置。
    await stage.evaluate((element): void => { element.scrollLeft = 90; element.scrollTop = 60; });
    await expect.poll((): Promise<Point> => readScroll(stage)).toEqual({ x: 90, y: 60 });
    await expectRulerTick(page, "horizontal", 400, zoom);
    await expectRulerTick(page, "vertical", 400, zoom);
    await expectGuidePosition(page, horizontal, "horizontal", 300, zoom);
    await expectGuidePosition(page, vertical, "vertical", 500, zoom);
    await expect(horizontal).toHaveAttribute("data-position", "300");
    await expect(vertical).toHaveAttribute("data-position", "500");
  }
});

test("参考线支持重拖、刷新保留、按页面隔离和删除", async ({ page }): Promise<void> => {
  await importProject(page);
  const horizontal = await createGuide(page, "horizontal", 180);
  const line = await bounds(horizontal);
  const frame = await bounds(page.getByTestId("preview-frame"));
  await drag(page, { x: line.x + line.width / 2, y: frame.y + 180 },
    { x: line.x + line.width / 2, y: frame.y + 310 });
  await expect(horizontal).toHaveAttribute("data-position", "310");
  const navigation = page.getByRole("navigation", { name: "页面导航" });
  await navigation.getByRole("link", { name: "关于页", exact: true }).click();
  await expect(page.getByTestId("canvas-guide")).toHaveCount(0);
  await createGuide(page, "vertical", 250);
  await navigation.getByRole("link", { name: "首页", exact: true }).click();
  await expect(page.getByTestId("canvas-guide")).toHaveCount(1);
  await expect(page.getByTestId("canvas-guide")).toHaveAttribute("data-position", "310");
  await page.reload();
  await expect(page.getByTestId("canvas-guide")).toHaveAttribute("data-position", "310");
  await page.getByTestId("canvas-guide").dblclick();
  await expect(page.getByTestId("canvas-guide")).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("canvas-ruler-horizontal")).toBeVisible();
  await expect(page.getByTestId("canvas-guide")).toHaveCount(0);
  await navigation.getByRole("link", { name: "关于页", exact: true }).click();
  await expect(page.getByTestId("canvas-guide")).toHaveAttribute("data-axis", "vertical");
  await expect(page.getByTestId("canvas-guide")).toHaveAttribute("data-position", "250");
  await page.getByTestId("canvas-guide").click();
  await page.keyboard.press("Delete");
  await expect(page.getByTestId("canvas-guide")).toHaveCount(0);
});

test("属性 X/Y 相对父容器定位，分别撤销并同步属性输入", async ({ page }): Promise<void> => {
  await importProject(page, [{
    id: "container", componentName: "Container",
    layout: { mode: "absolute", x: 120, y: 90, width: 500, height: 380 },
    props: { direction: "column", gap: 12, padding: 16, backgroundColor: "#FFFFFF", backgroundImage: "", backgroundSize: "cover", minHeight: 120, alignItems: "stretch", justifyContent: "flex-start" },
    children: [textNode("nested-text", "父容器内文本", 40, 60)],
  }]);
  const frame = page.frameLocator('[data-testid="preview-frame"]');
  const node = frame.locator('[data-free-canvas-node-id="nested-text"]');
  await node.click();
  const x = page.getByRole("spinbutton", { name: "组件 X 坐标", exact: true });
  const y = page.getByRole("spinbutton", { name: "组件 Y 坐标", exact: true });
  await expect(x).toHaveValue("40");
  await expect(y).toHaveValue("60");
  await x.fill("96");
  await x.press("Tab");
  await expect.poll((): Promise<Point> => readPosition(node)).toEqual({ x: 96, y: 60 });
  await y.fill("120");
  await y.press("Tab");
  await expect.poll((): Promise<Point> => readPosition(node)).toEqual({ x: 96, y: 120 });
  const parent = frame.locator('[data-free-canvas-drop-zone="container"]');
  const parentBounds = await bounds(parent);
  const childBounds = await bounds(node);
  expect(childBounds.x - parentBounds.x).toBeCloseTo(96, 0);
  expect(childBounds.y - parentBounds.y).toBeCloseTo(120, 0);
  await page.getByRole("button", { name: "撤销", exact: true }).click();
  await expect.poll((): Promise<Point> => readPosition(node)).toEqual({ x: 96, y: 60 });
  await expect(y).toHaveValue("60");
  await page.getByRole("button", { name: "撤销", exact: true }).click();
  await expect.poll((): Promise<Point> => readPosition(node)).toEqual({ x: 40, y: 60 });
  await expect(x).toHaveValue("40");
});

test("适应窗口支持点击与空格激活，最大画布可缩至 25% 以下完整显示", async ({ page }): Promise<void> => {
  await importProject(page);
  await page.mouse.move(0, 0);
  await expect(page.locator(".ant-message-notice")).toHaveCount(0);
  const stage = page.getByTestId("canvas-stage");
  await stage.evaluate((element): void => { element.scrollLeft = 300; element.scrollTop = 250; });
  const fit = page.getByRole("button", { name: "适应窗口", exact: true });
  await fit.click();
  await expectCanvasFits(page);
  expect(Number(await page.getByTestId("preview-frame").getAttribute("data-canvas-zoom"))).toBeLessThan(1);

  await setZoom(page, 1);
  await fit.focus();
  await page.keyboard.press("Space");
  await expectCanvasFits(page);

  await page.getByLabel("画布宽度", { exact: true }).fill("3840");
  await page.getByLabel("画布宽度", { exact: true }).press("Tab");
  await page.getByLabel("画布高度", { exact: true }).fill("5000");
  await page.getByLabel("画布高度", { exact: true }).press("Tab");
  await setZoom(page, 1);
  await fit.click();
  await expectCanvasFits(page);
  await expect(page.getByTestId("preview-frame")).toHaveAttribute("data-canvas-width", "3840");
  await expect(page.getByTestId("preview-frame")).toHaveAttribute("data-canvas-height", "5000");
  expect(Number(await page.getByTestId("preview-frame").getAttribute("data-canvas-zoom"))).toBeLessThan(0.25);
});

test("空格拖动 iframe 内组件只平移视口，松开空格恢复组件移动", async ({ page }): Promise<void> => {
  await importProject(page, [textNode("pan-target", "平移测试文本", 450, 350)]);
  const stage = page.getByTestId("canvas-stage");
  const node = page.frameLocator('[data-testid="preview-frame"]').locator('[data-free-canvas-node-id="pan-target"]');
  await stage.evaluate((element): void => { element.scrollLeft = 250; element.scrollTop = 200; });
  const before = await exportProject(page);
  await node.click();
  const scrollBefore = await readScroll(stage);
  const frameBefore = await bounds(page.getByTestId("preview-frame"));
  const nodeBounds = await bounds(node);
  const start = { x: nodeBounds.x + 20, y: nodeBounds.y + 16 };
  await page.keyboard.down("Space");
  await drag(page, start, { x: start.x - 60, y: start.y - 50 });
  await page.keyboard.up("Space");
  await expect.poll(async (): Promise<Point> => {
    const frameAfter = await bounds(page.getByTestId("preview-frame"));
    return { x: Math.round(frameAfter.x - frameBefore.x), y: Math.round(frameAfter.y - frameBefore.y) };
  }).toEqual({ x: -60, y: -50 });
  expect(await readScroll(stage)).toEqual(scrollBefore);
  await expectRulerTick(page, "horizontal", 400, 1);
  await expectRulerTick(page, "vertical", 400, 1);
  await expect.poll((): Promise<Point> => readPosition(node)).toEqual({ x: 450, y: 350 });
  expect(await exportProject(page)).toEqual(before);

  const movedBounds = await bounds(node);
  const moveStart = { x: movedBounds.x + 20, y: movedBounds.y + 16 };
  const scrollAfter = await readScroll(stage);
  await drag(page, moveStart, { x: moveStart.x + 80, y: moveStart.y + 60 });
  await expect.poll((): Promise<Point> => readPosition(node)).toEqual({ x: 530, y: 410 });
  expect(await readScroll(stage)).toEqual(scrollAfter);
  await page.getByRole("button", { name: "撤销", exact: true }).click();
  await expect.poll((): Promise<Point> => readPosition(node)).toEqual({ x: 450, y: 350 });
});
