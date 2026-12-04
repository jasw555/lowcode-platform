import { createProjectFromPage, type MaterialMeta } from "@low-code/core";
import { materialMetaRegistry } from "@low-code/materials";
import { describe, expect, it } from "vitest";

import { collectExportAssets } from "../export/collectExportAssets";
import { generateAppSource } from "../export/generateAppAst";
import { generateMultiPageProject } from "../export/generateProject";
import { createExportPage } from "./testPages";

function registryWithTextExport(patch: Partial<MaterialMeta["exportConfig"]>): Readonly<Record<string, MaterialMeta>> {
  const text = materialMetaRegistry.Text;
  if (text === undefined) throw new Error("缺少 Text 物料");
  return { ...materialMetaRegistry, Text: { ...text, exportConfig: { ...text.exportConfig, ...patch } } };
}

describe("源码导出输入边界", () => {
  it.each(["Button.tsx", "button.tsx"])("拒绝会覆盖其他物料源码的文件名 %s", (fileName) => {
    expect(() => collectExportAssets(createExportPage(), registryWithTextExport({ fileName }))).toThrow(/文件名.*冲突/);
  });

  it.each(["Button", "App", "ComponentProps", "JSX", "CustomEventHandler"])("拒绝导入名称 %s 与已有声明冲突", (exportName) => {
    expect(() => generateAppSource(createExportPage(), registryWithTextExport({ exportName }))).toThrow(/导出名.*冲突/);
  });

  it("生成任何文件之前拒绝重复项目路由", () => {
    const page = createExportPage();
    const project = { ...createProjectFromPage(page), pages: [{ path: "/", page }, { path: "/", page: { ...page, id: "other" } }] };
    expect(() => generateMultiPageProject(project, materialMetaRegistry)).toThrow(/重复|唯一/);
  });

  it("先校验输入再遍历组件，错误归入源码导出失败", () => {
    const page = createExportPage();
    Reflect.set(page, "components", null);
    expect(() => generateAppSource(page, materialMetaRegistry)).toThrow(/源码导出失败/);
  });
});
