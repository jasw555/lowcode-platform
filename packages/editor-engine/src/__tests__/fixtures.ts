import { z } from "zod";
import type { ComponentSchema, MaterialMeta, PageSchema } from "@low-code/core";

export const buttonMaterial: MaterialMeta = {
  metaVersion: 2,
  componentName: "Button",
  title: "按钮",
  description: "测试按钮",
  category: "基础",
  defaultProps: { text: "确定" },
  defaultLayout: { width: 120, height: 40 },
  propsSchema: z.strictObject({ text: z.string() }),
  propsConfig: [],
  eventsConfig: [{ eventName: "click", label: "点击", setter: "EventSetter", propName: "onClick" }],
  capabilities: { movable: true, resizable: true, layerable: true, styleConfigurable: true },
  nestingRules: { canHaveChildren: false, allowAtRoot: true },
  editorBehaviors: { deletable: true, duplicable: true, hideable: true, resizeHandles: [] },
  methods: [],
  exportConfig: { exportName: "Button", fileName: "Button.tsx", source: "", dependencies: {} },
};

export const registry: Readonly<Record<string, MaterialMeta>> = {
  Button: buttonMaterial,
  Container: {
    ...buttonMaterial,
    componentName: "Container",
    title: "容器",
    defaultLayout: { width: 400, height: 300 },
    nestingRules: { canHaveChildren: true, allowAtRoot: true, allowedChildComponents: ["Button"] },
  },
};

export function createButton(id: string): ComponentSchema {
  return { id, componentName: "Button", props: { text: id }, layout: { mode: "absolute", x: 24, y: 24, width: 120, height: 40, zIndex: 0 }, children: [] };
}

export function createPage(components: ComponentSchema[] = [createButton("button-a"), createButton("button-b")]): PageSchema {
  return { schemaVersion: 1, id: "page-1", title: "测试页面", canvas: { width: 1024, height: 768 }, components };
}
