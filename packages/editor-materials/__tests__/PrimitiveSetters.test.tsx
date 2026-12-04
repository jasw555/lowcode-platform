import "@testing-library/jest-dom/vitest";
import type { PropSetterConfig } from "@low-code/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SelectSetter } from "../setters/SelectSetter";

afterEach(cleanup);

const selectConfig: PropSetterConfig = {
  propName: "value",
  label: "选项",
  setter: "SelectSetter",
  options: [{ label: "甲", value: "a" }, { label: "乙", value: "b" }],
};

describe("基础属性设置器", (): void => {
  it("外部值清除后清空已选项，选项重排也不保留旧索引", (): void => {
    const onChange = vi.fn();
    const view = render(<SelectSetter config={selectConfig} value="a" onChange={onChange} />);
    expect(view.container.querySelector(".ant-select-selection-item")).toHaveTextContent("甲");
    view.rerender(<SelectSetter config={selectConfig} value={undefined} onChange={onChange} />);
    expect(view.container.querySelector(".ant-select-selection-item")).toBeNull();
    view.rerender(<SelectSetter config={{ ...selectConfig, options: [{ label: "乙", value: "b" }] }} value="a" onChange={onChange} />);
    expect(view.container.querySelector(".ant-select-selection-item")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("下拉项保留数字、布尔及 null 类型，不与同名字符串混淆", (): void => {
    const onChange = vi.fn();
    render(<SelectSetter config={{
      ...selectConfig,
      options: [{ label: "零", value: 0 }, { label: "否", value: false }, { label: "空值", value: null }, { label: "字符串零", value: "0" }],
    }} value="0" onChange={onChange} />);
    fireEvent.mouseDown(screen.getByRole("combobox"));
    fireEvent.click(screen.getByText("零"));
    expect(onChange).toHaveBeenLastCalledWith(0);
    fireEvent.mouseDown(screen.getByRole("combobox"));
    fireEvent.click(screen.getByText("否"));
    expect(onChange).toHaveBeenLastCalledWith(false);
    fireEvent.mouseDown(screen.getByRole("combobox"));
    fireEvent.click(screen.getByText("空值"));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});
