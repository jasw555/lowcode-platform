import { expect, test } from "@playwright/test";
import { openEditor } from "./workspaceHelpers";

test("登录校验、项目首页、刷新会话和退出保护", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/editor/missing");
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel("密码", { exact: true }).fill("wrong");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("账号或密码不正确");
  await page.getByLabel("密码", { exact: true }).fill("123456");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(page.getByTestId("project-row")).toHaveCount(1);

  const updatedAt = await page.getByTestId("project-row").locator("time").getAttribute("datetime");
  await page.reload();
  await expect(page.getByTestId("workspace-page")).toBeVisible();
  await page.getByRole("button", { name: /^编辑项目：/ }).first().click();
  await expect(page.getByTestId("editor-app")).toBeVisible();
  await page.getByRole("button", { name: "返回项目首页" }).click();
  await expect(page.getByTestId("project-row").locator("time")).toHaveAttribute("datetime", updatedAt ?? "");
  await page.getByRole("button", { name: "退出登录" }).click();
  await page.goBack();
  await expect(page).toHaveURL(/\/login$/);
  expect(errors).toEqual([]);
});

test("项目创建、独立内容、搜索及深链接刷新", async ({ page }) => {
  await openEditor(page);
  const firstUrl = page.url();
  await page.getByRole("textbox", { name: "页面标题", exact: true }).fill("项目 A 的页面");
  await page.getByRole("textbox", { name: "页面标题", exact: true }).press("Enter");
  await page.getByRole("button", { name: "返回项目首页" }).click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  await page.getByLabel("项目名称", { exact: true }).fill("项目 B");
  await page.getByRole("button", { name: "创建并编辑" }).click();
  await expect(page.getByTestId("editor-app")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "页面标题", exact: true })).toHaveValue("首页");
  const secondUrl = page.url();
  expect(secondUrl).not.toBe(firstUrl);
  await page.reload();
  await expect(page.getByRole("spinbutton", { name: "画布宽度" })).toHaveValue("1920");
  await page.getByRole("button", { name: "返回项目首页" }).click();
  await expect(page.getByTestId("project-row")).toHaveCount(2);
  await page.getByRole("textbox", { name: "搜索项目" }).fill("项目 B");
  await expect(page.getByTestId("project-row")).toHaveCount(1);
  await page.goto(firstUrl);
  await expect(page.getByRole("textbox", { name: "页面标题", exact: true })).toHaveValue("项目 A 的页面");
  await page.goto(secondUrl);
  await expect(page.getByRole("textbox", { name: "页面标题", exact: true })).toHaveValue("首页");
});

test("工作空间删除可取消，确认后刷新和深链接都不会恢复项目", async ({ page }): Promise<void> => {
  await openEditor(page);
  const deletedUrl = page.url();
  await page.getByRole("button", { name: "返回项目首页" }).click();
  await expect(page.getByTestId("project-row")).toHaveCount(1);
  await page.getByRole("button", { name: /^删除项目：/ }).click();
  const dialog = page.getByRole("dialog", { name: "删除项目", exact: true });
  await expect(dialog).toContainText("删除后无法恢复");
  await dialog.getByRole("button", { name: "取消", exact: true }).click();
  await expect(page.getByTestId("project-row")).toHaveCount(1);
  await page.getByRole("button", { name: /^删除项目：/ }).click();
  await dialog.getByRole("button", { name: "确认删除", exact: true }).click();
  await expect(page.getByTestId("project-row")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "新建项目" })).toBeEnabled();
  await page.reload();
  await expect(page.getByTestId("workspace-page")).toBeVisible();
  await expect(page.getByTestId("project-row")).toHaveCount(0);
  await page.goto(deletedUrl);
  await expect(page.getByText("项目不存在，请从首页选择项目", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "返回项目首页" }).click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  await page.getByLabel("项目名称", { exact: true }).fill("删除后新建");
  await page.getByRole("button", { name: "创建并编辑" }).click();
  await expect(page.getByTestId("editor-app")).toBeVisible();
});
