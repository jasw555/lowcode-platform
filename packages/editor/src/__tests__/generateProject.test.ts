import { execFile } from "node:child_process";
import { access, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";

import { materialMetaRegistry } from "@low-code/materials";
import type { PageSchema, ProjectSchema } from "@low-code/core";
import { describe, expect, it } from "vitest";

import { generateAppSource } from "../export/generateAppAst";
import { buildExportIntermediateRepresentation } from "../export/buildExportIntermediateRepresentation";
import { generateMultiPageProject, generateProject } from "../export/generateProject";
import { createExportPage, createNestedPage } from "./testPages";

const execFileAsync = promisify(execFile);
it("旧图表导出时将原数据与配色转换成完整 option", (): void => {
  const page: PageSchema = {
    schemaVersion: 1, id: "legacy-chart-export", title: "旧图表",
    canvas: { width: 1024, height: 768 },
    components: [{
      id: "chart-1", componentName: "BarChart", children: [],
      props: { title: "原有图表", data: [{ name: "历史数据", value: 42 }], seriesName: "销量",
        color: "#123456", textColor: "#475569", backgroundColor: "#ffffff", showLegend: true, showLabel: false },
      layout: { mode: "absolute", x: 20, y: 20, width: 480, height: 300 },
    }],
  };
  const ir = buildExportIntermediateRepresentation(page, materialMetaRegistry);
  expect(ir.nodes[0]?.props).toMatchObject({ option: {
    title: { text: "原有图表" }, color: ["#123456"], xAxis: { data: ["历史数据"] },
    series: [{ type: "bar", data: [42] }],
  } });
  expect(Object.keys(ir.nodes[0]?.props ?? {})).toEqual(["option"]);
  expect(generateProject(page, materialMetaRegistry).files.get("src/App.tsx")).toContain("历史数据");
});

const forbiddenExportPatterns = [
  /JSON\.parse/,
  /@craftjs/,
  /zustand/i,
  /\bRenderer\b/,
  /\bEditor\b/,
  /\bSetter\b/,
] as const;

function createLinkageExportPage(targetId = "text-special"): PageSchema {
  const page = createExportPage();
  return {
    ...page,
    components: page.components.map((component) =>
      component.id === "button-alert"
        ? {
            ...component,
            events: {
              click: {
                kind: "action",
                action: "setComponentProps",
                args: {
                  targetId,
                  props: { text: "联动成功", color: "#654321" },
                },
              },
            },
          }
        : component,
    ),
  };
}

function createToggleExportPage(source: "props" | "layout", layoutValue: number = 10): PageSchema {
  const page = createExportPage();
  return {
    ...page,
    components: page.components.map((component) =>
      component.id === "button-alert"
        ? {
            ...component,
            events: {
              click:
                source === "props"
                  ? {
                      kind: "action",
                      action: "toggleComponentState",
                      args: {
                        targetId: "text-special",
                        source: "props",
                        property: "color",
                        value: "#FF0000",
                      },
                    }
                  : {
                      kind: "action",
                      action: "toggleComponentState",
                      args: {
                        targetId: "text-special",
                        source: "layout",
                        property: "zIndex",
                        value: layoutValue,
                      },
                    },
            },
          }
        : component,
    ),
  };
}

function createMultiPageExportProject(): ProjectSchema {
  const home = createLinkageExportPage();
  return {
    schemaVersion: 1,
    id: "project-export-12345678",
    title: '多页面项目 "示例"',
    pages: [
      { path: "/", page: { ...home, title: "首页", components: home.components.map((node) => node.id === "button-custom" ? {
        ...node, events: { click: { kind: "sequence", actions: [
          { kind: "customCode", source: 'async (event, ctx) => { await Promise.resolve(); ctx.components.setLayout("text-special", { zIndex: -1 }); }' },
          { kind: "action", action: "navigatePage", args: { pageId: "page-roundtrip", replace: true } },
        ] } },
      } : node) } },
      { path: "/details", page: { ...createNestedPage(), title: "详情" } },
    ],
  };
}

function createMaterialCatalogProject(): ProjectSchema {
  return {
    schemaVersion: 1,
    id: "all-materials-project",
    title: "完整物料库",
    pages: Object.values(materialMetaRegistry).map((meta) => ({
      path: `/${meta.componentName.toLowerCase()}`,
      page: {
        schemaVersion: 1,
        id: `page-${meta.componentName}`,
        title: meta.title,
        canvas: { width: 1024, height: 768 },
        components: [{
          id: `node-${meta.componentName}`,
          componentName: meta.componentName,
          props: meta.defaultProps,
          layout: { mode: "absolute", x: 24, y: 24, ...meta.defaultLayout },
          children: [],
        }],
      },
    })),
  };
}

async function runPnpm(
  args: readonly string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  if (process.platform === "win32") {
    const commandProcessor = process.env.ComSpec ?? "C:\\Windows\\System32\\cmd.exe";
    await execFileAsync(commandProcessor, ["/d", "/s", "/c", "pnpm", ...args], {
      cwd,
      env,
      timeout: 300_000,
    });
    return;
  }

  await execFileAsync("pnpm", [...args], {
    cwd,
    env,
    timeout: 300_000,
  });
}

describe("源码工程生成", () => {
  it.each([-9_999, -1, -0, 0, 9_999])("保留初始布局层级 %s 的数值", (zIndex: number): void => {
    const page = createExportPage();
    const source = generateAppSource({
      ...page,
      components: page.components.map((component) => ({
        ...component,
        layout: { mode: "absolute", x: 0, y: 0, zIndex },
      })),
    }, materialMetaRegistry);

    expect(source).toContain(`zIndex: ${Object.is(zIndex, -0) ? "-0" : zIndex}`);
  });

  it.each([-1, -1.5, -0, 0, 1.5])("保留组件属性数值 %s", (value: number): void => {
    const statistic = materialMetaRegistry.Statistic;
    if (statistic === undefined) throw new Error("缺少 Statistic 物料");
    const source = generateAppSource({
      ...createExportPage(),
      components: [{
        id: "statistic-numeric",
        componentName: "Statistic",
        props: { ...statistic.defaultProps, value },
        children: [],
      }],
    }, materialMetaRegistry);

    expect(source).toContain(`value: ${Object.is(value, -0) ? "-0" : value}`);
  });

  it.each([NaN, Infinity, -Infinity])("拒绝非有限数值 %s", (value: number): void => {
    const page = createExportPage();
    const input: PageSchema = {
      ...page,
      components: page.components.map((component) => ({
        ...component,
        props: { ...component.props, value },
      })),
    };

    expect(() => generateAppSource(input, materialMetaRegistry)).toThrow(
      "源码导出失败：JSON 数字必须是有限值",
    );
  });

  it("所有已注册物料均能生成可独立携带的组件源码", () => {
    const project = generateMultiPageProject(createMaterialCatalogProject(), materialMetaRegistry);
    for (const meta of Object.values(materialMetaRegistry)) {
      expect(project.files.has(`src/components/${meta.exportConfig.fileName}`)).toBe(true);
    }
    const source = [...project.files.values()].join("\n");
    expect(source).not.toContain("@low-code/");
    expect(source).not.toContain('from "antd"');
  });
  it("生成真实 JSX、稳定 imports、特殊字符与事件箭头函数", () => {
    const source = generateAppSource(createExportPage(), materialMetaRegistry);

    expect(source).toContain(
      'import { useLowCodeRuntime } from "./lowCodeRuntime";',
    );
    expect(source).toContain("<Text");
    expect(source).toContain("<Button");
    expect(source).toContain("width: 1280");
    expect(source).toContain("height: 720");
    expect(source).toContain('runtime.getStyle("text-special")');
    expect(source).toContain('window.alert("你好，\\"Codex\\" <&>")');
    expect(source).toContain("() => customEvent1(event, context)");
    for (const pattern of forbiddenExportPatterns) {
      expect(source).not.toMatch(pattern);
    }
  });

  it("只复制页面实际使用的物料，并生成纯净 Vite 工程", () => {
    const project = generateProject(createExportPage(), materialMetaRegistry);
    const allSource = [...project.files.values()].join("\n");
    const packageJsonSource = project.files.get("package.json");
    const packageJson: unknown =
      packageJsonSource === undefined ? undefined : JSON.parse(packageJsonSource);

    expect(project.directoryName).toBe("golden-导出-页面");
    expect(project.zipFileName).toBe("golden-导出-页面-page-exp.zip");
    expect(project.files.has("src/components/Button.tsx")).toBe(true);
    expect(project.files.has("src/components/Text.tsx")).toBe(true);
    expect(project.files.has("src/components/Container.tsx")).toBe(false);
    expect(project.files.get("src/lowCodeRuntime.ts")).toContain(
      'position: "absolute"',
    );
    expect(project.files.get("vite.config.ts")).toContain("plugins: [react()]");
    expect(packageJson).toMatchObject({
      dependencies: {
        react: "19.2.8",
        "react-dom": "19.2.8",
        "@emotion/react": "11.14.0",
        "@emotion/styled": "11.14.1",
      },
    });
    for (const pattern of forbiddenExportPatterns) {
      expect(allSource).not.toMatch(pattern);
    }
  });

  it("导出全部页面真实 JSX、导航和跨页面物料并保持单页独立状态", () => {
    const project = generateMultiPageProject(
      createMultiPageExportProject(),
      materialMetaRegistry,
    );
    const appSource = project.files.get("src/App.tsx");
    const allSource = [...project.files.values()].join("\n");

    expect(project.directoryName).toBe("多页面项目-示例");
    expect(project.zipFileName).toBe("多页面项目-示例-project-.zip");
    expect(project.files.get("src/Page1.tsx")).toContain("<Text");
    expect(project.files.get("src/Page1.tsx")).toContain("联动成功");
    expect(project.files.get("src/Page2.tsx")).toContain("<Container");
    expect(project.files.get("src/Page2.tsx")).toContain("嵌套标题");
    expect(project.files.has("src/components/Container.tsx")).toBe(true);
    expect(project.files.has("src/components/Image.tsx")).toBe(false);
    expect(appSource).toContain('import { App as Page1 } from "./Page1";');
    expect(appSource).toContain('import { App as Page2 } from "./Page2";');
    expect(appSource).toContain('{ path: "/", title: "首页", Page: Page1 }');
    expect(appSource).toContain('{ path: "/details", title: "详情", Page: Page2 }');
    expect(appSource).toContain(JSON.stringify('多页面项目 "示例"'));
    expect(appSource).not.toContain("<nav");
    expect(appSource).not.toContain("project-header");
    expect(appSource).toContain('window.addEventListener("hashchange", onChange)');
    expect(appSource).toContain('window.removeEventListener("hashchange", onChange)');
    expect(appSource).toContain('window.location.hash.slice(1)');
    expect(appSource).toContain("hash.length === 0 ? defaultPath : hash");
    expect(appSource).toContain('const defaultPath = "/";');
    expect(appSource).toContain("404 · 页面不存在");
    expect(appSource).toContain("<CurrentPage key={path} />");
    expect(project.files.get("package.json")).not.toContain("router");
    expect(project.files.get("README.md")).toContain("Hash 路由");
    for (const pattern of forbiddenExportPatterns) {
      expect(allSource).not.toMatch(pattern);
    }
  });

  it("从后续页面收集物料依赖，并检查不同页面之间的依赖冲突", () => {
    const project = createMultiPageExportProject();
    const registry = {
      ...materialMetaRegistry,
      Container: {
        ...materialMetaRegistry.Container,
        exportConfig: {
          ...materialMetaRegistry.Container.exportConfig,
          dependencies: { "later-page-dependency": "1.0.0" },
        },
      },
    };
    const exported = generateMultiPageProject(project, registry);
    expect(exported.files.get("package.json")).toContain('"later-page-dependency": "1.0.0"');

    const conflictRegistry = {
      ...registry,
      Text: {
        ...materialMetaRegistry.Text,
        exportConfig: {
          ...materialMetaRegistry.Text.exportConfig,
          dependencies: { "later-page-dependency": "2.0.0" },
        },
      },
    };
    const isolatedPages: ProjectSchema = {
      ...project,
      pages: project.pages.map((entry, index) => ({
        ...entry,
        page: {
          ...entry.page,
          components: entry.page.components
            .filter((component) => component.componentName === (index === 0 ? "Text" : "Container"))
            .map((component) => ({ ...component, children: [] })),
        },
      })),
    };
    expect(() => generateMultiPageProject(isolatedPages, conflictRegistry)).toThrow(
      /依赖 later-page-dependency 存在版本冲突/,
    );
  });

  it("空项目导出给出明确错误", () => {
    expect(() => generateMultiPageProject(
      { ...createMultiPageExportProject(), pages: [] },
      materialMetaRegistry,
    )).toThrow("项目至少需要一个页面");
  });

  it("为联动目标导出完整 props 状态与合并更新处理器", () => {
    const source = generateAppSource(
      createLinkageExportPage(),
      materialMetaRegistry,
    );

    expect(source).toContain(
      'import { useLowCodeRuntime } from "./lowCodeRuntime";',
    );
    expect(source).toContain(
      'import type { ComponentProps, JSX } from "react";',
    );
    expect(source).toContain(
      'runtime.getProps<ComponentProps<typeof Text>>("text-special")',
    );
    expect(source).toContain('tag: "p"');
    expect(source).toContain("<Text {...runtime.getProps");
    expect(source).toContain(
      'context.components.setProps("text-special", {',
    );
    expect(source).toContain('text: "联动成功"');
    expect(source).toContain('color: "#654321"');
    for (const pattern of forbiddenExportPatterns) {
      expect(source).not.toMatch(pattern);
    }
  });

  it("为属性切换导出可恢复设计值的状态处理器", () => {
    const source = generateAppSource(
      createToggleExportPage("props"),
      materialMetaRegistry,
    );

    expect(source).toContain(
      'runtime.getProps<ComponentProps<typeof Text>>("text-special")',
    );
    expect(source).toContain(
      'context.components.toggleProp("text-special", "color", "#FF0000")',
    );
  });

  it.each([-9_999, -1, -0, 0, 10])("为图层切换导出层级 %s 的独立布局状态处理器", (value: number): void => {
    const source = generateAppSource(
      createToggleExportPage("layout", value),
      materialMetaRegistry,
    );

    expect(source).toContain(
      '<div style={runtime.getStyle("text-special")}>',
    );
    expect(source).toContain(
      `context.components.toggleLayout("text-special", "zIndex", ${Object.is(value, -0) ? "-0" : value})`,
    );
  });

  it("通过中间模型稳定解析动作序列、方法和物料依赖", () => {
    const page = createExportPage();
    const sequencePage: PageSchema = {
      ...page,
      components: page.components.map((component) =>
        component.id === "button-alert"
          ? {
              ...component,
              events: {
                click: {
                  kind: "sequence",
                  actions: [
                    {
                      kind: "action",
                      action: "setComponentLayout",
                      args: {
                        targetId: "text-special",
                        layout: { width: 360, zIndex: -1 },
                      },
                    },
                    {
                      kind: "action",
                      action: "invokeComponentMethod",
                      args: {
                        targetId: "button-custom",
                        method: "focus",
                        arguments: [],
                      },
                    },
                  ],
                },
              },
            }
          : component,
      ),
    };

    const ir = buildExportIntermediateRepresentation(
      sequencePage,
      materialMetaRegistry,
    );
    const source = generateAppSource(sequencePage, materialMetaRegistry);

    expect(ir.materials.map((material) => material.componentName)).toEqual([
      "Button",
      "Text",
    ]);
    expect(ir.nodes[1]?.events[0]?.binding.kind).toBe("sequence");
    expect(source.indexOf("setLayout")).toBeLessThan(
      source.indexOf("invoke"),
    );
    expect(source).toContain(
      'context.components.setLayout("text-special", {',
    );
    expect(source).toContain("zIndex: -1");
    expect(source).toContain(
      'context.components.invoke("button-custom", "focus", [])',
    );
  });

  it("向导出的自定义函数注入受控组件上下文", () => {
    const page = createExportPage();
    const customContextPage: PageSchema = {
      ...page,
      components: page.components.map((component) =>
        component.id === "button-custom"
          ? {
              ...component,
              events: {
                click: {
                  kind: "customCode",
                  source:
                    "(_event, ctx) => ctx.components.setProps('text-special', { text: '上下文已生效' })",
                },
              },
            }
          : component,
      ),
    };

    const source = generateAppSource(customContextPage, materialMetaRegistry);

    expect(source).toContain("const customEvent1: CustomEventHandler");
    expect(source).toContain("ctx.components.setProps('text-special'");
    expect(source).toContain("() => customEvent1(event, context)");
  });

  it("联动事件目标不存在时报告源节点、事件名与目标 ID", () => {
    expect(() =>
      generateAppSource(
        createLinkageExportPage("missing-target"),
        materialMetaRegistry,
      ),
    ).toThrow(
      /节点 button-alert 的事件 click 引用了不存在的目标组件 missing-target/,
    );
  });

  it("自定义事件无效时报告节点 ID 与事件名", () => {
    const page = createExportPage();
    const invalidPage: PageSchema = {
      ...page,
      components: page.components.map((component) =>
        component.id === "button-custom"
          ? {
              ...component,
              events: {
                click: {
                  kind: "customCode",
                  source: "() => window.eval('unsafe')",
                },
              },
            }
          : component,
      ),
    };

    expect(() =>
      generateAppSource(invalidPage, materialMetaRegistry),
    ).toThrow(/节点 button-custom 的事件 click 无效.*eval/);
  });

  const exportBuildTest =
    process.env.npm_lifecycle_event === "test:export-build" ? it : it.skip;

  exportBuildTest.each(["单页面", "多页面", "全部物料"] as const)(
    "%s导出工程可独立安装并完成严格 TypeScript 与 Vite 构建",
    async (mode) => {
      const temporaryRoot = await mkdtemp(join(tmpdir(), "low-code-export-test-"));

      try {
        const project = mode === "全部物料"
          ? generateMultiPageProject(createMaterialCatalogProject(), materialMetaRegistry)
          : mode === "多页面"
            ? generateMultiPageProject(createMultiPageExportProject(), materialMetaRegistry)
            : generateProject(createLinkageExportPage(), materialMetaRegistry);
        const projectDirectory = join(temporaryRoot, project.directoryName);

        for (const [relativePath, source] of project.files) {
          const outputPath = join(projectDirectory, relativePath);
          await mkdir(dirname(outputPath), { recursive: true });
          await writeFile(outputPath, source, { encoding: "utf8" });
        }

        const commandEnvironment: NodeJS.ProcessEnv = {
          ...process.env,
          CI: "true",
        };
        await runPnpm(
          ["install", "--no-frozen-lockfile"],
          projectDirectory,
          commandEnvironment,
        );
        await runPnpm(["build"], projectDirectory, commandEnvironment);

        await expect(access(join(projectDirectory, "dist", "index.html"))).resolves.toBe(
          undefined,
        );
      } finally {
        await rm(temporaryRoot, { recursive: true, force: true });
      }
    },
    600_000,
  );
});
