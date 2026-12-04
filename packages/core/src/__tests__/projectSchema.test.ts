import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import {
  createProjectFromPage,
  getProjectRoutePath,
  validateProjectPath,
  validateProjectSchema,
  type MaterialValidationRegistry,
  type PageSchema,
  type ProjectSchema,
} from "../index";

const registry = {
  Text: { propsSchema: z.strictObject({ text: z.string() }) },
} satisfies MaterialValidationRegistry;

function createPage(id: string): PageSchema {
  return {
    schemaVersion: 1,
    id,
    title: id,
    canvas: { width: 1024, height: 768 },
    components: [{
      id: "text-1",
      componentName: "Text",
      props: { text: id },
      children: [],
    }],
  };
}

function createProject(): ProjectSchema {
  return {
    schemaVersion: 1,
    id: "project-1",
    title: "多页面项目",
    pages: [
      { path: "/", page: createPage("home") },
      { path: "/about", page: createPage("about") },
    ],
  };
}

describe("项目 DSL", () => {
  it("在递归解析前拒绝循环组件，并报告原始项目路径", (): void => {
    const project = createProject();
    const component = project.pages[0]?.page.components[0];
    if (component === undefined) throw new Error("测试项目缺少组件");
    component.children.push(component);

    expect((): void => { validateProjectSchema(project, registry); }).toThrow(
      /\$\.pages\[0\]\.page\.components\[0\]\.children\[0\].*循环引用/,
    );
  });

  it("拒绝项目访问器且不会执行 getter", (): void => {
    const project = createProject();
    const getter = vi.fn((): string => "不应读取");
    Object.defineProperty(project, "title", { enumerable: true, get: getter });

    expect((): void => { validateProjectSchema(project, registry); }).toThrow(/\$\.title.*访问器/);
    expect(getter).not.toHaveBeenCalled();
  });

  it("不会在结构解析时静默丢弃页面的 Symbol 与不可枚举属性", (): void => {
    for (const key of [Symbol("附加数据"), "hiddenData"]) {
      const project = createProject();
      const page = project.pages[0]?.page;
      if (page === undefined) throw new Error("测试项目缺少首页");
      Object.defineProperty(page, key, { value: "额外值", enumerable: false });
      expect((): void => { validateProjectSchema(project, registry); }).toThrow(/Symbol|不可枚举/);
    }
  });

  it("将原有单页转为首页，保留页面内容", () => {
    const page = createPage("home");
    const project = createProjectFromPage(page);
    expect(project).toEqual({
      schemaVersion: 1,
      id: "project-home",
      title: "home",
      pages: [{ path: "/", page }],
    });
    expect(project.pages[0]?.page).toBe(page);
  });

  it("校验多页并允许不同页面包含相同组件 ID", () => {
    const project = createProject();
    expect(validateProjectSchema(project, registry)).toEqual(project);
  });

  it("允许首页使用自定义路径，并补全旧页面画布", () => {
    const project = createProject();
    const page = createPage("home");
    const legacyPage = {
      schemaVersion: page.schemaVersion,
      id: page.id,
      title: page.title,
      components: page.components,
    };
    const validated = validateProjectSchema({
      ...project,
      pages: [{ path: "/home", page: legacyPage }],
    }, registry);
    expect(validated.pages[0]?.page.canvas).toEqual({ width: 1024, height: 768 });
  });

  it.each([
    ["没有页面", { ...createProject(), pages: [] }, "至少需要一个页面"],
    ["重复页面 ID", {
      ...createProject(),
      pages: [
        { path: "/", page: createPage("home") },
        { path: "/other", page: createPage("home") },
      ],
    }, "页面 ID 重复"],
    ["重复路由", {
      ...createProject(),
      pages: [
        { path: "/", page: createPage("home") },
        { path: "/", page: createPage("other") },
      ],
    }, "页面路由重复"],
    ["不受支持的版本", { ...createProject(), schemaVersion: 2 }, "项目 DSL 无效"],
    ["未知项目字段", { ...createProject(), extra: true }, "项目 DSL 无效"],
    ["单页不能直接当成项目", createPage("home"), "项目 DSL 无效"],
  ])("拒绝%s", (_label, project, message) => {
    expect(() => validateProjectSchema(project, registry)).toThrow(message);
  });

  it("校验每个页面的物料属性，并标识错误页面", () => {
    const project = createProject();
    const page = createPage("about");
    expect(() => validateProjectSchema({
      ...project,
      pages: [
        ...project.pages.slice(0, 1),
        { path: "/about", page: {
          ...page,
          components: [{
            id: "text-1",
            componentName: "Text",
            props: { text: 42 },
            children: [],
          }],
        } },
      ],
    }, registry)).toThrow("第 2 个页面（/about）");
  });

  it("不允许事件跨页面引用目标组件", () => {
    const page = createPage("home");
    expect(() => validateProjectSchema({
      ...createProject(),
      pages: [{ path: "/", page: {
        ...page,
        components: [{
          id: "text-1",
          componentName: "Text",
          props: { text: "首页" },
          events: { click: {
            kind: "action",
            action: "setComponentProps",
            args: { targetId: "other-page-node", props: { text: "修改后" } },
          } },
          children: [],
        }],
      } }],
    }, registry)).toThrow("不存在");
  });
});

describe("静态路由路径", () => {
  it.each(["/", "/home", "/About_Us-2", "/docs/start"])("接受 %s", (path) => {
    expect(validateProjectPath(path)).toBe(path);
  });

  it.each([
    "", "home", "//", "/home/", "/home//about", "/中文", "/a b",
    "/a?x=1", "/a#part", "/:id", "/a.b", "/%61", "/a\\b", " /a", "/a\n",
  ])("拒绝 %j", (path) => {
    expect(() => validateProjectPath(path)).toThrow("页面路由");
  });
});

describe("Hash 路由解析", () => {
  it.each(["", "#"])("空 Hash %j 返回首个路由", (hash) => {
    const project = {
      ...createProject(),
      pages: [{ path: "/welcome", page: createPage("home") }],
    };
    expect(getProjectRoutePath(hash, project)).toBe("/welcome");
  });

  it.each([
    ["#/about", "/about"],
    ["#/missing", "/missing"],
    ["#/%61bout", "/%61bout"],
    ["#/about/", "/about/"],
    ["#/about?x=1", "/about?x=1"],
    ["#/about#part", "/about#part"],
    ["/about", "/about"],
  ])("保持路径精确匹配 %s", (hash, path) => {
    expect(getProjectRoutePath(hash, createProject())).toBe(path);
  });
});
