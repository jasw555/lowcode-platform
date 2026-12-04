import { expect, test, type Locator, type Page } from "@playwright/test";
import { openEditor } from "./workspaceHelpers";

async function loadLayoutFixture(page: Page): Promise<void> {
  await openEditor(page);
  const components = [
    { id: "layout-image", componentName: "Image", layout: { mode: "absolute", x: 0, y: 0, width: 1024, height: 768 }, props: { src: "", alt: "示例图片", objectFit: "cover", borderRadius: 0 }, children: [] },
    { id: "layout-button", componentName: "Button", layout: { mode: "absolute", x: 145, y: 280, width: 164, height: 36 }, props: { text: "按钮1", variant: "solid", size: "medium", backgroundColor: "#1677FF", textColor: "#FFFFFF", disabled: false }, children: [] },
    { id: "layout-text", componentName: "Text", layout: { mode: "absolute", x: 440, y: 280, width: 180, height: 32 }, props: { text: "文本", tag: "p", fontSize: 16, fontWeight: 400, color: "#000000", textAlign: "left" }, children: [] },
  ];
  await page.locator('header input[type="file"]').setInputFiles({
    name: "layout-fixture.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ schemaVersion: 1, id: "layout-project", title: "未命名页面", pages: [0, 1, 2, 3].map((index: number) => ({
      path: index === 0 ? "/" : `/page-${index}`,
      page: { schemaVersion: 1, id: `layout-page-${index}`, title: index === 0 ? "未命名页面" : `页面 ${index}`, canvas: { width: 1024, height: 768 }, components: index === 0 ? components : [] },
    })) })),
  });
  await expect(page.getByRole("navigation", { name: "页面导航" }).getByRole("link")).toHaveCount(4);
  await page.getByRole("tab", { name: "大纲树" }).click();
  await page.locator('[data-outline-node-id="layout-image"]').click();
  await page.getByRole("tab", { name: "物料库" }).click();
  await expect(page.getByRole("spinbutton", { name: "组件宽度", exact: true })).toBeVisible();
}

async function rectangle(locator: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  const rect = await locator.boundingBox();
  if (rect === null) throw new Error("布局节点不可见");
  return rect;
}

test("画布操作位于顶部，画布占满剩余高度，侧栏在不同窗口下可用", async ({ page }): Promise<void> => {
  await loadLayoutFixture(page);
  const header = page.getByRole("banner");
  const toolbar = page.getByRole("toolbar", { name: "画布工具栏" });
  await expect(header.getByRole("toolbar", { name: "画布工具栏" })).toHaveCount(1);
  await expect(page.getByRole("main").getByRole("toolbar")).toHaveCount(0);
  await expect(toolbar.getByRole("combobox", { name: "画布缩放" })).toBeVisible();
  for (const size of [{ width: 1024, height: 768 }, { width: 1280, height: 800 }, { width: 1440, height: 900 }, { width: 2549, height: 1196 }]) {
    await page.setViewportSize(size);
    await expect.poll(async (): Promise<boolean> => {
      const left = await rectangle(page.locator(".editor-panel--left"));
      const right = await rectangle(page.locator(".editor-panel--right"));
      return Math.abs(left.width - 280) <= 2 && Math.abs(right.width - 304) <= 2;
    }).toBe(true);
    expect(await header.evaluate((element): boolean => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    expect(await toolbar.evaluate((element): boolean => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    const headerRect = await rectangle(header);
    const canvas = await rectangle(page.locator(".canvas-workspace"));
    expect(canvas.y).toBe(headerRect.y + headerRect.height);
    expect(canvas.y + canvas.height).toBe(size.height);
    const navigation = await rectangle(page.getByRole("navigation", { name: "页面导航" }));
    const lastPage = await rectangle(page.getByRole("navigation", { name: "页面导航" }).getByRole("link", { name: "页面 3", exact: true }));
    expect(lastPage.y + lastPage.height).toBeLessThanOrEqual(navigation.y + navigation.height + 1);
    const width = await rectangle(page.getByRole("spinbutton", { name: "组件宽度", exact: true }));
    const height = await rectangle(page.getByRole("spinbutton", { name: "组件高度", exact: true }));
    expect(width.y).toBe(height.y);
    expect(height.x).toBeGreaterThan(width.x);
    await expect(page.getByRole("button", { name: /删除组件/ })).toBeInViewport();
    await expect(page.locator(".ant-message-notice")).toHaveCount(0);

  }
});

test("收起页面列表释放物料区空间，展开后保留导航，属性内容独立滚动", async ({ page }): Promise<void> => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await loadLayoutFixture(page);
  const library = page.getByTestId("material-library-list");
  const before = await rectangle(library);
  await page.getByRole("button", { name: "收起页面列表" }).click();
  await expect(page.getByRole("navigation", { name: "页面导航" })).toBeHidden();
  expect((await rectangle(library)).height - before.height).toBeGreaterThan(60);
  const text = await rectangle(page.getByTestId("material-Text"));
  const button = await rectangle(page.getByTestId("material-Button"));
  expect(text.y).toBe(button.y);
  await page.locator(".setting-panel__body").evaluate((element): void => { element.scrollTop = element.scrollHeight; });
  await expect(page.locator(".setting-panel__selection")).toBeInViewport();
  await expect(page.getByRole("button", { name: /删除组件/ })).toBeInViewport();
  await page.getByRole("button", { name: "展开页面列表" }).click();
  await page.getByRole("navigation", { name: "页面导航" }).getByRole("link", { name: "页面 1", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "页面标题", exact: true })).toHaveValue("页面 1");
  await page.getByRole("button", { name: "新建页面", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "新建页面", exact: true })).toBeVisible();
});

test("物料库支持键盘添加组件，撤销后清空对应节点", async ({ page }): Promise<void> => {
  await openEditor(page);
  const material = page.getByTestId("material-Button");
  const undo = page.getByRole("button", { name: "撤销", exact: true });
  const initialUndo = await rectangle(undo);
  await material.press("Enter");
  const button = page.frameLocator('[data-testid="preview-frame"]').getByRole("button");
  await expect(button).toHaveCount(1);
  await expect(page.getByRole("spinbutton", { name: "组件宽度", exact: true })).toBeVisible();
  expect(Math.abs((await rectangle(undo)).x - initialUndo.x)).toBeLessThan(1);
  await undo.click();
  await expect(button).toHaveCount(0);
});
