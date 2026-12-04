import { expect, type Page } from "@playwright/test";

export async function readSavedProject(page: Page): Promise<unknown> {
  return page.evaluate((): unknown => {
    const entries: unknown = JSON.parse(localStorage.getItem("low-code:projects:v1") ?? "[]");
    if (!Array.isArray(entries)) throw new Error("项目目录格式错误");
    const latest: unknown = entries[0];
    return typeof latest === "object" && latest !== null && "project" in latest ? latest.project : null;
  });
}

export async function openEditor(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page.getByTestId("workspace-page")).toBeVisible();
  await page.getByRole("button", { name: /^编辑项目：/ }).first().click();
  await expect(page.getByTestId("editor-app")).toBeVisible();
}
