import { expect, test, type Page } from "@playwright/test";
import type { PageSchema } from "@low-code/core";
import { openEditor } from "./workspaceHelpers";

const largeImageSource = `data:image/svg+xml;base64,${Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><!--${"x".repeat(1024 * 1024)}--><rect width="80" height="40" fill="#1677ff"/></svg>`,
).toString("base64")}`;

function mediaPage(): PageSchema {
  return {
    schemaVersion: 1, id: "preview-quota-page", title: "大图预览测试",
    canvas: { width: 900, height: 600 },
    components: [{
      id: "preview-quota-image", componentName: "Image",
      layout: { mode: "absolute", x: 40, y: 40, width: 240, height: 120 },
      props: { src: largeImageSource, alt: "大图配额回归", objectFit: "contain", borderRadius: 0 }, children: [],
    }],
  };
}

async function expectLoadedImage(page: Page): Promise<void> {
  const image = page.getByRole("img", { name: "大图配额回归", exact: true });
  await expect(image).toBeVisible();
  await expect.poll((): Promise<boolean> => image.evaluate((element): boolean =>
    element instanceof HTMLImageElement && element.complete && element.naturalWidth === 80 && element.src.length > 1_000_000,
  )).toBe(true);
}

test("localStorage 已满仍可连续预览大图，刷新和关闭编辑器后仍可读取", async ({ page }): Promise<void> => {
  await openEditor(page);
  await page.locator('header input[type="file"]').setInputFiles({
    name: "large-preview.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(mediaPage())),
  });
  const editorFrame = page.frameLocator("iframe").getByRole("img", { name: "大图配额回归" });
  await expect(editorFrame).toBeVisible();
  await expect(page.getByText("已保存到本地", { exact: true })).toBeVisible();
  await page.reload();
  await expect(editorFrame).toBeVisible();
  const catalog = await page.evaluate((): string | null => localStorage.getItem("low-code:projects:v1"));
  expect(catalog).toContain("大图预览测试");
  const quotaReached = await page.evaluate((): boolean => {
    const chunk = "x".repeat(256 * 1024);
    for (let count = 1; count <= 64; count += 1) {
      try { localStorage.setItem("preview-test:quota-filler", chunk.repeat(count)); }
      catch (error: unknown) {
        if (error instanceof DOMException && error.name === "QuotaExceededError") return true;
        throw error;
      }
    }
    return false;
  });
  expect(quotaReached).toBe(true);
  const previews: Page[] = [];
  for (let index = 0; index < 3; index += 1) {
    const opened = page.waitForEvent("popup");
    await page.getByRole("button", { name: "预览", exact: true }).click();
    const popup = await opened;
    await expectLoadedImage(popup);
    expect(await popup.evaluate((): boolean => window.opener === null)).toBe(true);
    previews.push(popup);
  }
  expect(new Set(previews.map((popup: Page): string => popup.url())).size).toBe(3);
  expect(await page.evaluate((): string[] => Object.keys(localStorage).filter((key: string): boolean => key.startsWith("low-code:preview:v1:")))).toEqual([]);
  expect(await page.evaluate((): string | null => localStorage.getItem("low-code:projects:v1"))).toBe(catalog);
  await page.close();
  for (const popup of previews) {
    await popup.reload();
    await expectLoadedImage(popup);
    await popup.close();
  }
});

test("升级前的 localStorage 预览链接仍可正常打开", async ({ page }): Promise<void> => {
  await openEditor(page);
  const token = await page.evaluate((raw: string): string => {
    const snapshot: unknown = JSON.parse(raw);
    const id = crypto.randomUUID();
    localStorage.setItem(`low-code:preview:v1:${id}`, JSON.stringify({ createdAt: Date.now(), page: snapshot }));
    return id;
  }, JSON.stringify(mediaPage()));
  await page.goto(`/preview.html?token=${token}#/`);
  await expectLoadedImage(page);
});
