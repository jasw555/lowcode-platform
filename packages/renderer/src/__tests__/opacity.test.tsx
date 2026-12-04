import "@testing-library/jest-dom/vitest";
import { type ComponentSchema, componentLayoutSchema, componentLayoutPatchSchema } from "@low-code/core";
import { materialMetaRegistry } from "@low-code/materials";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RenderNode } from "../RenderNode";

afterEach(cleanup);

describe("统一组件透明度", (): void => {
  it.each(Object.values(materialMetaRegistry))("$componentName 支持完全透明并保留 DOM", (meta): void => {
    const node: ComponentSchema = { id: "transparent-node", componentName: meta.componentName, props: meta.defaultProps,
      layout: { mode: "absolute", x: 0, y: 0, width: 400, height: 260, opacity: 0 }, children: [] };
    const view = render(<RenderNode node={node} />);
    expect(view.container.querySelector('[data-low-code-node-id="transparent-node"]')).toHaveStyle({ opacity: "0" });
  });
  it("透明按钮的点击事件仍然执行", (): void => {
    const alert = vi.fn();
    const node: ComponentSchema = { id: "hotspot", componentName: "Button", props: materialMetaRegistry.Button.defaultProps,
      layout: { mode: "absolute", x: 10, y: 20, opacity: 0 }, children: [],
      events: { click: { kind: "action", action: "alert", args: { message: "热区已触发" } } } };
    const view = render(<RenderNode node={node} eventRuntime={{ alert }} />);
    fireEvent.click(view.getByRole("button", { name: "按钮" }));
    expect(alert).toHaveBeenCalledWith("热区已触发");
  });
  it.each([-0.1, 1.1, Number.NaN, Number.POSITIVE_INFINITY])("拒绝无效透明度 %s", (opacity: number): void => {
    expect(componentLayoutSchema.safeParse({ mode: "absolute", x: 0, y: 0, opacity }).success).toBe(false);
    expect(componentLayoutPatchSchema.safeParse({ opacity }).success).toBe(false);
  });
});
