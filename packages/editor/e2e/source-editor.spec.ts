import { openEditor } from "./workspaceHelpers";
import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import { copyCurrentSource } from "./sourceHelpers";

async function importSourceFixture(page: Page): Promise<void> {
  const components = Array.from({ length: 12 }, (_value: unknown, index: number): Record<string, unknown> => ({
    id: `source-text-${index}`,
    componentName: "Text",
    layout: { mode: "absolute", x: 40, y: 40 + index * 44, width: 640 },
    props: {
      text: index === 11 ? "hidden-source-tail" : `源码文本 ${index}`,
      tag: "p",
      fontSize: 16,
      fontWeight: 400,
      color: "#000000",
      textAlign: "left",
    },
    children: [],
  }));
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "导入 DSL" }).click();
  await (await chooser).setFiles({
    name: "source-editor.schema.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({
      schemaVersion: 1,
      id: "source-editor-page",
      title: "源码查看器测试",
      canvas: { width: 1024, height: 768 },
      components,
    }), "utf8"),
  });
  await expect(page.frameLocator('[data-testid="preview-frame"]')
    .getByText("源码文本 0", { exact: true })).toBeVisible();
}

async function expectHighlightedSource(source: Locator, language: string): Promise<void> {
  await expect(source).toHaveAttribute("data-language", language);
  await expect(source.locator(".monaco-editor")).toBeVisible();
  await expect(source.locator(".line-numbers").filter({ hasText: /^1$/ })).toBeVisible();
  await expect.poll(async (): Promise<number> => source.locator('.view-line span[class*="mtk"]')
    .evaluateAll((elements: Element[]): number => new Set(elements.map(
      (element: Element): string => getComputedStyle(element).color,
    )).size)).toBeGreaterThan(1);
}

test.describe("Monaco 源码查看器", (): void => {
  test.afterEach(async ({ page }: { page: Page }): Promise<void> => {
    expect(await page.pageErrors()).toEqual([]);
  });

  test.beforeEach(async ({ page }: { page: Page }): Promise<void> => {
    await openEditor(page);
    await expect(page.getByTestId("editor-app")).toBeVisible();
    await importSourceFixture(page);
    await page.getByRole("tab", { name: "源码" }).click();
  });

  test("双语言高亮、搜索、只读和放大查看正常工作", async ({ page }: { page: Page }): Promise<void> => {
    const source = page.getByTestId("source-code");
    await expectHighlightedSource(source, "typescript");
    const appSource = await copyCurrentSource(page);
    expect(appSource).toContain("export function App");
    expect(appSource).toContain("hidden-source-tail");

    await source.locator(".codicon-folding-expanded").first().click();
    await expect(source.locator(".codicon-folding-collapsed").first()).toBeVisible();
    await source.locator(".codicon-folding-collapsed").first().click();

    await page.getByRole("button", { name: "搜索源码" }).click();
    const searchInput = source.locator(".find-widget textarea.input").first();
    await expect(searchInput).toBeVisible();
    await searchInput.fill("hidden-source-tail");
    await expect(source.locator(".currentFindMatch, .findMatch").first()).toBeVisible();
    await expect.poll(async (): Promise<string> =>
      (await source.locator(".view-lines").innerText()).replace(/\s/g, ""),
    ).toContain("hidden-source-tail");
    await searchInput.press("Escape");

    await source.getByRole("textbox", { name: "App.tsx 源码", exact: true }).focus();
    await page.keyboard.insertText("readonly-change-attempt");
    await page.getByRole("button", { name: "搜索源码" }).click();
    await searchInput.fill("readonly-change-attempt");
    await expect(source.locator(".find-widget .matchesCount")).toHaveText("No results");
    await searchInput.press("Escape");
    expect(await copyCurrentSource(page)).toBe(appSource);

    await page.getByText("PageSchema", { exact: true }).click();
    await expectHighlightedSource(source, "json");
    const schemaSource = await copyCurrentSource(page);
    expect(schemaSource).toContain('"id": "source-text-11"');
    expect(schemaSource).toContain('"text": "hidden-source-tail"');

    const wrapButton = page.getByRole("button", { name: "自动换行", exact: true });
    await expect(wrapButton).toHaveAttribute("aria-pressed", "true");
    await wrapButton.click();
    await expect(wrapButton).toHaveAttribute("aria-pressed", "false");
    await page.getByRole("button", { name: "放大查看源码" }).click();
    const dialog = page.getByRole("dialog", { name: "源码预览" });
    await expect(dialog).toBeVisible();
    await expect(page.locator(".monaco-editor")).toHaveCount(1);
    await expect(dialog.getByTestId("source-code")).toHaveAttribute("data-language", "json");
    await expect(wrapButton).toHaveAttribute("aria-pressed", "false");
    expect(await copyCurrentSource(page)).toBe(schemaSource);

    await dialog.getByText("App.tsx", { exact: true }).click();
    await expect(source).toHaveAttribute("data-language", "typescript");
    expect(await copyCurrentSource(page)).toBe(appSource);
    await wrapButton.click();
    await dialog.locator(".ant-modal-close").click();
    await expect(dialog).not.toBeVisible();
    await expect(page.locator(".monaco-editor")).toHaveCount(1);
    await expect(wrapButton).toHaveAttribute("aria-pressed", "true");
    expect(await copyCurrentSource(page)).toBe(appSource);
  });

  test("画布属性修改同步源码，切换工作区后仍可读取完整内容", async ({ page }: { page: Page }): Promise<void> => {
    await page.getByText("PageSchema", { exact: true }).click();
    const frame = page.frameLocator('[data-testid="preview-frame"]');
    await frame.getByText("源码文本 0", { exact: true }).click();
    const contentInput = page.getByTestId("setting-panel").locator(".ant-form-item")
      .filter({ has: page.locator("label", { hasText: "内容" }) }).locator("input");
    await contentInput.fill("属性修改同步源码");
    await contentInput.press("Tab");
    await expect(frame.getByText("属性修改同步源码", { exact: true })).toBeVisible();
    await expect.poll(async (): Promise<string> => copyCurrentSource(page))
      .toContain('"text": "属性修改同步源码"');

    await page.getByText("App.tsx", { exact: true }).click();
    await expect.poll(async (): Promise<string> => copyCurrentSource(page))
      .toContain("属性修改同步源码");
    await page.getByRole("tab", { name: "物料库" }).click();
    await expect(page.getByTestId("material-Text")).toBeVisible();
    await page.getByRole("tab", { name: "源码" }).click();
    await expectHighlightedSource(page.getByTestId("source-code"), "typescript");
    const remountedSource = await copyCurrentSource(page);
    expect(remountedSource).toContain("属性修改同步源码");
    expect(remountedSource).toContain("hidden-source-tail");
  });
});

