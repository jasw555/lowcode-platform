import { openEditor } from "./workspaceHelpers";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { copyCurrentSource } from "./sourceHelpers";

interface BrowserErrors {
  readonly messages: string[];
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

async function resetEditor(page: Page): Promise<void> {
  await openEditor(page);
  await expect(page.getByTestId("editor-app")).toBeVisible();
  await expect(
    page.frameLocator('[data-testid="preview-frame"]').getByTestId("canvas-root"),
  ).toBeVisible();
}

async function importDsl(
  page: Page,
  fileName: string,
  schema: Readonly<Record<string, unknown>>,
): Promise<void> {
  const chooserPromise = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "导入 DSL" }).click();
  await (await chooserPromise).setFiles({
    name: fileName,
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(schema), "utf8"),
  });
}

function settingItem(page: Page, label: string): Locator {
  return page
    .getByTestId("setting-panel")
    .locator(".ant-form-item")
    .filter({ has: page.locator("label", { hasText: label }) });
}

test.describe("组件联动、图层与媒体物料", () => {
  test.beforeEach(async ({ page }) => {
    await resetEditor(page);
  });

  test("预览页点击按钮可以修改目标文本组件", async ({ page }) => {
    const browserErrors = observeBrowserErrors(page);
    const linkagePage = {
      schemaVersion: 1,
      id: "linkage-page",
      title: "组件联动预览",
      canvas: { width: 900, height: 600 },
      components: [
        {
          id: "linkage-text",
          componentName: "Text",
          layout: {
            mode: "absolute",
            x: 100,
            y: 80,
            width: 260,
            zIndex: 1,
          },
          props: {
            text: "联动前",
            tag: "h2",
            fontSize: 28,
            fontWeight: 700,
            color: "#262626",
            textAlign: "left",
          },
          children: [],
        },
        {
          id: "linkage-button",
          componentName: "Button",
          layout: {
            mode: "absolute",
            x: 100,
            y: 160,
            width: 180,
            zIndex: 2,
          },
          props: {
            text: "切换文本",
            variant: "solid",
            size: "medium",
            backgroundColor: "#1677FF",
            textColor: "#FFFFFF",
            disabled: false,
          },
          events: {
            click: {
              kind: "action",
              action: "setComponentProps",
              args: {
                targetId: "linkage-text",
                props: { text: "联动成功" },
              },
            },
          },
          children: [],
        },
      ],
    };

    await importDsl(page, "linkage.schema.json", linkagePage);
    await expect(
      page
        .frameLocator('[data-testid="preview-frame"]')
        .getByText("联动前", { exact: true }),
    ).toBeVisible();

    const popupPromise = page.waitForEvent("popup");
    await page.getByRole("button", { name: "预览", exact: true }).click();
    const popup = await popupPromise;
    const popupErrors = observeBrowserErrors(popup);
    await popup.waitForURL(/preview\.html\?token=/);

    await expect(popup.getByText("联动前", { exact: true })).toBeVisible();
    await popup.getByRole("button", { name: "切换文本" }).click();
    await expect(popup.getByText("联动成功", { exact: true })).toBeVisible();
    await expect(popup.getByText("联动前", { exact: true })).toHaveCount(0);
    await popup.close();

    expect(browserErrors.messages).toEqual([]);
    expect(popupErrors.messages).toEqual([]);
  });

  test("可从按钮属性面板配置目标组件和属性联动", async ({ page }) => {
    const linkagePage = {
      schemaVersion: 1,
      id: "linkage-editor-page",
      title: "可视化配置联动",
      canvas: { width: 900, height: 600 },
      components: [
        {
          id: "editor-linkage-text",
          componentName: "Text",
          layout: {
            mode: "absolute",
            x: 100,
            y: 80,
            width: 260,
            zIndex: 1,
          },
          props: {
            text: "配置前",
            tag: "h2",
            fontSize: 28,
            fontWeight: 700,
            color: "#262626",
            textAlign: "left",
          },
          children: [],
        },
        {
          id: "editor-linkage-button",
          componentName: "Button",
          layout: {
            mode: "absolute",
            x: 100,
            y: 160,
            width: 180,
            zIndex: 2,
          },
          props: {
            text: "执行联动",
            variant: "solid",
            size: "medium",
            backgroundColor: "#1677FF",
            textColor: "#FFFFFF",
            disabled: false,
          },
          children: [],
        },
      ],
    };

    await importDsl(page, "linkage-editor.schema.json", linkagePage);
    await page.getByRole("tab", { name: "大纲树" }).click();
    await page.locator('[data-outline-node-id="editor-linkage-button"]').click();

    const eventItem = settingItem(page, "点击事件");
    await eventItem.locator(".ant-select-selector").first().click();
    await page.getByTitle("设置组件属性").click();
    await expect(page.getByLabel("联动目标组件").first()).toContainText(
      "editor-linkage-text",
    );
    await expect(page.getByLabel("联动目标属性").first()).toContainText("内容");
    await eventItem
      .locator('input[placeholder="请输入文本内容"]')
      .fill("通过属性面板联动成功");
    await page.waitForTimeout(450);

    const popupPromise = page.waitForEvent("popup");
    await page.getByRole("button", { name: "预览", exact: true }).click();
    const popup = await popupPromise;
    await popup.waitForURL(/preview\.html\?token=/);
    await popup.getByRole("button", { name: "执行联动" }).click();
    await expect(
      popup.getByText("通过属性面板联动成功", { exact: true }),
    ).toBeVisible();
    await popup.close();

    await page.locator('[data-outline-node-id="editor-linkage-text"]').click();
    await page.getByRole("button", { name: /删除组件/ }).click();
    await page.getByRole("tab", { name: "源码" }).click();
    await page.getByText("PageSchema", { exact: true }).click();
    expect(await copyCurrentSource(page)).not.toContain(
      "setComponentProps",
    );
    await expect(page.locator(".editor-error")).toHaveCount(0);
  });

  test("可视化配置按钮往返切换容器背景色", async ({ page }) => {
    const browserErrors = observeBrowserErrors(page);
    const togglePage = {
      schemaVersion: 1,
      id: "toggle-state-page",
      title: "状态切换",
      canvas: { width: 900, height: 600 },
      components: [
        {
          id: "toggle-container",
          componentName: "Container",
          layout: {
            mode: "absolute",
            x: 80,
            y: 64,
            width: 320,
            height: 200,
            zIndex: 0,
          },
          props: {
            direction: "column",
            gap: 12,
            padding: 16,
            backgroundColor: "#FFFFFF",
            backgroundImage: "",
            backgroundSize: "cover",
            minHeight: 120,
            alignItems: "stretch",
            justifyContent: "flex-start",
          },
          children: [],
        },
        {
          id: "toggle-button",
          componentName: "Button",
          layout: {
            mode: "absolute",
            x: 480,
            y: 64,
            width: 180,
            zIndex: 1,
          },
          props: {
            text: "切换背景",
            variant: "solid",
            size: "medium",
            backgroundColor: "#1677FF",
            textColor: "#FFFFFF",
            disabled: false,
          },
          children: [],
        },
      ],
    };

    await importDsl(page, "toggle-state.schema.json", togglePage);
    await page.getByRole("tab", { name: "大纲树" }).click();
    await page.locator('[data-outline-node-id="toggle-button"]').click();

    const eventItem = settingItem(page, "点击事件");
    await eventItem.locator(".ant-select-selector").first().click();
    await page.getByTitle("切换组件状态").click();
    await expect(page.getByLabel("联动目标组件").first()).toContainText(
      "toggle-container",
    );
    await page.getByLabel("联动目标属性").first().click();
    await page.getByTitle("背景颜色").click();
    await eventItem.locator("input.ant-input").last().fill("#FF0000");
    await page.waitForTimeout(450);
    await expect(eventItem).toContainText("再次点击按钮会恢复");

    const popupPromise = page.waitForEvent("popup");
    await page.getByRole("button", { name: "预览", exact: true }).click();
    const popup = await popupPromise;
    const popupErrors = observeBrowserErrors(popup);
    await popup.waitForURL(/preview\.html\?token=/);
    const target = popup
      .locator('[data-low-code-node-id="toggle-container"]')
      .locator("div")
      .first();

    await popup.getByRole("button", { name: "切换背景" }).click();
    await expect(target).toHaveCSS("background-color", "rgb(255, 0, 0)");
    await popup.getByRole("button", { name: "切换背景" }).click();
    await expect(target).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await popup.close();

    expect(browserErrors.messages).toEqual([]);
    expect(popupErrors.messages).toEqual([]);
  });

  test("图层数值和置顶操作会立即更新 iframe 节点层级", async ({ page }) => {
    const browserErrors = observeBrowserErrors(page);
    const layerPage = {
      schemaVersion: 1,
      id: "layer-page",
      title: "图层操作",
      canvas: { width: 900, height: 600 },
      components: [
        {
          id: "layer-text",
          componentName: "Text",
          layout: {
            mode: "absolute",
            x: 120,
            y: 100,
            width: 260,
            zIndex: 1,
          },
          props: {
            text: "待调整图层",
            tag: "p",
            fontSize: 20,
            fontWeight: 400,
            color: "#262626",
            textAlign: "left",
          },
          children: [],
        },
        {
          id: "layer-button",
          componentName: "Button",
          layout: {
            mode: "absolute",
            x: 120,
            y: 100,
            width: 180,
            zIndex: 8,
          },
          props: {
            text: "参照图层",
            variant: "outline",
            size: "medium",
            backgroundColor: "#1677FF",
            textColor: "#1677FF",
            disabled: false,
          },
          children: [],
        },
      ],
    };

    await importDsl(page, "layer.schema.json", layerPage);
    await page.getByRole("tab", { name: "大纲树" }).click();
    await page.locator('[data-outline-node-id="layer-text"]').click();

    const frame = page.frameLocator('[data-testid="preview-frame"]');
    const textWrapper = frame.locator(
      '[data-free-canvas-node-id="layer-text"]',
    );
    await expect(textWrapper).toHaveCSS("z-index", "1");

    const zIndexInput = page.getByLabel("图层层级");
    await zIndexInput.fill("4");
    await zIndexInput.press("Enter");
    await expect(textWrapper).toHaveCSS("z-index", "4");

    await page.getByRole("button", { name: "置于顶层" }).click();
    await expect(textWrapper).toHaveCSS("z-index", "9");
    await expect(zIndexInput).toHaveValue("9");

    await zIndexInput.fill("-10");
    await zIndexInput.press("Enter");
    await expect(textWrapper).toHaveCSS("z-index", "-10");
    await expect(frame.getByTestId("canvas-root")).toHaveCSS(
      "isolation",
      "isolate",
    );
    await expect
      .poll(() =>
        textWrapper.evaluate((element) => {
          const rect = element.getBoundingClientRect();
          const hit = element.ownerDocument.elementFromPoint(
            rect.right - 4,
            rect.top + rect.height / 2,
          );
          return hit !== null && element.contains(hit);
        }),
      )
      .toBe(true);
    expect(browserErrors.messages).toEqual([]);
  });

  test("组件可通过右侧尺寸输入和画布控制点调整大小", async ({ page }) => {
    const sizePage = {
      schemaVersion: 1,
      id: "component-size-page",
      title: "组件尺寸",
      canvas: { width: 900, height: 600 },
      components: [
        {
          id: "size-button",
          componentName: "Button",
          layout: {
            mode: "absolute",
            x: 100,
            y: 80,
            width: 120,
            zIndex: 0,
          },
          props: {
            text: "调整大小",
            variant: "solid",
            size: "medium",
            backgroundColor: "#1677FF",
            textColor: "#FFFFFF",
            disabled: false,
          },
          children: [],
        },
      ],
    };

    await importDsl(page, "component-size.schema.json", sizePage);
    await page.getByRole("tab", { name: "大纲树" }).click();
    await page.locator('[data-outline-node-id="size-button"]').click();
    const frame = page.frameLocator('[data-testid="preview-frame"]');
    const wrapper = frame.locator('[data-free-canvas-node-id="size-button"]');

    await page.getByLabel("组件宽度").fill("240");
    await page.getByLabel("组件宽度").press("Enter");
    await page.getByLabel("组件高度").fill("64");
    await page.getByLabel("组件高度").press("Enter");
    await expect(wrapper).toHaveCSS("width", "240px");
    await expect(wrapper).toHaveCSS("height", "64px");
    await expect(wrapper.getByRole("button", { name: "调整大小" })).toHaveCSS(
      "height",
      "64px",
    );

    const resizeHandle = wrapper.locator(
      '[data-free-canvas-resize-handle="south-east"]',
    );
    await expect(resizeHandle).toBeVisible();
    await resizeHandle.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const startX = rect.left + rect.width / 2;
      const startY = rect.top + rect.height / 2;
      element.dispatchEvent(
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          buttons: 1,
          clientX: startX,
          clientY: startY,
          pointerId: 73,
          pointerType: "mouse",
        }),
      );
      element.ownerDocument.dispatchEvent(
        new PointerEvent("pointermove", {
          bubbles: true,
          buttons: 1,
          clientX: startX + 40,
          clientY: startY + 20,
          pointerId: 73,
          pointerType: "mouse",
        }),
      );
      element.ownerDocument.dispatchEvent(
        new PointerEvent("pointerup", {
          bubbles: true,
          button: 0,
          clientX: startX + 40,
          clientY: startY + 20,
          pointerId: 73,
          pointerType: "mouse",
        }),
      );
    });

    await expect(wrapper).toHaveCSS("width", "280px");
    await expect(wrapper).toHaveCSS("height", "84px");
    await expect(page.getByLabel("组件宽度")).toHaveValue("280");
    await expect(page.getByLabel("组件高度")).toHaveValue("84");
  });

  test("容器背景图填充和图片物料按 DSL 属性渲染", async ({ page }) => {
    const browserErrors = observeBrowserErrors(page);
    const imageSource =
      "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='90'%3E%3Crect width='160' height='90' fill='%231677ff'/%3E%3C/svg%3E";
    const mediaPage = {
      schemaVersion: 1,
      id: "media-page",
      title: "媒体物料",
      canvas: { width: 900, height: 600 },
      components: [
        {
          id: "media-container",
          componentName: "Container",
          layout: {
            mode: "absolute",
            x: 80,
            y: 64,
            width: 360,
            height: 240,
            zIndex: 0,
          },
          props: {
            direction: "column",
            gap: 12,
            padding: 16,
            backgroundColor: "#E6F4FF",
            backgroundImage: imageSource,
            backgroundSize: "stretch",
            minHeight: 120,
            alignItems: "stretch",
            justifyContent: "flex-start",
          },
          children: [],
        },
        {
          id: "media-image",
          componentName: "Image",
          layout: {
            mode: "absolute",
            x: 480,
            y: 64,
            width: 240,
            height: 160,
            zIndex: 1,
          },
          props: {
            src: imageSource,
            alt: "E2E 示例图片",
            objectFit: "contain",
            borderRadius: 18,
          },
          children: [],
        },
      ],
    };

    await expect(page.getByTestId("material-Image")).toBeVisible();
    await importDsl(page, "media.schema.json", mediaPage);

    const frame = page.frameLocator('[data-testid="preview-frame"]');
    const container = frame
      .locator('[data-free-canvas-node-id="media-container"]')
      .locator("[data-free-canvas-drop-zone]");
    await expect(container).toHaveCSS("background-color", "rgb(230, 244, 255)");
    await expect(container).toHaveCSS("background-size", "100% 100%");
    await expect(container).toHaveCSS(
      "background-image",
      /data:image\/svg\+xml/,
    );

    const image = frame.getByRole("img", { name: "E2E 示例图片" });
    await expect(image).toBeVisible();
    await expect(image).toHaveCSS("object-fit", "contain");
    await expect(image).toHaveCSS("border-radius", "18px");
    await expect(image).toHaveAttribute("src", imageSource);
    expect(browserErrors.messages).toEqual([]);
  });

  test("生产构建可按需加载生成器并下载源码 ZIP", async ({ page }) => {
    const browserErrors = observeBrowserErrors(page);
    const downloadPromise = page.waitForEvent("download");

    await page.getByRole("button", { name: "导出源码" }).click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toMatch(/\.zip$/);
    expect(await download.path()).not.toBeNull();
    expect(browserErrors.messages).toEqual([]);
  });
});
