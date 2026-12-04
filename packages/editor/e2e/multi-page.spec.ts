import { openEditor } from "./workspaceHelpers";
import { expect, test, type Page } from "@playwright/test";

function pageSchema(id: string, title: string, text: string): object {
  return {
    schemaVersion: 1, id, title, canvas: { width: 1024, height: 768 },
    components: [{
      id: "shared-text-id", componentName: "Text",
      layout: { mode: "absolute", x: 24, y: 24, width: 280 },
      props: { text, tag: "p", fontSize: 16, fontWeight: 400, color: "#000000", textAlign: "left" },
      children: [],
    }],
  };
}

function projectSchema(): object {
  return {
    schemaVersion: 1, id: "project-e2e", title: "多页面测试",
    pages: [
      { path: "/", page: pageSchema("home", "首页", "首页独立内容") },
      { path: "/about", page: pageSchema("about", "关于我们", "关于页面内容") },
    ],
  };
}

async function importDsl(page: Page, input: object): Promise<void> {
  await page.locator('input[type="file"]').setInputFiles({
    name: "project.schema.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(input), "utf8"),
  });
}

test.describe("多页面与路由", () => {
  test.beforeEach(async ({ page }) => {
    await openEditor(page);
    await expect(page.getByTestId("editor-app")).toBeVisible();
  });

  test("独立内容、历史、导航高亮、前进后退及刷新恢复", async ({ page }) => {
    await importDsl(page, projectSchema());
    const frame = page.frameLocator('[data-testid="preview-frame"]');
    const navigation = page.getByRole("navigation", { name: "页面导航" });
    await expect(frame.getByText("首页独立内容", { exact: true })).toBeVisible();
    await frame.getByText("首页独立内容", { exact: true }).click();
    const content = page.getByTestId("setting-panel").locator(".ant-form-item")
      .filter({ has: page.locator("label", { hasText: "内容" }) }).locator("input");
    await content.fill("首页已修改");
    await navigation.getByRole("link", { name: "关于我们" }).click();
    await expect(page).toHaveURL(/#\/about$/);
    await expect(navigation.getByRole("link", { name: "关于我们" })).toHaveAttribute("aria-current", "page");
    await expect(frame.getByText("关于页面内容", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "撤销", exact: true })).toBeDisabled();
    await page.goBack();
    await expect(frame.getByText("首页已修改", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "撤销", exact: true })).toBeEnabled();
    await page.getByRole("button", { name: "撤销", exact: true }).click();
    await expect(frame.getByText("首页独立内容", { exact: true })).toBeVisible();
    await page.goForward();
    await expect(frame.getByText("关于页面内容", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL(/#\/about$/);
    await expect(navigation.getByRole("link", { name: "关于我们" })).toHaveAttribute("aria-current", "page");
    await expect(frame.getByText("关于页面内容", { exact: true })).toBeVisible();
  });

  test("旧 DSL 迁移、新建页面、路由校验、重命名与删除", async ({ page }) => {
    await importDsl(page, pageSchema("legacy-home", "旧首页", "旧页面保留"));
    const navigation = page.getByRole("navigation", { name: "页面导航" });
    await expect(navigation.getByRole("link", { name: "旧首页" })).toBeVisible();
    await page.getByRole("button", { name: "新建页面", exact: true }).click();
    let dialog = page.getByRole("dialog");
    await dialog.getByLabel("页面名称").fill("帮助中心");
    await dialog.getByLabel("页面路由").fill("/");
    await dialog.getByRole("button", { name: "创建页面" }).click();
    await expect(dialog.getByRole("alert")).toContainText("已被其他页面使用");
    await dialog.getByLabel("页面路由").fill("/help");
    await dialog.getByRole("button", { name: "创建页面" }).click();
    await expect(page).toHaveURL(/#\/help$/);
    await expect(navigation.getByRole("link", { name: "帮助中心" })).toHaveAttribute("aria-current", "page");
    await page.getByRole("button", { name: "页面设置", exact: true }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel("页面名称").fill("使用指南");
    await dialog.getByLabel("页面路由").fill("/docs/start");
    await dialog.getByRole("button", { name: "保存设置" }).click();
    await expect(page).toHaveURL(/#\/docs\/start$/);
    await expect(navigation.getByRole("link", { name: "使用指南" })).toBeVisible();
    await page.reload();
    await expect(navigation.getByRole("link", { name: "使用指南" })).toHaveAttribute("aria-current", "page");
    await page.getByRole("button", { name: "页面设置", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "删除页面", exact: true }).click();
    await page.getByRole("button", { name: "确认删除页面", exact: true }).click();
    await expect(page).toHaveURL(/#\/$/);
    await expect(navigation.getByRole("link", { name: "使用指南" })).toHaveCount(0);
    await expect(page.frameLocator('[data-testid="preview-frame"]').getByText("旧页面保留", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "页面设置", exact: true }).click();
    await expect(page.getByRole("dialog").getByRole("button", { name: "删除页面", exact: true })).toBeDisabled();
  });

  test("预览包含完整项目，支持当前页入口、导航和不存在的路由", async ({ page }) => {
    await importDsl(page, projectSchema());
    await page.getByRole("navigation", { name: "页面导航" }).getByRole("link", { name: "关于我们" }).click();
    await expect(page).toHaveURL(/#\/about$/);
    const opened = page.waitForEvent("popup");
    await page.getByRole("button", { name: "预览", exact: true }).click();
    const preview = await opened;
    await expect(preview).toHaveURL(/preview\.html\?token=.+#\/about$/);
    await expect(preview.getByText("关于页面内容", { exact: true })).toBeVisible();
    await expect(preview.getByRole("navigation")).toHaveCount(0);
    await preview.evaluate(() => { window.location.hash = "/"; });
    await expect(preview.getByText("首页独立内容", { exact: true })).toBeVisible();
    await preview.goBack();
    await expect(preview.getByText("关于页面内容", { exact: true })).toBeVisible();
    await preview.reload();
    await expect(preview.getByText("关于页面内容", { exact: true })).toBeVisible();
    await preview.evaluate(() => { window.location.hash = "/missing"; });
    await expect(preview.getByRole("heading", { name: /404/ })).toBeVisible();
    await preview.getByRole("link", { name: "返回首页" }).click();
    await expect(preview.getByText("首页独立内容", { exact: true })).toBeVisible();
    await preview.close();
  });
});
