import { openEditor, readSavedProject } from "./workspaceHelpers";
import { expect, test, type Locator, type Page } from "@playwright/test";

interface BrowserErrors {
  readonly messages: string[];
}

interface LogicalPoint {
  readonly x: number;
  readonly y: number;
}

function observeBrowserErrors(page: Page): BrowserErrors {
  const messages: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      messages.push(`console: ${message.text()}`);
    }
  });
  page.on("pageerror", (error) => {
    messages.push(`pageerror: ${error.message}`);
  });
  return { messages };
}

async function getLogicalScale(target: Locator): Promise<number> {
  const box = await target.boundingBox();
  const logicalWidth = await target.evaluate((element) => element.clientWidth);
  if (box === null || logicalWidth === 0) {
    throw new Error("目标画布没有可见边界");
  }
  return box.width / logicalWidth;
}

async function dragToLogicalPoint(
  page: Page,
  source: Locator,
  target: Locator,
  point: LogicalPoint,
): Promise<void> {
  const sourceBox = await source.boundingBox();
  const targetBox = await target.boundingBox();
  const scale = await getLogicalScale(target);
  if (sourceBox === null || targetBox === null) {
    throw new Error("拖拽源或目标没有可见边界");
  }

  await page.mouse.move(
    sourceBox.x + sourceBox.width / 2,
    sourceBox.y + sourceBox.height / 2,
  );
  await page.mouse.down();
  await page.waitForTimeout(100);
  await page.mouse.move(
    targetBox.x + point.x * scale,
    targetBox.y + point.y * scale,
    { steps: 24 },
  );
  await page.waitForTimeout(150);
  await page.mouse.up();
}

async function moveNodeBy(
  page: Page,
  node: Locator,
  canvas: Locator,
  delta: LogicalPoint,
): Promise<void> {
  const nodeBox = await node.boundingBox();
  const scale = await getLogicalScale(canvas);
  if (nodeBox === null) {
    throw new Error("待移动节点没有可见边界");
  }
  const start = {
    x: nodeBox.x + Math.min(nodeBox.width / 2, 24),
    y: nodeBox.y + Math.min(nodeBox.height / 2, 16),
  };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(
    start.x + delta.x * scale,
    start.y + delta.y * scale,
    { steps: 20 },
  );
  await page.mouse.up();
}

async function readNodePosition(node: Locator): Promise<LogicalPoint> {
  return node.evaluate((element) => ({
    x: Number.parseFloat(window.getComputedStyle(element).left),
    y: Number.parseFloat(window.getComputedStyle(element).top),
  }));
}

async function expectNodePosition(
  node: Locator,
  expected: LogicalPoint,
): Promise<void> {
  await expect
    .poll(() => readNodePosition(node))
    .toEqual({ x: Math.round(expected.x), y: Math.round(expected.y) });
}

function settingItem(page: Page, label: string): Locator {
  return page
    .getByTestId("setting-panel")
    .locator(".ant-form-item")
    .filter({ has: page.locator("label", { hasText: label }) });
}