test("Monaco 加载失败时回退纯文本，仍可切换和复制完整源码", async ({ page }: { page: Page }): Promise<void> => {
  let blockedRuntimeRequests = 0;
  await page.route("**/sourceEditorRuntime-*.js", (route: Route): Promise<void> => {
    blockedRuntimeRequests += 1;
    return route.abort();
  });
  await openEditor(page);
  await expect(page.getByTestId("editor-app")).toBeVisible();
  await importSourceFixture(page);
  await page.getByRole("tab", { name: "源码" }).click();

  await expect(page.getByText("编辑器加载失败，已显示纯文本，可继续复制源码。")).toBeVisible();
  expect(blockedRuntimeRequests).toBeGreaterThan(0);
  await expect(page.getByRole("button", { name: "搜索源码" })).toBeDisabled();
  await expect(page.locator(".monaco-editor")).toHaveCount(0);
  const source = page.getByTestId("source-code");
  await expect(source).toHaveAttribute("aria-label", "App.tsx 源码");
  const appSource = await copyCurrentSource(page);
  expect(appSource).toContain("export function App");
  expect(appSource).toContain("hidden-source-tail");
  expect(await source.textContent()).toBe(appSource);

  await page.getByText("PageSchema", { exact: true }).click();
  await expect(source).toHaveAttribute("aria-label", "PageSchema 源码");
  const schemaSource = await copyCurrentSource(page);
  expect(schemaSource).toContain('"id": "source-text-11"');
  expect(schemaSource).toContain('"text": "hidden-source-tail"');
  expect(await source.textContent()).toBe(schemaSource);
  await expect(page.getByRole("button", { name: "搜索源码" })).toBeDisabled();

  await page.getByText("App.tsx", { exact: true }).click();
  expect(await copyCurrentSource(page)).toBe(appSource);
  expect(await source.textContent()).toBe(appSource);
  expect(await page.pageErrors()).toEqual([]);
});
