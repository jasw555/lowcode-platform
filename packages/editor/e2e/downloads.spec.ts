import { openEditor } from "./workspaceHelpers";
import { readFile } from "node:fs/promises";
import { expect, test, type Download, type Page } from "@playwright/test";
import JSZip from "jszip";

function createPage(id: string, title: string, text: string): object {
  return {
    schemaVersion: 1, id, title, canvas: { width: 1024, height: 768 },
    components: [{
      id: "text", componentName: "Text",
      layout: { mode: "absolute", x: 24, y: 24, width: 280 },
      props: { text, tag: "p", fontSize: 16, fontWeight: 400, color: "#000000", textAlign: "left" },
      children: [],
    }],
  };
}

async function importDsl(page: Page, input: unknown): Promise<void> {
  await page.locator('header input[type="file"]').setInputFiles({
    name: "project.schema.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(input), "utf8"),
  });
}

async function readDownload(download: Download): Promise<Buffer> {
  expect(await download.failure()).toBeNull();
  const path = await download.path();
  if (path === null) throw new Error("没有生成下载文件");
  return readFile(path);
}

test.beforeEach(async ({ page }): Promise<void> => {
  await openEditor(page);
  await expect(page.getByTestId("editor-app")).toBeVisible();
});

test("DSL 下载包含全部路由和最新内容，重新导入后完整恢复", async ({ page }): Promise<void> => {
  const projectId = decodeURIComponent(new URL(page.url()).pathname.split("/").at(-1) ?? "");
  await importDsl(page, {
    schemaVersion: 1, id: "download-project", title: "项目/导出:测试?",
    pages: [
      { path: "/", page: createPage("home", "首页", "首页内容") },
      { path: "/about", page: createPage("about", "关于", "关于内容") },
    ],
  });
  const navigation = page.getByRole("navigation", { name: "页面导航" });
  await navigation.getByRole("link", { name: "关于", exact: true }).click();
  const frame = page.frameLocator('[data-testid="preview-frame"]');
  await frame.getByText("关于内容", { exact: true }).click();
  const content = page.getByTestId("setting-panel").locator(".ant-form-item")
    .filter({ has: page.locator("label", { hasText: "内容" }) }).locator("input");
  await content.fill("刚修改的关于内容");
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出 DSL" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("项目_导出_测试_.schema.json");
  const input: unknown = JSON.parse((await readDownload(download)).toString("utf8"));
  expect(input).toMatchObject({
    id: projectId, title: "项目/导出:测试?",
    pages: [
      { path: "/", page: { id: "home", components: [{ props: { text: "首页内容" } }] } },
      { path: "/about", page: { id: "about", components: [{ props: { text: "刚修改的关于内容" } }] } },
    ],
  });
  await importDsl(page, input);
  await expect(navigation.getByRole("link")).toHaveCount(2);
  await navigation.getByRole("link", { name: "关于", exact: true }).click();
  await expect(frame.getByText("刚修改的关于内容", { exact: true })).toBeVisible();
  await navigation.getByRole("link", { name: "首页", exact: true }).click();
  await expect(frame.getByText("首页内容", { exact: true })).toBeVisible();
  await expect(page.locator(".editor-error")).toHaveCount(0);
});

test("旧单页 DSL 可导入并下载，成功导出清除错误，源码 ZIP 能正常解压", async ({ page }): Promise<void> => {
  await importDsl(page, createPage("legacy", "旧单页", "兼容旧内容"));
  await expect(page.frameLocator('[data-testid="preview-frame"]')
    .getByText("兼容旧内容", { exact: true })).toBeVisible();
  await importDsl(page, { schemaVersion: 1 });
  await expect(page.locator(".editor-error")).toContainText("DSL 导入失败");
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出 DSL" }).click();
  const input: unknown = JSON.parse((await readDownload(await downloading)).toString("utf8"));
  expect(input).toMatchObject({
    pages: [{ path: "/", page: { id: "legacy", title: "旧单页" } }],
  });
  await expect(page.locator(".editor-error")).toHaveCount(0);

  const downloadingSource = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出源码" }).click();
  const archive = await JSZip.loadAsync(await readDownload(await downloadingSource));
  const app = archive.file(/\/src\/App\.tsx$/)[0];
  const firstPage = archive.file(/\/src\/Page1\.tsx$/)[0];
  if (app === undefined || firstPage === undefined) throw new Error("ZIP 缺少页面源码");
  expect(await app.async("string")).toContain("旧单页");
  expect(await firstPage.async("string")).toContain("兼容旧内容");
  await expect(page.locator(".editor-error")).toHaveCount(0);
});
