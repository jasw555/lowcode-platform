import { createProjectFromPage, type ProjectSchema } from "@low-code/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createProjectEditorStore } from "../hooks/useEditorStore";
import { readProjectCatalog } from "../persistence/projectCatalogRepository";
import { createNestedPage } from "./testPages";

function createProject(): ProjectSchema {
  const page = createNestedPage();
  return { ...createProjectFromPage(page), pages: [{ path: "/", page }, { path: "/about", page: { ...page, id: "about-page", title: "关于" } }] };
}

describe("多页编辑会话", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
    window.history.replaceState(null, "", "/");
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it("从深链接初始化活动页，切换后保留各页独立文档与撤销历史", () => {
    window.history.replaceState(null, "", "#/about");
    const store = createProjectEditorStore(createProject());
    expect(store.getState().pageSchema.id).toBe("about-page");
    const about = store.getState().editorSessions.get("about-page");
    const home = store.getState().editorSessions.get("page-roundtrip");
    if (about === undefined || home === undefined) throw new Error("缺少测试页面");
    about.setProps("text-1", (props) => { props.text = "关于页修改"; });
    about.selectNode("text-1");
    store.getState().activatePage("page-roundtrip");
    expect(about.getSnapshot().selectedNodeId).toBeNull();
    expect(home.getSnapshot().canUndo).toBe(false);
    store.getState().activatePage("about-page");
    expect(about.getSnapshot().canUndo).toBe(true);
    about.undo();
    expect(about.getSnapshot().nodes.get("text-1")?.props.text).toBe("嵌套标题");
  });

  it("新增页面使用独立空白画布，快照直接读取未防抖保存的所有文档", () => {
    const store = createProjectEditorStore(createProject());
    const home = store.getState().editorSessions.get("page-roundtrip");
    home?.setProps("text-1", (props) => { props.text = "刚刚修改"; });
    store.getState().addPage("帮助", "/help/start");
    expect(window.location.hash).toBe("#/help/start");
    expect(store.getState().pageSchema.components).toEqual([]);
    const snapshot = store.getState().getProjectSnapshot();
    expect(snapshot.pages).toHaveLength(3);
    expect(snapshot.pages[0]?.page.components[0]?.children[0]?.props.text).toBe("刚刚修改");
    window.dispatchEvent(new Event("pagehide"));
    expect(readProjectCatalog()[0]?.project).toEqual(snapshot);
  });

  it("拒绝重复或非法路由，失败时保留内容、历史与当前地址", () => {
    const store = createProjectEditorStore(createProject());
    const before = store.getState();
    expect(() => before.addPage("重复", "/about")).toThrow(/已被/);
    expect(() => before.addPage("非法", "/bad?query")).toThrow();
    expect(() => before.updateCurrentPage("更名", "/about")).toThrow(/已被/);
    expect(() => before.addPage(" ", "/empty")).toThrow(/名称/);
    expect(store.getState()).toBe(before);
    expect(window.location.hash).toBe("");
  });

  it("更新页面名称和路由不会重建文档或清空历史", () => {
    const store = createProjectEditorStore(createProject());
    const session = store.getState().editorSessions.get("page-roundtrip");
    session?.setProps("text-1", (props) => { props.text = "修改"; });
    store.getState().updateCurrentPage("产品介绍", "/product");
    expect(store.getState().project.pages[0]?.path).toBe("/product");
    expect(store.getState().pageSchema.title).toBe("产品介绍");
    expect(window.location.hash).toBe("#/product");
    expect(store.getState().editorSessions.get("page-roundtrip")).toBe(session);
    expect(session?.getSnapshot().canUndo).toBe(true);
  });

  it("删除当前页返回剩余页面，迟到的已删除文档同步不会恢复旧页面", () => {
    const store = createProjectEditorStore(createProject());
    const deleted = store.getState().pageSchema;
    store.getState().deleteCurrentPage();
    expect(store.getState().pageSchema.id).toBe("about-page");
    expect(window.location.hash).toBe("#/about");
    store.getState().setDerivedPage(deleted);
    expect(store.getState().project.pages).toHaveLength(1);
    expect(store.getState().editorSessions.has(deleted.id)).toBe(false);
    expect(() => store.getState().deleteCurrentPage()).toThrow(/至少/);
  });

  it("无效项目导入不会替换会话，旧单页 DSL 能完整迁移", () => {
    const store = createProjectEditorStore(createProject());
    const before = store.getState();
    expect(() => before.replaceProject({ ...createProject(), pages: [] })).toThrow();
    expect(store.getState()).toBe(before);
    store.getState().replaceProject(createNestedPage());
    expect(store.getState().project.pages).toHaveLength(1);
    expect(store.getState().sessionKey).toBe(before.sessionKey + 1);
    expect(window.location.hash).toBe("#/");
  });

  it("导入同 ID 项目后，旧会话迟到的同步不能覆盖新项目或本地草稿", () => {
    const store = createProjectEditorStore(createProject());
    const retired = store.getState().editorSessions.get("page-roundtrip");
    if (retired === undefined) throw new Error("缺少测试会话");
    retired.setProps("text-1", (props) => { props.text = "已淘汰的旧会话"; });
    store.getState().replaceProject(createProject());
    const imported = store.getState();
    store.getState().setDerivedPage(retired.getSnapshot().page);
    expect(store.getState()).toBe(imported);
    vi.runOnlyPendingTimers();
    const saved = readProjectCatalog()[0]?.project;
    expect(saved?.pages[0]?.page.components[0]?.children[0]?.props.text).toBe("嵌套标题");
  });

  it("自动保存汇总全部活动会话的最新文档，不遗漏非当前页的修改", () => {
    const store = createProjectEditorStore(createProject());
    const home = store.getState().editorSessions.get("page-roundtrip");
    const about = store.getState().editorSessions.get("about-page");
    if (home === undefined || about === undefined) throw new Error("缺少测试会话");
    about.setProps("text-1", (props) => { props.text = "非当前页的新内容"; });
    home.setProps("text-1", (props) => { props.text = "当前页的新内容"; });
    store.getState().setDerivedPage(home.getSnapshot().page);
    vi.runOnlyPendingTimers();
    const saved = readProjectCatalog()[0]?.project;
    expect(saved?.pages[1]?.page.components[0]?.children[0]?.props.text).toBe("非当前页的新内容");
  });
});
