import { createEditorStore, EDITOR_ROOT_NODE_ID } from "@low-code/editor-engine";
import { materialMetaRegistry } from "@low-code/materials";
import type { ComponentSchema, PageSchema } from "@low-code/core";
import { describe, expect, it } from "vitest";

import { createNestedPage } from "./testPages";

function stripLayout(node: ComponentSchema): ComponentSchema {
  return {
    id: node.id,
    componentName: node.componentName,
    props: node.props,
    ...(node.events === undefined ? {} : { events: node.events }),
    children: node.children.map(stripLayout),
  };
}

describe("编辑文档与 PageSchema", () => {
  it("载入并导出后保持画布、ID、布局、嵌套顺序、props 与 events", () => {
    const page = createNestedPage();
    const restored = createEditorStore(page, materialMetaRegistry).exportPage();

    expect(restored).toEqual(page);
    expect(restored.components[0]?.children.map((node) => node.id)).toEqual([
      "text-1",
      "button-1",
    ]);
  });

  it("选中状态和虚拟根节点不会进入持久化文档", () => {
    const page = createNestedPage();
    const editor = createEditorStore(page, materialMetaRegistry);
    editor.selectNode("button-1");

    const restored = editor.exportPage();
    const button = restored.components[0]?.children[1];
    expect(restored).toEqual(page);
    expect(restored.components.some((node) => node.id === EDITOR_ROOT_NODE_ID)).toBe(
      false,
    );
    expect(button?.props).not.toHaveProperty("children");
    expect(button?.props).not.toHaveProperty("__events");
    expect(button?.events?.click).toEqual({
      kind: "action",
      action: "alert",
      args: { message: "已确认" },
    });
  });

  it("为缺少 layout 的旧 DSL 生成画布内初始位置并可再次恢复", () => {
    const page = createNestedPage();
    const legacyPage: PageSchema = {
      ...page,
      components: page.components.map(stripLayout),
    };
    const restored = createEditorStore(legacyPage, materialMetaRegistry).exportPage();
    const container = restored.components[0];

    expect(container?.layout).toEqual({
      mode: "absolute",
      x: 24,
      y: 24,
      zIndex: 0,
      width: 320,
      height: 200,
    });
    expect(container?.children[0]?.layout).toMatchObject({ x: 24, y: 24 });
    expect(container?.children[1]?.layout).toMatchObject({ x: 24, y: 88 });
    expect(createEditorStore(restored, materialMetaRegistry).exportPage()).toEqual(
      restored,
    );
  });

  it("拒绝无法放入可用区域的旧 DSL 自动布局", () => {
    const page = createNestedPage();
    const button = page.components[0]?.children[1];
    if (button === undefined) {
      throw new Error("测试页面缺少 Button 节点");
    }
    const crowdedPage: PageSchema = {
      ...page,
      canvas: { width: 320, height: 320 },
      components: Array.from({ length: 9 }, (_, index) => ({
        ...stripLayout(button),
        id: `button-${index + 1}`,
      })),
    };

    expect(() => createEditorStore(crowdedPage, materialMetaRegistry)).toThrow(
      /无法容纳缺少 layout 的节点/,
    );
  });

  it("拒绝业务节点使用编辑器保留 ID ROOT", () => {
    const page = createNestedPage();
    const firstComponent = page.components[0];
    if (firstComponent === undefined) {
      throw new Error("测试页面缺少根组件");
    }
    const invalidPage = {
      ...page,
      components: [{ ...firstComponent, id: EDITOR_ROOT_NODE_ID }],
    };

    expect(() => createEditorStore(invalidPage, materialMetaRegistry)).toThrow(
      /不能使用保留值 ROOT/,
    );
  });
});
