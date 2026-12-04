import { openEditor } from "./workspaceHelpers";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { copyCurrentSource } from "./sourceHelpers";

interface TextNode {
  readonly id: string;
  readonly componentName: "Text";
  readonly layout: { readonly mode: "absolute"; readonly x: number; readonly y: number; readonly width: number };
  readonly props: Readonly<Record<string, string | number>>;
  readonly children: readonly [];
}

function createTextNode(id: string, text: string, y: number): TextNode {
  return {
    id,
    componentName: "Text",
    layout: { mode: "absolute", x: 24, y, width: 180 },
    props: { text, tag: "p", fontSize: 16, fontWeight: 400, color: "#000000", textAlign: "left" },
    children: [],
  };
}

async function importPage(page: Page, components: readonly unknown[]): Promise<void> {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "导入 DSL" }).click();
  await (await chooser).setFiles({
    name: "history.schema.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({
      schemaVersion: 1,
      id: "history-page",
      title: "历史回归页面",
      canvas: { width: 1024, height: 768 },
      components,
    }), "utf8"),
  });
}

function contentInput(page: Page): Locator {
  return page.getByTestId("setting-panel").locator(".ant-form-item")
    .filter({ has: page.locator("label", { hasText: "内容" }) }).locator("input");
}

async function showSchema(page: Page): Promise<void> {
  await page.getByRole("tab", { name: "源码" }).click();
  await page.getByText("PageSchema", { exact: true }).click();
  await expect(page.getByTestId("source-code")).toBeVisible();
}

test.describe("编辑文档历史一致性", () => {
  test.beforeEach(async ({ page }) => {
    await openEditor(page);
    await expect(page.getByTestId("editor-app")).toBeVisible();
    await expect(page.frameLocator('[data-testid="preview-frame"]').getByTestId("canvas-root")).toBeVisible();
  });

  test("删除容器清理外部事件引用，一次撤销恢复子树和动作序列", async ({ page }) => {
    const frame = page.frameLocator('[data-testid="preview-frame"]');
    await importPage(page, [
      {
        id: "history-container",
        componentName: "Container",
        layout: { mode: "absolute", x: 40, y: 40, width: 360, height: 220 },
        props: { direction: "column", gap: 12, padding: 16, backgroundColor: "#FFFFFF", minHeight: 120, alignItems: "stretch", justifyContent: "flex-start" },
        children: [createTextNode("history-child", "容器子节点", 24)],
      },
      {
        id: "history-button",
        componentName: "Button",
        layout: { mode: "absolute", x: 440, y: 40, width: 160 },
        props: { text: "联动按钮", variant: "solid", size: "medium", backgroundColor: "#1677FF", textColor: "#FFFFFF", disabled: false },
        events: {
          click: {
            kind: "sequence",
            actions: [
              { kind: "action", action: "setComponentProps", args: { targetId: "history-child", props: { text: "联动结果" } } },
              { kind: "action", action: "alert", args: { message: "保留此动作" } },
            ],
          },
        },
        children: [],
      },
    ]);
    await expect(frame.getByText("容器子节点", { exact: true })).toBeVisible();
    await page.getByRole("tab", { name: "大纲树" }).click();
    await page.locator('[data-outline-node-id="history-container"]').click();
    await page.getByRole("button", { name: "删除组件" }).click();

    await expect(frame.locator('[data-free-canvas-node-id="history-container"]')).toHaveCount(0);
    await expect(frame.locator('[data-free-canvas-node-id="history-child"]')).toHaveCount(0);
    await showSchema(page);
    const sourceAfterDelete = await copyCurrentSource(page);
    expect(sourceAfterDelete).not.toContain("history-child");
    expect(sourceAfterDelete).not.toContain("setComponentProps");
    expect(sourceAfterDelete).toContain("保留此动作");

    await page.getByRole("button", { name: "撤销", exact: true }).click();
    await expect(frame.getByText("容器子节点", { exact: true })).toBeVisible();
    const sourceAfterUndo = await copyCurrentSource(page);
    expect(sourceAfterUndo).toContain('"targetId": "history-child"');
    expect(sourceAfterUndo).toContain("保留此动作");
    await expect(page.getByRole("button", { name: "撤销", exact: true })).toBeDisabled();

    await page.getByRole("button", { name: "重做", exact: true }).click();
    await expect(frame.locator('[data-free-canvas-node-id="history-child"]')).toHaveCount(0);
    const sourceAfterRedo = await copyCurrentSource(page);
    expect(sourceAfterRedo).not.toContain("history-child");
    expect(sourceAfterRedo).toContain("保留此动作");
  });

  test("快速切换节点编辑分别撤销，撤销后继续编辑清空重做分支", async ({ page }) => {
    const frame = page.frameLocator('[data-testid="preview-frame"]');
    await importPage(page, [
      createTextNode("history-first", "第一段文本", 24),
      createTextNode("history-second", "第二段文本", 100),
    ]);
    await frame.getByText("第一段文本", { exact: true }).click();
    await contentInput(page).fill("第一段已修改");
    await frame.getByText("第二段文本", { exact: true }).click();
    await contentInput(page).fill("第二段已修改");
    await page.getByRole("button", { name: "撤销", exact: true }).click();

    await expect(frame.getByText("第一段已修改", { exact: true })).toBeVisible();
    await expect(frame.getByText("第二段文本", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "重做", exact: true })).toBeEnabled();

    await frame.getByText("第二段文本", { exact: true }).click();
    await contentInput(page).fill("第二段新分支");
    await expect(page.getByRole("button", { name: "重做", exact: true })).toBeDisabled();
    await page.getByRole("button", { name: "撤销", exact: true }).click();
    await expect(frame.getByText("第二段文本", { exact: true })).toBeVisible();
    await expect(frame.getByText("第一段已修改", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "撤销", exact: true }).click();
    await expect(frame.getByText("第一段文本", { exact: true })).toBeVisible();
  });
});
