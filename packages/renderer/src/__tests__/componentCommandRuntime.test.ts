import { jsonObjectSchema, type PageSchema } from "@low-code/core";
import { materialMetaRegistry, textDefaultProps } from "@low-code/materials";
import { describe, expect, it, vi } from "vitest";

import { ComponentCommandRuntime } from "../componentCommandRuntime";

const page: PageSchema = {
  schemaVersion: 1,
  id: "commands",
  title: "命令测试",
  canvas: { width: 1200, height: 900 },
  components: [{ id: "text", componentName: "Text", props: textDefaultProps, children: [] }],
};

describe("组件命令输入边界", () => {
  it("拒绝访问器属性补丁，不执行 getter、不提交状态、不通知观察者", () => {
    const getter = vi.fn(() => "更新文本");
    const observer = vi.fn();
    const runtime = new ComponentCommandRuntime(page, materialMetaRegistry, { setComponentProps: observer });
    const patch = Object.defineProperty({}, "text", { enumerable: true, get: getter });
    expect(() => runtime.setProps("text", patch)).toThrow(/JSON/);
    expect(getter).not.toHaveBeenCalled();
    expect(observer).not.toHaveBeenCalled();
    expect(runtime.getSnapshot().revision).toBe(0);
    expect(runtime.getProps("text")).toEqual(textDefaultProps);
  });

  it.each(["toString", "constructor"])("拒绝将继承属性 %s 当成可切换的设计属性", (property) => {
    const textMeta = materialMetaRegistry.Text;
    if (textMeta === undefined) throw new Error("缺少 Text 物料");
    const runtime = new ComponentCommandRuntime(page, {
      ...materialMetaRegistry,
      Text: { ...textMeta, propsSchema: jsonObjectSchema },
    });
    expect(() => runtime.toggleProp("text", property, "意外新增")).toThrow(/无效属性/);
    expect(runtime.getSnapshot().revision).toBe(0);
  });
});
