import { expect, test } from "@playwright/test";
import type { ProjectSchema } from "@low-code/core";
import { openEditor } from "./workspaceHelpers";

function hotspotProject(): ProjectSchema {
  return { schemaVersion: 1, id: "hotspot-project", title: "底图热区演示", pages: [
    { path: "/", page: { schemaVersion: 1, id: "home", title: "首页", canvas: { width: 800, height: 500 }, components: [
      { id: "background", componentName: "Container", layout: { mode: "absolute", x: 20, y: 20, width: 740, height: 400 },
        props: { direction: "column", gap: 0, padding: 0, backgroundColor: "#102742", backgroundImage: "", backgroundSize: "cover", minHeight: 0, alignItems: "stretch", justifyContent: "flex-start" }, children: [] },
      { id: "hotspot", componentName: "Button", layout: { mode: "absolute", x: 180, y: 120, width: 180, height: 100, zIndex: 1 },
        props: { text: "底图热区", variant: "solid", disabled: false, size: "medium", backgroundColor: "#1677ff", textColor: "#fff" },
        events: { click: { kind: "action", action: "navigatePage", args: { pageId: "details" } } }, children: [] },
    ] } },
    { path: "/details", page: { schemaVersion: 1, id: "details", title: "详情", canvas: { width: 800, height: 500 }, components: [
      { id: "details-text", componentName: "Text", props: { text: "热区跳转成功", tag: "p", fontSize: 24, fontWeight: 400, color: "#000", textAlign: "left" }, children: [] },
    ] } },
  ] };
}

test("透明度为 0 的按钮保留选框、撤销与预览热区点击", async ({ page }) => {
  await openEditor(page);
  await page.locator('input[type="file"]').setInputFiles({ name: "hotspot.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(hotspotProject())) });
  const frame = page.frameLocator('[data-testid="preview-frame"]');
  await frame.getByRole("button", { name: "底图热区" }).click();
  const opacity = page.getByRole("spinbutton", { name: "组件不透明度", exact: true });
  await opacity.fill("0");
  await opacity.blur();
  const content = frame.locator('[data-free-canvas-node-id="hotspot"] > .free-canvas-node__content');
  await expect(content).toHaveCSS("opacity", "0");
  await expect(frame.locator('[data-free-canvas-node-id="hotspot"]')).toHaveClass(/free-canvas-node--selected/);
  await page.getByRole("button", { name: "撤销", exact: true }).click();
  await expect(content).toHaveCSS("opacity", "1");
  await page.getByRole("button", { name: "重做", exact: true }).click();
  await expect(content).toHaveCSS("opacity", "0");

  await page.reload();
  await expect(content).toHaveCSS("opacity", "0");
  const opened = page.waitForEvent("popup");
  await page.getByRole("button", { name: "预览", exact: true }).click();
  const preview = await opened;
  await expect(preview.getByRole("navigation")).toHaveCount(0);
  await expect(preview.locator('[data-low-code-node-id="hotspot"]')).toHaveCSS("opacity", "0");
  const bounds = await preview.locator('[data-low-code-node-id="hotspot"]').boundingBox();
  if (bounds === null) throw new Error("透明热区缺少边界");
  await preview.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await expect(preview).toHaveURL(/#\/details$/);
  await expect(preview.getByText("热区跳转成功", { exact: true })).toBeVisible();
  await preview.close();
});
