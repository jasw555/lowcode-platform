import { openEditor } from "./workspaceHelpers";
import { expect, test, type Page } from "@playwright/test";
import type { ComponentSchema, EventBinding, ProjectSchema } from "@low-code/core";

function button(id: string, text: string, binding: EventBinding): ComponentSchema {
  return { id, componentName: "Button", children: [],
    layout: { mode: "absolute", x: 24, y: 88 + ["navigate", "custom", "sequence", "failure", "delayed", "back", "replace", "event"].indexOf(id) * 64, width: 180, height: 40 },
    props: { text, variant: "solid", disabled: false, size: "medium", backgroundColor: "#1677FF", textColor: "#FFFFFF" }, events: { click: binding } };
}

function project(): ProjectSchema {
  const text: ComponentSchema = { id: "status", componentName: "Text", children: [],
    props: { text: "初始内容", tag: "p", fontSize: 16, fontWeight: 400, color: "#000", textAlign: "left" } };
  return { schemaVersion: 1, id: "function-project", title: "事件联调", pages: [
    { path: "/", page: { schemaVersion: 1, id: "home", title: "首页", canvas: { width: 1024, height: 768 }, components: [
      text,
      button("navigate", "内置跳转", { kind: "action", action: "navigatePage", args: { pageId: "details" } }),
      button("custom", "函数跳转", { kind: "customCode", source: 'async (event, ctx) => { await Promise.resolve(); ctx.router.navigate("/details"); }' }),
      button("sequence", "执行顺序", { kind: "sequence", actions: [
        { kind: "customCode", source: 'async (event, ctx) => { await Promise.resolve(); ctx.components.setProps("status", { text: "第一步" }); }' },
        { kind: "customCode", source: '(event, ctx) => { const props = ctx.components.getProps("status"); ctx.components.setProps("status", { text: props.text + "、第二步" }); }' },
      ] }),
      button("failure", "触发错误", { kind: "sequence", actions: [
        { kind: "customCode", source: 'async () => { throw new Error("请求失败"); }' },
        { kind: "action", action: "setComponentProps", args: { targetId: "status", props: { text: "不应执行" } } },
      ] }),
      button("delayed", "延迟跳转", { kind: "customCode", source: 'async (event, ctx) => { ctx.components.setProps("status", { text: "等待中" }); await new Promise(resolve => setTimeout(resolve, 500)); ctx.router.navigate("/details"); }' }),
      button("event", "读取事件参数", { kind: "customCode", source: '(event, ctx) => { if (event && typeof event === "object" && "currentTarget" in event && event.currentTarget instanceof HTMLElement) { ctx.components.setProps("status", { text: event.currentTarget.textContent || "空事件" }); } }' }),
    ] } },
    { path: "/details", page: { schemaVersion: 1, id: "details", title: "详情", canvas: { width: 1024, height: 768 }, components: [
      { ...text, props: { ...text.props, text: "详情内容" } },
      button("back", "函数后退", { kind: "customCode", source: '(event, ctx) => ctx.router.back()' }),
      button("replace", "替换回首页", { kind: "customCode", source: '(event, ctx) => ctx.router.navigate("/", { replace: true })' }),
    ] } },
  ] };
}

