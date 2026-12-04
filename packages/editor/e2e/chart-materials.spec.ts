import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { openEditor } from "./workspaceHelpers";

async function dragMaterial(page: Page, name: string, target: Locator, x: number, y: number): Promise<void> {
  await page.getByRole("textbox", { name: "搜索物料" }).fill(name);
  const source = await page.getByTestId(`material-${name}`).boundingBox();
  const destination = await target.boundingBox();
  if (source === null || destination === null) throw new Error("拖放目标不可见");
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
  await page.mouse.down();
  await page.mouse.move(destination.x + x, destination.y + y, { steps: 24 });
  await page.mouse.move(destination.x + x + 1, destination.y + y, { steps: 2 });
  await page.mouse.up();
}

async function zoomOut(page: Page): Promise<void> {
  const zoom = page.getByRole("combobox", { name: "画布缩放", exact: true });
  await zoom.fill("50");
  await zoom.press("Enter");
  await zoom.press("Tab");
}

test("图表可直接编辑 option，多系列与 dataset 在预览和导出中保留", async ({ page }): Promise<void> => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await openEditor(page);
  await page.getByText("全部物料（21）", { exact: true }).click();
  await page.locator(".ant-select-item-option-content").filter({ hasText: /^图表$/ }).click();
  await expect(page.locator("[data-material]")).toHaveCount(3);
  await zoomOut(page);
  const frame = page.frameLocator('[data-testid="preview-frame"]');
  const canvas = frame.getByTestId("canvas-root");
  await dragMaterial(page, "BarChart", canvas, 20, 20);
  const bar = frame.getByRole("img", { name: "月度销量", exact: true });
  await expect(bar.locator("svg")).toBeVisible();
  await dragMaterial(page, "LineChart", canvas, 270, 20);
  await expect(frame.getByRole("img", { name: "销量趋势", exact: true }).locator("svg")).toBeVisible();
  await dragMaterial(page, "PieChart", canvas, 20, 190);
  await expect(frame.getByRole("img", { name: "访问来源", exact: true }).locator("svg")).toBeVisible();
  const optionEditor = page.getByRole("textbox", { name: "ECharts option JSON" });
  await optionEditor.fill(JSON.stringify({
    animation: false, title: { text: "访问来源", left: 16, top: 12 },
    legend: { bottom: 6 }, color: ["#1677ff", "#52c41a"],
    series: [{ type: "pie", top: 44, bottom: 40, radius: ["45%", "76%"],
      data: [{ name: "搜索", value: 70 }, { name: "直接访问", value: 30 }],
      label: { formatter: "{b}: {d}%" } }],
  }, null, 2));
  await optionEditor.press("Tab");
  await bar.click({ position: { x: 10, y: 10 } });
  await expect(page.getByText("图表颜色", { exact: true })).toHaveCount(0);
  await expect(page.getByText("显示图例", { exact: true })).toHaveCount(0);
  const option = {
    animation: false, title: { text: "月度销量", left: 16, top: 12 },
    color: ["#8b5cf6", "#f97316"], legend: { top: 42 },
    grid: { top: 82, bottom: 64, left: 48, right: 24 },
    tooltip: { trigger: "axis", formatter: "{b}: {c}" },
    dataset: { source: [["地区", "收入", "支出"], ["北区", 40, 15], ["南区", 22, 12]] },
    xAxis: { type: "category" }, yAxis: { type: "value" },
    dataZoom: [{ type: "slider", bottom: 4, height: 16 }],
    series: [{ type: "bar", name: "收入" }, { type: "line", name: "支出", smooth: true }],
  };
  await optionEditor.fill(JSON.stringify(option, null, 2));
  await optionEditor.press("Tab");
  await expect(bar.locator("svg")).toContainText("北区");
  await expect(bar.locator("svg")).toContainText("收入");
  await expect(bar.locator("svg")).toContainText("支出");
  await expect(bar.locator("svg")).not.toContainText("一月");
  await expect(bar.locator('[fill="#8b5cf6"]').first()).toBeVisible();
  await optionEditor.fill("[]");
  await optionEditor.press("Tab");
  await expect(page.getByRole("alert")).toContainText("当前输入尚未保存");
  await expect(bar.locator("svg")).toContainText("北区");
  await optionEditor.press("Escape");
  await optionEditor.fill('{"series":[{"type":"bar","data":[1]}]}');
  await optionEditor.press("Tab");
  await expect(frame.getByRole("alert")).toContainText("图表配置有误");
  await optionEditor.fill(JSON.stringify(option, null, 2));
  await optionEditor.press("Tab");
  await expect(frame.getByRole("alert")).toHaveCount(0);
  await expect(bar.locator("svg")).toContainText("北区");
  const width = page.getByRole("spinbutton", { name: "组件宽度", exact: true });
  await width.fill("400");
  await width.press("Tab");
  await expect.poll((): Promise<string | null> => bar.locator("svg").getAttribute("width")).toBe("400");
  await page.getByRole("textbox", { name: "搜索物料" }).fill("");
  await page.getByRole("button", { name: "适应窗口", exact: true }).click();

  const opened = page.waitForEvent("popup");
  await page.getByRole("button", { name: "预览", exact: true }).click();
  const preview = await opened;
  await expect(preview.getByRole("img", { name: "月度销量", exact: true }).locator("svg")).toContainText("北区");
  await expect(preview.getByRole("img", { name: "销量趋势", exact: true }).locator("svg")).toBeVisible();
  await expect(preview.getByRole("img", { name: "访问来源", exact: true }).locator("svg")).toBeVisible();
  await preview.close();
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: /导出源码/ }).click();
  const download = await downloaded;
  const path = await download.path();
  if (path === null) throw new Error("源码下载失败");
  const archive = await JSZip.loadAsync(await readFile(path));
  const packageFile = Object.values(archive.files).find((file): boolean => file.name.endsWith("/package.json"));
  if (packageFile === undefined) throw new Error("导出缺少依赖声明");
  expect(JSON.parse(await packageFile.async("string"))).toMatchObject({ dependencies: { echarts: "6.1.0" } });
  const pageFile = Object.values(archive.files).find((file): boolean => file.name.endsWith("/src/Page1.tsx"));
  if (pageFile === undefined) throw new Error("导出缺少页面源码");
  const pageSource = await pageFile.async("string");
  expect(pageSource).toContain("dataset");
  expect(pageSource).toContain("北区");
  for (const name of ["BarChart", "LineChart", "PieChart"]) {
    expect(Object.keys(archive.files).some((file: string): boolean => file.endsWith(`/components/${name}.tsx`))).toBe(true);
  }
});

test("图表可嵌套到卡片，空 option 清除旧图形且不强加空态", async ({ page }): Promise<void> => {
  await openEditor(page);
  await zoomOut(page);
  const frame = page.frameLocator('[data-testid="preview-frame"]');
  await dragMaterial(page, "Card", frame.getByTestId("canvas-root"), 20, 20);
  const width = page.getByRole("spinbutton", { name: "组件宽度", exact: true });
  await width.fill("700");
  await width.press("Tab");
  const height = page.getByRole("spinbutton", { name: "组件高度", exact: true });
  await height.fill("430");
  await height.press("Tab");
  const card = frame.getByRole("heading", { name: "卡片标题", exact: true }).locator("..");
  await dragMaterial(page, "BarChart", card, 20, 70);
  await expect(card.getByRole("img", { name: "月度销量", exact: true }).locator("svg")).toBeVisible();
  const data = page.getByRole("textbox", { name: "ECharts option JSON" });
  await data.fill("{}");
  await data.press("Tab");
  await expect(card.getByRole("img", { name: "柱状图", exact: true }).locator("svg")).not.toContainText("月度销量");
  await expect(card.getByRole("status")).toHaveCount(0);
});