test.describe("低代码编辑器", () => {
  test.beforeEach(async ({ page }) => {
    await openEditor(page);
    await expect(page.getByTestId("editor-app")).toBeVisible();
    await expect(
      page.frameLocator('[data-testid="preview-frame"]').getByTestId("canvas-root"),
    ).toBeVisible();
  });

  test("按鼠标落点跨 iframe 新增、选择高亮、编辑、撤销重做与恢复", async ({
    page,
  }) => {
    const browserErrors = observeBrowserErrors(page);
    const frame = page.frameLocator('[data-testid="preview-frame"]');
    const canvas = frame.getByTestId("canvas-root");

    await dragToLogicalPoint(
      page,
      page.getByTestId("material-Text"),
      canvas,
      { x: 160, y: 120 },
    );
    const textNode = frame.getByText("文本", { exact: true });
    const wrapper = frame.locator("[data-free-canvas-node-id]").first();
    await expect(textNode).toBeVisible();
    await expectNodePosition(wrapper, { x: 160, y: 120 });
    await page.waitForTimeout(450);

    await textNode.click();
    await expect(wrapper).toHaveCSS("outline-style", "solid");
    const contentInput = settingItem(page, "内容").locator("input");
    await contentInput.fill("可视化标题");
    await expect(frame.getByText("可视化标题", { exact: true })).toBeVisible();

    await page.waitForTimeout(450);
    await page.getByRole("button", { name: "撤销" }).click();
    await expect(frame.getByText("文本", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "重做" }).click();
    await expect(frame.getByText("可视化标题", { exact: true })).toBeVisible();

    await page.waitForTimeout(650);
    await page.reload();
    await expect(frame.getByText("可视化标题", { exact: true })).toBeVisible();
    await expectNodePosition(
      frame.locator("[data-free-canvas-node-id]").first(),
      { x: 160, y: 120 },
    );
    expect(browserErrors.messages).toEqual([]);
  });

  test("容器使用局部坐标接收嵌套物料，Setter 注册表保持可用", async ({
    page,
  }) => {
    const browserErrors = observeBrowserErrors(page);
    const frame = page.frameLocator('[data-testid="preview-frame"]');
    const canvas = frame.getByTestId("canvas-root");

    await dragToLogicalPoint(
      page,
      page.getByTestId("material-Container"),
      canvas,
      { x: 100, y: 80 },
    );
    const containerNode = frame.locator("[data-free-canvas-node-id]").first();
    const container = containerNode.locator("[data-free-canvas-drop-zone]");
    await expectNodePosition(containerNode, { x: 100, y: 80 });

    await dragToLogicalPoint(
      page,
      page.getByTestId("material-Text"),
      container,
      { x: 72, y: 60 },
    );
    const nestedTextNode = containerNode.locator("[data-free-canvas-node-id]");
    await expect(container.getByText("文本", { exact: true })).toBeVisible();
    await expectNodePosition(nestedTextNode, { x: 72, y: 60 });

    await containerNode.click({ position: { x: 8, y: 8 } });
    const gapInput = settingItem(page, "元素间距").locator("input");
    await gapInput.fill("24");
    await expect(container).toHaveCSS("gap", "24px");

    const directionItem = settingItem(page, "排列方向");
    await directionItem.locator(".ant-select-selector").click();
    await page.getByTitle("横向").click();
    await expect(container).toHaveCSS("flex-direction", "row");

    const backgroundItem = settingItem(page, "背景颜色");
    await backgroundItem.locator("input").fill("#F0F7FF");
    await expect(container).toHaveCSS("background-color", "rgb(240, 247, 255)");

    await dragToLogicalPoint(
      page,
      page.getByTestId("material-Button"),
      canvas,
      { x: 520, y: 120 },
    );
    const buttonNode = frame.getByRole("button", { name: "按钮" });
    await buttonNode.click();
    await settingItem(page, "禁用").getByRole("switch").click();
    await expect(buttonNode).toBeDisabled();

    const eventItem = settingItem(page, "点击事件");
    await eventItem.locator(".ant-select-selector").click();
    await page.getByTitle("弹窗提示").click();
    await eventItem.locator('input[placeholder="请输入提示内容"]').fill(
      "来自 DSL 的提示",
    );
    expect(browserErrors.messages).toEqual([]);
  });

  test("画布宽高、缩放、滚动和自由移动保持逻辑坐标且不自动排序", async (
    { page },
    testInfo,
  ) => {
    const browserErrors = observeBrowserErrors(page);
    const frame = page.frameLocator('[data-testid="preview-frame"]');
    const canvas = frame.getByTestId("canvas-root");

    await page.getByLabel("画布宽度").fill("1800");
    await page.getByLabel("画布高度").fill("1000");
    await page.locator('.ant-select[aria-label="画布缩放"]').click();
    await page.getByRole("option", { name: "50%", exact: true }).click();
    await expect(page.getByTestId("preview-frame")).toHaveAttribute(
      "data-canvas-zoom",
      "0.5",
    );

    const canvasStage = page.getByTestId("canvas-stage");
    await canvasStage.evaluate((element) => {
      element.scrollLeft = 120;
    });
    await dragToLogicalPoint(
      page,
      page.getByTestId("material-Text"),
      canvas,
      { x: 500, y: 300 },
    );
    const firstNode = frame.locator("[data-free-canvas-node-id]").first();
    await expectNodePosition(firstNode, { x: 500, y: 300 });

    if (testInfo.project.name === "webkit") {
      // Playwright WebKit 不会把 page.mouse 的 PointerMove 路由进经过
      // transform 的 iframe；上面的 50% 落点已验证缩放坐标，移动在 100% 验证。
      await page.locator('.ant-select[aria-label="画布缩放"]').click();
      await page.getByRole("option", { name: "100%", exact: true }).click();
    }

    await moveNodeBy(page, firstNode, canvas, { x: 160, y: 100 });
    await expectNodePosition(firstNode, { x: 660, y: 400 });
    await page.getByRole("button", { name: "撤销" }).click();
    await expectNodePosition(firstNode, { x: 500, y: 300 });

    if (testInfo.project.name === "webkit") {
      await page.locator('.ant-select[aria-label="画布缩放"]').click();
      await page.getByRole("option", { name: "50%", exact: true }).click();
    }

    await dragToLogicalPoint(
      page,
      page.getByTestId("material-Text"),
      canvas,
      { x: 900, y: 520 },
    );
    const wrappers = frame.locator("[data-free-canvas-node-id]");
    await expect(wrappers).toHaveCount(2);
    if (testInfo.project.name === "webkit") {
      await page.locator('.ant-select[aria-label="画布缩放"]').click();
      await page.getByRole("option", { name: "100%", exact: true }).click();
    }
    const storedOrderBeforeMove = await wrappers.evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("data-free-canvas-node-id")),
    );
    await moveNodeBy(page, wrappers.first(), canvas, { x: 300, y: 80 });
    expect(
      await wrappers.evaluateAll((elements) =>
        elements.map((element) => element.getAttribute("data-free-canvas-node-id")),
      ),
    ).toEqual(storedOrderBeforeMove);

    await page.getByLabel("画布宽度").fill("1000");
    await expect(page.getByLabel("画布宽度")).toHaveValue("1800");
    await expect(page.locator(".editor-error")).toContainText(
      "画布不能小于当前内容范围",
    );

    await expect.poll(() => readSavedProject(page)).toMatchObject({
      pages: [{
        path: "/",
        page: {
          canvas: { width: 1800, height: 1000 },
          components: [
            { layout: { mode: "absolute" } },
            { layout: { mode: "absolute", x: 900, y: 520 } },
          ],
        },
      }],
    });
    expect(await readSavedProject(page)).not.toHaveProperty("canvasZoom");
    expect(browserErrors.messages).toEqual([]);
  });

  test("节点离开 iframe 后仍可继续移动并夹取到画布边界", async (
    { page },
    testInfo,
  ) => {
    const browserErrors = observeBrowserErrors(page);
    const frame = page.frameLocator('[data-testid="preview-frame"]');
    const canvas = frame.getByTestId("canvas-root");

    await dragToLogicalPoint(
      page,
      page.getByTestId("material-Text"),
      canvas,
      { x: 500, y: 120 },
    );
    const node = frame.locator("[data-free-canvas-node-id]").first();
    await expectNodePosition(node, { x: 500, y: 120 });

    const nodeBox = await node.boundingBox();
    if (nodeBox === null) {
      throw new Error("待移动节点没有可见边界");
    }
    const start = {
      x: nodeBox.x + Math.min(nodeBox.width / 2, 24),
      y: nodeBox.y + Math.min(nodeBox.height / 2, 16),
    };
    if (testInfo.project.name === "webkit") {
      // Playwright WebKit 无法用 page.mouse 在 iframe 内开始该跨文档手势，
      // 因此用浏览器原生 PointerEvent 验证同一父文档坐标转换与提交链路。
      const logicalStart = await node.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return {
          x: rect.left + Math.min(rect.width / 2, 24),
          y: rect.top + Math.min(rect.height / 2, 16),
        };
      });
      await node.dispatchEvent("pointerdown", {
        bubbles: true,
        button: 0,
        clientX: logicalStart.x,
        clientY: logicalStart.y,
        pointerId: 42,
        pointerType: "mouse",
      });
      await expect(page.locator("[data-free-canvas-drag-surface]")).toHaveCount(1);
      const frameBox = await page.getByTestId("preview-frame").boundingBox();
      const scale = await getLogicalScale(canvas);
      if (frameBox === null) {
        throw new Error("iframe 没有可见边界");
      }
      const parentPoint = {
        x: frameBox.x + (logicalStart.x + 370) * scale,
        y: frameBox.y + logicalStart.y * scale,
      };
      await page.evaluate((point) => {
        document.dispatchEvent(
          new PointerEvent("pointermove", {
            bubbles: true,
            clientX: point.x,
            clientY: point.y,
            pointerId: 42,
            pointerType: "mouse",
          }),
        );
        document.dispatchEvent(
          new PointerEvent("pointerup", {
            bubbles: true,
            clientX: point.x,
            clientY: point.y,
            pointerId: 42,
            pointerType: "mouse",
          }),
        );
      }, parentPoint);
    } else {
      await node.hover({
        position: {
          x: Math.min(nodeBox.width / 2, 24),
          y: Math.min(nodeBox.height / 2, 16),
        },
      });
      await page.mouse.down();
      await expect(page.locator("[data-free-canvas-drag-surface]")).toHaveCount(1);
      await page.mouse.move(start.x + 370, start.y, { steps: 20 });
      await page.mouse.up();
    }
    await expectNodePosition(node, { x: 824, y: 120 });
    await page.getByRole("button", { name: "撤销" }).click();
    await expectNodePosition(node, { x: 500, y: 120 });
    expect(browserErrors.messages).toEqual([]);
  });

  test("DSL 导入事务性成立，并保持父子文档样式隔离", async ({ page }) => {
    const browserErrors = observeBrowserErrors(page);
    const frame = page.frameLocator('[data-testid="preview-frame"]');
    const validPage = {
      schemaVersion: 1,
      id: "imported-page",
      title: "导入页面",
      canvas: { width: 960, height: 640 },
      components: [
        {
          id: "imported-text",
          componentName: "Text",
          layout: { mode: "absolute", x: 80, y: 64, width: 260 },
          props: {
            text: "导入成功",
            tag: "h2",
            fontSize: 28,
            fontWeight: 700,
            color: "#123456",
            textAlign: "center",
          },
          children: [],
        },
      ],
    };

    const chooserPromise = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "导入 DSL" }).click();
    await (await chooserPromise).setFiles({
      name: "valid.schema.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(validPage), "utf8"),
    });
    await expect(frame.getByText("导入成功", { exact: true })).toBeVisible();

    const invalidChooserPromise = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "导入 DSL" }).click();
    await (await invalidChooserPromise).setFiles({
      name: "invalid.schema.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ ...validPage, schemaVersion: 2 }), "utf8"),
    });
    await expect(frame.getByText("导入成功", { exact: true })).toBeVisible();
    await expect(page.getByText(/DSL 导入失败/)).toBeVisible();

    const outOfBoundsChooserPromise = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "导入 DSL" }).click();
    await (await outOfBoundsChooserPromise).setFiles({
      name: "out-of-bounds.schema.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          ...validPage,
          components: [
            {
              ...validPage.components[0],
              layout: {
                mode: "absolute",
                x: 800,
                y: 64,
                width: 260,
              },
            },
          ],
        }),
        "utf8",
      ),
    });
    await expect(frame.getByText("导入成功", { exact: true })).toBeVisible();
    await expect(page.locator(".editor-error")).toContainText("超出父级可用范围");

    const editorBackground = await page.locator("body").evaluate((element) =>
      getComputedStyle(element).backgroundColor,
    );
    const frameBackground = await frame.locator("body").evaluate((element) =>
      getComputedStyle(element).backgroundColor,
    );
    expect(editorBackground).not.toBe(frameBackground);
    expect(browserErrors.messages).toEqual([]);
  });

  test("新窗口预览只加载生产态页面并保留布局与结构化事件", async ({ page }) => {
    const browserErrors = observeBrowserErrors(page);
    const previewPage = {
      schemaVersion: 1,
      id: "preview-page",
      title: "独立预览",
      canvas: { width: 900, height: 600 },
      components: [
        {
          id: "preview-button",
          componentName: "Button",
          layout: { mode: "absolute", x: 140, y: 96, width: 160 },
          props: {
            text: "预览按钮",
            variant: "solid",
            size: "medium",
            backgroundColor: "#1677FF",
            textColor: "#FFFFFF",
            disabled: false,
          },
          events: {
            click: {
              kind: "action",
              action: "alert",
              args: { message: "预览事件生效" },
            },
          },
          children: [],
        },
      ],
    };

    const chooserPromise = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "导入 DSL" }).click();
    await (await chooserPromise).setFiles({
      name: "preview.schema.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(previewPage), "utf8"),
    });

    const popupPromise = page.waitForEvent("popup");
    await page.getByRole("button", { name: /预览/ }).click();
    const popup = await popupPromise;
    const popupErrors = observeBrowserErrors(popup);
    await popup.waitForURL(/preview\.html\?token=/);
    expect(await popup.evaluate(() => window.opener === null)).toBe(true);
    await expect(popup.getByRole("button", { name: "预览按钮" })).toBeVisible();
    await expect(popup.getByTestId("editor-app")).toHaveCount(0);
    await expect(popup.locator("main")).toHaveCSS("width", "900px");
    await expect(
      popup.locator('[data-low-code-node-id="preview-button"]'),
    ).toHaveCSS("left", "140px");

    const dialogPromise = popup.waitForEvent("dialog");
    const clickPromise = popup.getByRole("button", { name: "预览按钮" }).click();
    const dialog = await dialogPromise;
    expect(dialog.message()).toBe("预览事件生效");
    await dialog.dismiss();
    await clickPromise;
    await popup.close();
    expect(browserErrors.messages).toEqual([]);
    expect(popupErrors.messages).toEqual([]);
  });

  test("浏览器拦截新窗口时保留编辑状态且不创建预览快照", async ({ page }) => {
    await page.evaluate(() => {
      Object.defineProperty(window, "open", {
        configurable: true,
        value: (): null => null,
      });
    });

    await page.getByRole("button", { name: "预览", exact: true }).click();
    await expect(page.locator(".editor-error")).toContainText(
      "浏览器阻止了新窗口",
    );
    await expect(page.getByTestId("editor-app")).toBeVisible();
    await expect(
      page.frameLocator('[data-testid="preview-frame"]').getByTestId("canvas-root"),
    ).toBeVisible();
    const previewKeys = await page.evaluate(() =>
      Object.keys(window.localStorage).filter((key) =>
        key.startsWith("low-code:preview:v1:"),
      ),
    );
    expect(previewKeys).toEqual([]);
  });
});