async function openProject(page: Page): Promise<void> {
  await openEditor(page);
  await page.locator('input[type="file"]').setInputFiles({ name: "events.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(project())) });
  await expect(page.getByRole("navigation", { name: "页面导航" }).getByRole("link", { name: "详情", exact: true })).toBeVisible();
}

async function previewProject(page: Page): Promise<Page> {
  const popup = page.waitForEvent("popup");
  await page.getByRole("button", { name: "预览", exact: true }).click();
  const preview = await popup;
  await expect(preview.getByText("初始内容", { exact: true })).toBeVisible();
  return preview;
}

test.describe("页面动作和自定义函数完整流程", () => {
  test.beforeEach(async ({ page }) => { await openProject(page); });

  test("真实模块执行：内置跳转、自定义函数、前进后退和替换历史", async ({ page }) => {
    const preview = await previewProject(page);
    await preview.getByRole("button", { name: "内置跳转", exact: true }).click();
    await expect(preview).toHaveURL(/#\/details$/);
    await expect(preview.getByText("详情内容", { exact: true })).toBeVisible();
    await preview.getByRole("button", { name: "函数后退", exact: true }).click();
    await expect(preview).toHaveURL(/#\/$/);
    await preview.getByRole("button", { name: "函数跳转", exact: true }).click();
    await expect(preview).toHaveURL(/#\/details$/);
    const length = await preview.evaluate(() => window.history.length);
    await preview.getByRole("button", { name: "替换回首页", exact: true }).click();
    await expect(preview).toHaveURL(/#\/$/);
    expect(await preview.evaluate(() => window.history.length)).toBe(length);
    await preview.close();
  });

  test("函数顺序、异步失败定位和切页取消", async ({ page }) => {
    const preview = await previewProject(page);
    const uncaught: string[] = [];
    preview.on("pageerror", (error) => uncaught.push(error.message));
    await preview.getByRole("button", { name: "读取事件参数", exact: true }).click();
    await expect(preview.locator("p").filter({ hasText: /^读取事件参数$/ })).toHaveText("读取事件参数");
    await preview.getByRole("button", { name: "执行顺序", exact: true }).click();
    await expect(preview.getByText("第一步、第二步", { exact: true })).toBeVisible();
    await preview.getByRole("button", { name: "触发错误", exact: true }).click();
    await expect(preview.getByRole("alert")).toContainText("组件 failure · click · 动作 1：请求失败");
    await expect(preview.getByText("不应执行", { exact: true })).toHaveCount(0);
    await preview.getByRole("button", { name: "关闭错误" }).click();
    await preview.getByRole("button", { name: "延迟跳转", exact: true }).click();
    await expect(preview.getByText("等待中", { exact: true })).toBeVisible();
    await preview.getByRole("button", { name: "内置跳转", exact: true }).click();
    await preview.getByRole("button", { name: "替换回首页", exact: true }).click();
    await preview.waitForTimeout(650);
    await expect(preview).toHaveURL(/#\/$/);
    await expect(preview.getByText("初始内容", { exact: true })).toBeVisible();
    await expect(preview.getByRole("alert")).toHaveCount(0);
    expect(uncaught).toEqual([]);
    await preview.close();
  });

  test("配置面板支持目标页面、函数编辑和无效草稿保护", async ({ page }) => {
    const frame = page.frameLocator('[data-testid="preview-frame"]');
    await frame.getByRole("button", { name: "内置跳转", exact: true }).click();
    await expect(page.getByRole("combobox", { name: "目标页面" })).toBeVisible();
    await expect(page.getByRole("combobox", { name: "跳转方式" })).toBeVisible();
    await frame.getByRole("button", { name: "函数跳转", exact: true }).click();
    const source = page.getByRole("textbox", { name: "自定义函数源码", exact: true });
    await source.fill("() => {");
    await expect(page.getByText("当前输入尚未保存", { exact: true })).toBeVisible();
    await source.fill('(event, ctx) => ctx.router.navigate("/details")');
    await expect(page.getByText("当前输入尚未保存", { exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "编辑函数", exact: true }).click();
    const drawer = page.getByRole("dialog", { name: "自定义函数", exact: true });
    await expect(drawer.locator(".monaco-editor")).toBeVisible();
    const editor = drawer.getByRole("textbox", { name: "自定义函数编辑器", exact: true });
    // Monaco 根据浏览器 UA 选择键位；WebKit 的 macOS 模拟与 Windows 测试宿主不同。
    const modifier = await page.evaluate(() => navigator.userAgent.includes("Macintosh")) ? "Meta" : "Control";
    await editor.focus();
    await page.keyboard.press(`${modifier}+A`);
    await page.keyboard.insertText("(event, ctx) => { ctx.router.");
    await page.keyboard.press("ControlOrMeta+Space");
    await expect(drawer.locator(".suggest-widget")).toBeVisible();
    await expect(drawer.getByRole("button", { name: "应用函数", exact: true })).toBeDisabled();
    await page.keyboard.press("Escape");
    await page.keyboard.press(`${modifier}+A`);
    await page.keyboard.press("Backspace");
    await editor.pressSequentially('(event, ctx) => { ctx.router.navigate("/details"); }');
    await expect(drawer.getByRole("button", { name: "应用函数", exact: true })).toBeEnabled();

    await drawer.getByRole("button", { name: "格式化", exact: true }).click();
    await drawer.getByRole("button", { name: "应用函数", exact: true }).click();
    await expect(source).toHaveValue(/ctx\.router\.navigate/);
    const preview = await previewProject(page);
    await preview.getByRole("button", { name: "函数跳转", exact: true }).click();
    await expect(preview).toHaveURL(/#\/details$/);
    await preview.close();
  });
});
