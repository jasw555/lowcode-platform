import { openEditor, readSavedProject } from "./workspaceHelpers";
import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";

const imageFile = {
  name: "local-photo.svg",
  mimeType: "image/svg+xml",
  buffer: Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><rect width="80" height="40" fill="#1677ff"/></svg>',
    "utf8",
  ),
};
const backgroundFile = {
  name: "local-background.svg",
  mimeType: "image/svg+xml",
  buffer: Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><rect width="120" height="60" fill="#52c41a"/></svg>',
    "utf8",
  ),
};
const imageSource = `data:${imageFile.mimeType};base64,${imageFile.buffer.toString("base64")}`;
const backgroundSource = `data:${backgroundFile.mimeType};base64,${backgroundFile.buffer.toString("base64")}`;
const initialSource =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='10'/%3E";

async function prepareMediaPage(page: Page): Promise<void> {
  await openEditor(page);
  await expect(page.getByTestId("editor-app")).toBeVisible();
  const chooserPromise = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "导入 DSL" }).click();
  await (await chooserPromise).setFiles({
    name: "local-media.schema.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({
      schemaVersion: 1,
      id: "local-media-page",
      title: "本地图片上传",
      canvas: { width: 900, height: 600 },
      components: [
        {
          id: "local-image",
          componentName: "Image",
          layout: { mode: "absolute", x: 40, y: 40, width: 240, height: 160 },
          props: {
            src: initialSource,
            alt: "本地上传图片",
            objectFit: "contain",
            borderRadius: 8,
          },
          children: [],
        },
        {
          id: "local-container",
          componentName: "Container",
          layout: { mode: "absolute", x: 340, y: 40, width: 320, height: 200 },
          props: {
            direction: "column",
            gap: 12,
            padding: 16,
            backgroundColor: "#FFFFFF",
            backgroundImage: "",
            backgroundSize: "contain",
            minHeight: 120,
            alignItems: "stretch",
            justifyContent: "flex-start",
          },
          children: [],
        },
      ],
    }), "utf8"),
  });
}

async function expectLoadedImage(image: Locator): Promise<void> {
  await expect(image).toBeVisible();
  await expect(image).toHaveAttribute("src", imageSource);
  await expect.poll(() => image.evaluate((element) =>
    element instanceof HTMLImageElement && element.complete && element.naturalWidth === 80,
  )).toBe(true);
}

async function expectLoadedBackground(container: Locator): Promise<void> {
  await expect(container).toHaveCSS("background-image", `url("${backgroundSource}")`);
  const width = await container.evaluate(async (element): Promise<number> => {
    const cssImage = getComputedStyle(element).backgroundImage;
    const source: unknown = JSON.parse(cssImage.slice(4, -1));
    if (typeof source !== "string") {
      throw new Error("容器背景图片地址无效");
    }
    const image = new Image();
    image.src = source;
    await image.decode();
    return image.naturalWidth;
  });
  expect(width).toBe(120);
}

test("本地图片和容器背景支持上传、历史恢复、保存、预览及 DSL 导出", async ({ page }) => {
  await prepareMediaPage(page);
  const frame = page.frameLocator('[data-testid="preview-frame"]');
  const image = frame.getByRole("img", { name: "本地上传图片" });
  const containerNode = frame.locator('[data-free-canvas-node-id="local-container"]');
  const container = containerNode.locator("[data-free-canvas-drop-zone]");

  await image.click();
  const chooserPromise = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "上传本地图片", exact: true }).click();
  await (await chooserPromise).setFiles(imageFile);
  await expectLoadedImage(image);

  await page.getByRole("button", { name: "撤销", exact: true }).click();
  await expect(image).toHaveAttribute("src", initialSource);
  await page.getByRole("button", { name: "重做", exact: true }).click();
  await expectLoadedImage(image);

  await containerNode.click();
  await page.getByLabel("背景图片本地文件", { exact: true }).setInputFiles(backgroundFile);
  await expectLoadedBackground(container);
  await page.getByRole("button", { name: "撤销", exact: true }).click();
  await expect(container).toHaveCSS("background-image", "none");
  await expectLoadedImage(image);
  await page.getByRole("button", { name: "重做", exact: true }).click();
  await expectLoadedBackground(container);

  const expectedProject = {
    schemaVersion: 1,
    pages: [{
      path: "/",
      page: {
        id: "local-media-page",
        components: [
          { id: "local-image", props: { src: imageSource } },
          { id: "local-container", props: { backgroundImage: backgroundSource } },
        ],
      },
    }],
  };
  await expect(page.getByText("已保存到本地", { exact: true })).toBeVisible();
  await expect.poll(() => readSavedProject(page)).toMatchObject(expectedProject);
  await page.reload();
  await expectLoadedImage(image);
  await expectLoadedBackground(container);

  const popupPromise = page.waitForEvent("popup");
  await page.getByRole("button", { name: "预览", exact: true }).click();
  const popup = await popupPromise;
  await popup.waitForURL(/preview\.html\?token=/);
  await expectLoadedImage(popup.getByRole("img", { name: "本地上传图片" }));
  await expectLoadedBackground(
    popup.locator('[data-low-code-node-id="local-container"]').locator(":scope > div"),
  );
  await popup.close();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出 DSL" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.schema\.json$/);
  const filePath = await download.path();
  if (filePath === null) {
    throw new Error("DSL 导出文件不存在");
  }
  const exportedProject: unknown = JSON.parse(await readFile(filePath, "utf8"));
  expect(exportedProject).toMatchObject(expectedProject);
});
