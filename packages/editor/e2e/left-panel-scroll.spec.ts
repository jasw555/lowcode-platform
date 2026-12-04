import { openEditor } from "./workspaceHelpers";
import { expect, test, type Page } from "@playwright/test";
import { copyCurrentSource } from "./sourceHelpers";

async function resetEditor(page: Page): Promise<void> {
  await openEditor(page);
  await expect(page.getByTestId("editor-app")).toBeVisible();
}

test.describe("左侧工作区与画布滚动", () => {
  test.beforeEach(async ({ page }) => {
    await resetEditor(page);
  });

  test("物料库、大纲树与双源码视图可切换并保持节点选中联动", async ({
    page,
  }) => {
    await expect(page.getByTestId("material-Text")).toBeVisible();

    const importedPage = {
      schemaVersion: 1,
      id: "left-panel-page",
      title: "左栏联动页面",
      canvas: { width: 1024, height: 768 },
      components: [
        {
          id: "outline-container",
          componentName: "Container",
          layout: {
            mode: "absolute",
            x: 80,
            y: 60,
            width: 400,
            height: 260,
          },
          props: {
            direction: "column",
            gap: 12,
            padding: 16,
            backgroundColor: "#FFFFFF",
            minHeight: 120,
            alignItems: "stretch",
            justifyContent: "flex-start",
          },
          children: [
            {
              id: "outline-text",
              componentName: "Text",
              layout: {
                mode: "absolute",
                x: 24,
                y: 20,
                width: 180,
              },
              props: {
                text: "大纲节点",
                tag: "p",
                fontSize: 16,
                fontWeight: 400,
                color: "#000000",
                textAlign: "left",
              },
              children: [],
            },
          ],
        },
      ],
    };

    const chooserPromise = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "导入 DSL" }).click();
    await (await chooserPromise).setFiles({
      name: "left-panel.schema.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(importedPage), "utf8"),
    });

    await page.getByRole("tab", { name: "大纲树" }).click();
    await expect(page.getByTestId("outline-tree")).toBeVisible();
    await expect(
      page.locator('[data-outline-node-id="outline-container"]'),
    ).toBeVisible();
    await page.locator('[data-outline-node-id="outline-text"]').click();
    await expect(page.getByTestId("setting-panel")).toContainText(
      "outline-text",
    );
    await expect(
      page
        .frameLocator('[data-testid="preview-frame"]')
        .locator('[data-free-canvas-node-id="outline-text"]'),
    ).toHaveCSS("outline-style", "solid");

    await page.getByRole("tab", { name: "源码" }).click();
    await expect(page.getByText("App.tsx", { exact: true })).toBeVisible();
    expect(await copyCurrentSource(page)).toContain(
      "export function App",
    );
    await page.getByText("PageSchema", { exact: true }).click();
    const schemaSource = await copyCurrentSource(page);
    expect(schemaSource).toContain(
      '"id": "outline-text"',
    );
    expect(schemaSource).toContain(
      '"text": "大纲节点"',
    );
    const copyButton = page.getByRole("button", {
      name: "复制当前源码",
    });
    await expect(copyButton).toBeVisible();
    await copyButton.click();
    await expect(page.getByText("PageSchema 已复制").last()).toBeVisible();
  });

  test("100% 缩放下中间视口支持横向和纵向独立滚动", async ({ page }) => {
    const canvasStage = page.getByTestId("canvas-stage");
    await expect(page.getByRole("combobox", { name: "画布缩放", exact: true })).toHaveValue("100%");

    const metrics = await canvasStage.evaluate((element) => ({
      clientHeight: element.clientHeight,
      clientWidth: element.clientWidth,
      overflowX: getComputedStyle(element).overflowX,
      overflowY: getComputedStyle(element).overflowY,
      scrollHeight: element.scrollHeight,
      scrollWidth: element.scrollWidth,
    }));

    expect(metrics.overflowX).toBe("auto");
    expect(metrics.overflowY).toBe("auto");
    expect(metrics.scrollWidth).toBeGreaterThan(metrics.clientWidth);
    expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);

    const position = await canvasStage.evaluate((element) => {
      element.scrollTo({ left: 120, top: 160 });
      return { left: element.scrollLeft, top: element.scrollTop };
    });
    expect(position.left).toBeGreaterThan(0);
    expect(position.top).toBeGreaterThan(0);

    await canvasStage.evaluate((element) => {
      element.scrollTo({ left: 0, top: 0 });
    });
    await page
      .frameLocator('[data-testid="preview-frame"]')
      .locator("body")
      .dispatchEvent("wheel", {
        bubbles: true,
        cancelable: true,
        deltaX: 0,
        deltaY: 180,
      });
    await expect
      .poll(() => canvasStage.evaluate((element) => element.scrollTop))
      .toBeGreaterThan(0);
  });
});
