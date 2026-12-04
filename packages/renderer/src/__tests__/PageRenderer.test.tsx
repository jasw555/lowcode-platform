// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { materialMetaRegistry } from "@low-code/materials";
import type {
  ComponentSchema,
  LowCodeEventContext,
  PageSchema,
} from "@low-code/core";
import { describe, expect, it, vi } from "vitest";
import { PageRenderer } from "../PageRenderer";
import { RendererError } from "../eventRuntime";

function createPage(components: ComponentSchema[]): PageSchema {
  return {
    schemaVersion: 1,
    id: "page-test",
    title: "Renderer 测试",
    canvas: { width: 1024, height: 768 },
    components,
  };
}

function expectRendererError(
  operation: () => void,
  code: RendererError["code"],
): RendererError {
  try {
    operation();
  } catch (error: unknown) {
    if (!(error instanceof RendererError)) {
      throw error;
    }

    expect(error).toMatchObject({ code });
    return error;
  }

  throw new Error(`预期抛出 RendererError(${code})，但操作成功。`);
}

describe("PageRenderer", () => {
  it("无效组件数组在建立运行态索引前转为标准 DSL 错误", () => {
    const page = createPage([]);
    Reflect.set(page, "components", null);
    expectRendererError(() => render(<PageRenderer page={page} />), "INVALID_PAGE_SCHEMA");
  });

  it("按 DSL 递归渲染真实物料组件", () => {
    const page = createPage([
      {
        id: "container-1",
        componentName: "Container",
        props: { ...materialMetaRegistry.Container.defaultProps },
        children: [
          {
            id: "text-1",
            componentName: "Text",
            props: {
              ...materialMetaRegistry.Text.defaultProps,
              text: "嵌套文本",
            },
            children: [],
          },
        ],
      },
    ]);

    render(<PageRenderer page={page} />);

    expect(screen.getByText("嵌套文本")).toBeInTheDocument();
  });

  it("按画布尺寸和节点 layout 渲染绝对定位层", () => {
    const page = createPage([
      {
        id: "positioned-text",
        componentName: "Text",
        layout: {
          mode: "absolute",
          x: 40,
          y: 56,
          zIndex: 7,
          width: 240,
          height: 48,
        },
        props: {
          ...materialMetaRegistry.Text.defaultProps,
          text: "定位文本",
        },
        children: [],
      },
    ]);

    const { container } = render(<PageRenderer page={page} />);
    const pageRoot = container.querySelector("main");
    const nodeRoot = container.querySelector(
      '[data-low-code-node-id="positioned-text"]',
    );

    expect(pageRoot).toHaveStyle({
      width: "1024px",
      height: "768px",
      overflow: "hidden",
      position: "relative",
    });
    expect(nodeRoot).toHaveStyle({
      left: "40px",
      top: "56px",
      width: "240px",
      height: "48px",
      position: "absolute",
      zIndex: "7",
    });
  });

  it("将语义 click 事件映射到物料 onClick", () => {
    const alert = vi.fn();
    const page = createPage([
      {
        id: "button-1",
        componentName: "Button",
        props: {
          ...materialMetaRegistry.Button.defaultProps,
          text: "执行操作",
        },
        events: {
          click: {
            kind: "action",
            action: "alert",
            args: { message: "已执行" },
          },
        },
        children: [],
      },
    ]);

    render(<PageRenderer page={page} eventRuntime={{ alert }} />);
    fireEvent.click(screen.getByRole("button", { name: "执行操作" }));

    expect(alert).toHaveBeenCalledWith("已执行");
  });

  it("点击按钮后更新目标组件属性并重新渲染", () => {
    const setComponentProps = vi.fn();
    const page = createPage([
      {
        id: "button-linkage",
        componentName: "Button",
        props: {
          ...materialMetaRegistry.Button.defaultProps,
          text: "修改文本",
        },
        events: {
          click: {
            kind: "action",
            action: "setComponentProps",
            args: {
              targetId: "text-target",
              props: { text: "联动成功" },
            },
          },
        },
        children: [],
      },
      {
        id: "text-target",
        componentName: "Text",
        props: {
          ...materialMetaRegistry.Text.defaultProps,
          text: "修改前",
        },
        children: [],
      },
    ]);

    render(
      <PageRenderer
        page={page}
        eventRuntime={{ alert: vi.fn(), setComponentProps }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "修改文本" }));

    expect(screen.getByText("联动成功")).toBeInTheDocument();
    expect(screen.queryByText("修改前")).not.toBeInTheDocument();
    expect(setComponentProps).toHaveBeenCalledWith("text-target", {
      text: "联动成功",
    });
  });

  it("连续点击按钮可在切换值和设计值之间往返", () => {
    const page = createPage([
      {
        id: "button-toggle",
        componentName: "Button",
        props: {
          ...materialMetaRegistry.Button.defaultProps,
          text: "切换文本",
        },
        events: {
          click: {
            kind: "action",
            action: "toggleComponentState",
            args: {
              targetId: "text-toggle-target",
              source: "props",
              property: "text",
              value: "切换后",
            },
          },
        },
        children: [],
      },
      {
        id: "text-toggle-target",
        componentName: "Text",
        props: {
          ...materialMetaRegistry.Text.defaultProps,
          text: "设计值",
        },
        children: [],
      },
    ]);

    render(<PageRenderer page={page} />);
    const button = screen.getByRole("button", { name: "切换文本" });

    fireEvent.click(button);
    expect(screen.getByText("切换后")).toBeInTheDocument();
    fireEvent.click(button);
    expect(screen.getByText("设计值")).toBeInTheDocument();
  });

  it("连续点击按钮可切换并恢复目标图层", () => {
    const page = createPage([
      {
        id: "button-toggle-layer",
        componentName: "Button",
        layout: { mode: "absolute", x: 0, y: 0, zIndex: 2 },
        props: {
          ...materialMetaRegistry.Button.defaultProps,
          text: "切换图层",
        },
        events: {
          click: {
            kind: "action",
            action: "toggleComponentState",
            args: {
              targetId: "layer-toggle-target",
              source: "layout",
              property: "zIndex",
              value: 12,
            },
          },
        },
        children: [],
      },
      {
        id: "layer-toggle-target",
        componentName: "Text",
        layout: { mode: "absolute", x: 20, y: 20, zIndex: -3 },
        props: {
          ...materialMetaRegistry.Text.defaultProps,
          text: "图层目标",
        },
        children: [],
      },
    ]);

    const { container } = render(<PageRenderer page={page} />);
    const button = screen.getByRole("button", { name: "切换图层" });
    const target = container.querySelector(
      '[data-low-code-node-id="layer-toggle-target"]',
    );

    fireEvent.click(button);
    expect(target).toHaveStyle({ zIndex: "12" });
    fireEvent.click(button);
    expect(target).toHaveStyle({ zIndex: "-3" });
  });

  it("拒绝引用不存在目标组件的联动事件", () => {
    const page = createPage([
      {
        id: "button-invalid-target",
        componentName: "Button",
        props: { ...materialMetaRegistry.Button.defaultProps },
        events: {
          click: {
            kind: "action",
            action: "setComponentProps",
            args: { targetId: "missing", props: { text: "不会应用" } },
          },
        },
        children: [],
      },
    ]);

    const error = expectRendererError(
      () => render(<PageRenderer page={page} />),
      "INVALID_EVENT_BINDING",
    );
    expect(error.context).toMatchObject({
      nodeId: "button-invalid-target",
      targetNodeId: "missing",
    });
  });

  it("customCode 在 Renderer 中保持不可执行", () => {
    const alert = vi.fn();
    const page = createPage([
      {
        id: "button-custom",
        componentName: "Button",
        props: {
          ...materialMetaRegistry.Button.defaultProps,
          text: "自定义代码",
        },
        events: {
          click: {
            kind: "customCode",
            source: "() => alert('不应执行')",
          },
        },
        children: [],
      },
    ]);

    render(<PageRenderer page={page} eventRuntime={{ alert }} />);
    fireEvent.click(screen.getByRole("button", { name: "自定义代码" }));

    expect(alert).not.toHaveBeenCalled();
  });

  it("由宿主解析自定义函数，并仅注入组件命令上下文", () => {
    const resolveCustomCode = vi.fn(() =>
      (_event: unknown, context: LowCodeEventContext): void => {
        context.components.setProps("text-custom-target", {
          text: "自定义上下文已生效",
        });
      },
    );
    const page = createPage([
      {
        id: "button-custom-context",
        componentName: "Button",
        props: {
          ...materialMetaRegistry.Button.defaultProps,
          text: "运行自定义函数",
        },
        events: {
          click: {
            kind: "customCode",
            source: "(_event, ctx) => ctx.components.setProps(...) ",
          },
        },
        children: [],
      },
      {
        id: "text-custom-target",
        componentName: "Text",
        props: {
          ...materialMetaRegistry.Text.defaultProps,
          text: "自定义函数运行前",
        },
        children: [],
      },
    ]);

    render(
      <PageRenderer
        page={page}
        eventRuntime={{ alert: vi.fn(), resolveCustomCode }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "运行自定义函数" }));

    expect(screen.getByText("自定义上下文已生效")).toBeInTheDocument();
    expect(resolveCustomCode).toHaveBeenCalledWith(
      expect.objectContaining({
        eventName: "click",
        sourceId: "button-custom-context",
      }),
    );
  });

  it("通过声明的方法命令调用目标组件实例", () => {
    const page = createPage([
      {
        id: "button-method-source",
        componentName: "Button",
        props: {
          ...materialMetaRegistry.Button.defaultProps,
          text: "聚焦目标",
        },
        events: {
          click: {
            kind: "action",
            action: "invokeComponentMethod",
            args: {
              targetId: "button-method-target",
              method: "focus",
              arguments: [],
            },
          },
        },
        children: [],
      },
      {
        id: "button-method-target",
        componentName: "Button",
        props: {
          ...materialMetaRegistry.Button.defaultProps,
          text: "被聚焦按钮",
        },
        children: [],
      },
    ]);

    render(<PageRenderer page={page} />);
    fireEvent.click(screen.getByRole("button", { name: "聚焦目标" }));

    expect(screen.getByRole("button", { name: "被聚焦按钮" })).toHaveFocus();
  });

  it("动作序列中的布局和属性修改在同次事件中依次生效", () => {
    const page = createPage([
      {
        id: "button-sequence",
        componentName: "Button",
        props: {
          ...materialMetaRegistry.Button.defaultProps,
          text: "执行动作序列",
        },
        events: {
          click: {
            kind: "sequence",
            actions: [
              {
                kind: "action",
                action: "setComponentLayout",
                args: {
                  targetId: "text-sequence-target",
                  layout: { width: 360, zIndex: 9 },
                },
              },
              {
                kind: "action",
                action: "setComponentProps",
                args: {
                  targetId: "text-sequence-target",
                  props: { text: "序列执行完成" },
                },
              },
            ],
          },
        },
        children: [],
      },
      {
        id: "text-sequence-target",
        componentName: "Text",
        layout: { mode: "absolute", x: 20, y: 20, width: 120 },
        props: {
          ...materialMetaRegistry.Text.defaultProps,
          text: "序列执行前",
        },
        children: [],
      },
    ]);

    const { container } = render(<PageRenderer page={page} />);
    fireEvent.click(screen.getByRole("button", { name: "执行动作序列" }));

    expect(screen.getByText("序列执行完成")).toBeInTheDocument();
    expect(
      container.querySelector('[data-low-code-node-id="text-sequence-target"]'),
    ).toHaveStyle({ width: "360px", zIndex: "9" });
  });

  it("对未知物料给出带上下文的错误", () => {
    const page = createPage([
      {
        id: "unknown-1",
        componentName: "UnknownMaterial",
        props: {},
        children: [],
      },
    ]);

    const error = expectRendererError(
      () => render(<PageRenderer page={page} />),
      "UNKNOWN_MATERIAL",
    );

    expect(error.context).toEqual({
      nodeId: "unknown-1",
      componentName: "UnknownMaterial",
    });
  });

  it("拒绝物料未声明的事件", () => {
    const page = createPage([
      {
        id: "button-hover",
        componentName: "Button",
        props: { ...materialMetaRegistry.Button.defaultProps },
        events: {
          hover: {
            kind: "action",
            action: "alert",
            args: { message: "hover" },
          },
        },
        children: [],
      },
    ]);

    expectRendererError(
      () => render(<PageRenderer page={page} />),
      "UNKNOWN_EVENT",
    );
  });

  it("拒绝不符合物料 schema 的属性", () => {
    const page = createPage([
      {
        id: "button-invalid",
        componentName: "Button",
        props: {
          ...materialMetaRegistry.Button.defaultProps,
          text: 123,
        },
        children: [],
      },
    ]);

    expectRendererError(
      () => render(<PageRenderer page={page} />),
      "INVALID_MATERIAL_PROPS",
    );
  });

  it("拒绝重复节点 ID", () => {
    const page = createPage([
      {
        id: "duplicate",
        componentName: "Text",
        props: { ...materialMetaRegistry.Text.defaultProps },
        children: [],
      },
      {
        id: "duplicate",
        componentName: "Text",
        props: { ...materialMetaRegistry.Text.defaultProps },
        children: [],
      },
    ]);

    expectRendererError(
      () => render(<PageRenderer page={page} />),
      "INVALID_PAGE_SCHEMA",
    );
  });

  it("拒绝叶子物料包含子节点", () => {
    const page = createPage([
      {
        id: "text-parent",
        componentName: "Text",
        props: { ...materialMetaRegistry.Text.defaultProps },
        children: [
          {
            id: "text-child",
            componentName: "Text",
            props: { ...materialMetaRegistry.Text.defaultProps },
            children: [],
          },
        ],
      },
    ]);

    expectRendererError(
      () => render(<PageRenderer page={page} />),
      "INVALID_PAGE_SCHEMA",
    );
  });

  it("直接渲染时也执行 MaterialMeta v2 的根级嵌套规则", () => {
    const page = createPage([
      {
        id: "root-text",
        componentName: "Text",
        props: { ...materialMetaRegistry.Text.defaultProps },
        children: [],
      },
    ]);
    const metaRegistry = {
      ...materialMetaRegistry,
      Text: {
        ...materialMetaRegistry.Text,
        nestingRules: {
          ...materialMetaRegistry.Text.nestingRules,
          allowAtRoot: false,
        },
      },
    };

    expectRendererError(
      () => render(<PageRenderer page={page} metaRegistry={metaRegistry} />),
      "INVALID_PAGE_SCHEMA",
    );
  });
});
