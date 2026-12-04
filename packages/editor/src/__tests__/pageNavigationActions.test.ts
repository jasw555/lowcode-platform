import { validateProjectSchema, type ProjectSchema } from "@low-code/core";
import { materialMetaRegistry } from "@low-code/materials";
import { afterEach, describe, expect, it } from "vitest";
import { createProjectEditorStore } from "../hooks/useEditorStore";
import { generateMultiPageProject } from "../export/generateProject";
import { prepareProjectEventCode } from "../export/prepareProjectEventCode";
import { createExportPage } from "./testPages";

function projectWithNavigation(): ProjectSchema {
  const page = createExportPage();
  return { schemaVersion: 1, id: "navigation-project", title: "跳转项目", pages: [
    { path: "/", page: { ...page, components: page.components.map((node) => node.id === "button-alert" ? {
      ...node, events: { click: { kind: "sequence", actions: [
        { kind: "action", action: "navigatePage", args: { pageId: "details", replace: true } },
      ] } },
    } : node) } },
    { path: "/details", page: { ...page, id: "details", title: "详情" } },
  ] };
}

afterEach((): void => { window.history.replaceState(null, "", "/"); });

describe("跨页面动作引用与导出", (): void => {
  it("完整项目检查序列中的页面引用，缺失目标拒绝导入和导出", (): void => {
    const project = projectWithNavigation();
    const invalid = { ...project, pages: project.pages.slice(0, 1) };
    expect(() => validateProjectSchema(invalid, materialMetaRegistry)).toThrow(/button-alert.*目标页面 details/);
    expect(() => generateMultiPageProject(invalid, materialMetaRegistry)).toThrow(/目标页面/);
  });

  it("重命名路径后仍按页面 ID 导出，受其他页面引用时阻止删除", (): void => {
    const store = createProjectEditorStore(projectWithNavigation());
    store.getState().activatePage("details");
    store.getState().updateCurrentPage("详情新名称", "/renamed");
    const snapshot = store.getState().getProjectSnapshot();
    const files = generateMultiPageProject(snapshot, materialMetaRegistry).files;
    expect(files.get("src/Page1.tsx")).toContain('context.router.navigateTo("details"');
    expect(files.get("src/Page1.tsx")).toContain('path: "/renamed"');
    expect(files.get("src/Page1.tsx")).toContain("replace: true");
    expect(() => store.getState().deleteCurrentPage()).toThrow(/button-alert.*引用/);
    expect(store.getState().project.pages).toHaveLength(2);
  });

  it("预览预编译与出码使用同一函数规则，失败精确定位且不修改原文档", (): void => {
    const project = projectWithNavigation();
    const input = { ...project, pages: project.pages.map((entry) => ({ ...entry, page: {
      ...entry.page, components: entry.page.components.map((node) => node.id === "button-custom" ? {
        ...node, events: { click: { kind: "customCode" as const, source: "() => eval('1')" } },
      } : node),
    } })) };
    expect(() => prepareProjectEventCode(input)).toThrow(/button-custom.*click.*动作 1.*eval/);
    const prepared = prepareProjectEventCode(project);
    expect(prepared).not.toBe(project);
    expect(prepared.pages[0]?.page.components[2]?.events?.click).toMatchObject({ kind: "customCode", source: expect.stringContaining("=>") });
    expect(project.pages[0]?.page.components[2]?.events?.click).toMatchObject({ source: expect.stringContaining("function ()") });
  });
});
