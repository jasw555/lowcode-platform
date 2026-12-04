import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { JsonSetter } from "../setters/JsonSetter";

const config = { propName: "options", label: "选项", setter: "JsonSetter" } as const;

afterEach(cleanup);

describe("JSON 属性设置器", () => {
  it("在离开输入框时提交完整数据，不提交未完成的JSON", () => {
    const onChange = vi.fn();
    render(<JsonSetter config={config} onChange={onChange} value={[]} />);
    const input = screen.getByRole("textbox", { name: "选项 JSON" });
    fireEvent.change(input, { target: { value: '[{"label":"选项一","value":"first"}]' } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith([{ label: "选项一", value: "first" }]);
  });

  it("无效输入保留草稿并提示，Esc恢复已保存的数据", () => {
    const onChange = vi.fn();
    render(<JsonSetter config={config} onChange={onChange} value={[]} />);
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "[invalid" } });
    fireEvent.blur(input);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toContain("尚未保存");
    expect(input).toHaveProperty("value", "[invalid");
    fireEvent.keyDown(input, { key: "Escape" });
    expect(input).toHaveProperty("value", "[]");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("快捷键提交且外部撤销更新会替换陈旧草稿", () => {
    const onChange = vi.fn();
    const view = render(<JsonSetter config={config} onChange={onChange} value={["原值"]} />);
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: '["新值"]' } });
    fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
    expect(onChange).toHaveBeenCalledWith(["新值"]);
    fireEvent.change(input, { target: { value: "[" } });
    view.rerender(<JsonSetter config={config} onChange={onChange} value={["撤销值"]} />);
    expect(input).toHaveProperty("value", '[\n  "撤销值"\n]');
  });

  it("外部值改变再撤销返回时，不会重新显示已失效的错误草稿", () => {
    const onChange = vi.fn();
    const view = render(<JsonSetter config={config} onChange={onChange} value={[]} />);
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "[失效草稿" } });
    fireEvent.blur(input);
    view.rerender(<JsonSetter config={config} onChange={onChange} value={["外部更新"]} />);
    view.rerender(<JsonSetter config={config} onChange={onChange} value={[]} />);
    expect(input).toHaveProperty("value", "[]");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });
});
