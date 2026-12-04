import { openEditor } from "./workspaceHelpers";
import { expect, test, type Locator, type Page } from "@playwright/test";

async function dragMaterial(page: Page, name: string, target: Locator, x: number, y: number): Promise<void> {
  await page.getByRole("textbox", { name: "搜索物料" }).fill(name);
  const source = page.getByTestId(`material-${name}`);
  await expect(source).toBeVisible();
  const sourceBox = await source.boundingBox();
  const targetBox = await target.boundingBox();
  if (sourceBox === null || targetBox === null) throw new Error("拖放元素未显示");
  await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(targetBox.x + x, targetBox.y + y, { steps: 24 });
  // HTML 拖放需要再次产生目标区域内的 dragover。
  await page.mouse.move(targetBox.x + x + 1, targetBox.y + y, { steps: 2 });
  await page.mouse.up();
}

test.describe("扩展物料库", () => {
  test.beforeEach(async ({ page }) => {
    await openEditor(page);
    await expect(page.frameLocator('[data-testid="preview-frame"]').getByTestId("canvas-root")).toBeVisible();
  });

  test("完整物料可按名称、组件名搜索及按类别筛选", async ({ page }) => {
    const cards = page.locator("[data-material]");
    await expect(cards).toHaveCount(21);
    const search = page.getByRole("textbox", { name: "搜索物料" });
    await search.fill("下拉");
    await expect(cards).toHaveCount(1);
    await expect(page.getByTestId("material-Select")).toBeVisible();
    await search.fill("NumberInput");
    await expect(page.getByTestId("material-NumberInput")).toBeVisible();
    await search.fill("没有这种物料");
    await expect(cards).toHaveCount(0);
    await search.fill("");
    await page.getByText("全部物料（21）", { exact: true }).click();
    await page.locator(".ant-select-item-option-content").filter({ hasText: "表单组件" }).click();
    await expect(cards).toHaveCount(7);
    await expect(page.getByTestId("material-Input")).toBeVisible();
    await expect(page.getByTestId("material-Card")).toHaveCount(0);
  });

  test("新卡片可嵌套输入框、编辑属性，预览中可真实输入", async ({ page }) => {
    const frame = page.frameLocator('[data-testid="preview-frame"]');
    await dragMaterial(page, "Card", frame.getByTestId("canvas-root"), 36, 40);
    const card = frame.getByRole("heading", { name: "卡片标题" }).locator("..");
    await expect(card).toBeVisible();
    await dragMaterial(page, "Input", card, 24, 90);
    await expect(card.getByRole("textbox", { name: "姓名" })).toBeVisible();
    const setting = page.getByTestId("setting-panel").locator(".ant-form-item")
      .filter({ has: page.locator("label", { hasText: "标签" }) }).locator("input");
    await setting.fill("联系人");
    await expect(card.getByRole("textbox", { name: "联系人" })).toBeVisible();
    const opened = page.waitForEvent("popup");
    await page.getByRole("button", { name: "预览", exact: true }).click();
    const preview = await opened;
    const input = preview.getByRole("textbox", { name: "联系人" });
    await input.fill("示例联系人");
    await expect(input).toHaveValue("示例联系人");
    await input.press("End");
    await input.pressSequentially("甲乙");
    await expect(input).toHaveValue("示例联系人甲乙");
    await preview.close();
  });

  test("表格JSON配置会校验、同步画布及预览，并可撤销", async ({ page }) => {
    const frame = page.frameLocator('[data-testid="preview-frame"]');
    await dragMaterial(page, "Table", frame.getByTestId("canvas-root"), 24, 40);
    await expect(frame.getByRole("table", { name: "数据表格" })).toBeVisible();
    const data = page.getByRole("textbox", { name: "表格数据 JSON" });
    await data.fill('[{"name":"客户资料示例","status":"已核验","count":42}]');
    await data.press("Tab");
    await expect(frame.getByRole("cell", { name: "客户资料示例" })).toBeVisible();
    await data.fill("[无效 JSON");
    await data.press("Tab");
    await expect(page.getByRole("alert")).toContainText("当前修改尚未保存");
    await expect(frame.getByRole("cell", { name: "客户资料示例" })).toBeVisible();
    await data.press("Escape");
    const columns = page.getByRole("textbox", { name: "列配置 JSON" });
    await columns.fill("[]");
    await columns.press("Tab");
    await expect(page.getByRole("alert")).toContainText("当前输入尚未保存");
    await expect(frame.getByRole("columnheader", { name: "名称" })).toBeVisible();
    await page.getByRole("button", { name: "撤销", exact: true }).click();
    await expect(frame.getByRole("cell", { name: "设备巡检" })).toBeVisible();
    await page.getByRole("button", { name: "重做", exact: true }).click();
    const opened = page.waitForEvent("popup");
    await page.getByRole("button", { name: "预览", exact: true }).click();
    const preview = await opened;
    await expect(preview.getByRole("cell", { name: "客户资料示例" })).toBeVisible();
    await preview.close();
  });
});
