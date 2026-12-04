import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Input } from "../basic/Input/prod";
import { inputDefaultProps, inputPropsSchema } from "../basic/Input/meta";
import { TextArea } from "../basic/TextArea/prod";
import { textAreaDefaultProps, textAreaPropsSchema } from "../basic/TextArea/meta";
import { NumberInput } from "../basic/NumberInput/prod";
import { numberInputDefaultProps, numberInputPropsSchema } from "../basic/NumberInput/meta";
import { Select } from "../basic/Select/prod";
import { selectDefaultProps, selectPropsSchema } from "../basic/Select/meta";
import { Checkbox } from "../basic/Checkbox/prod";
import { checkboxDefaultProps, checkboxPropsSchema } from "../basic/Checkbox/meta";
import { Switch } from "../basic/Switch/prod";
import { switchDefaultProps, switchPropsSchema } from "../basic/Switch/meta";
import { DatePicker } from "../basic/DatePicker/prod";
import { datePickerDefaultProps, datePickerPropsSchema } from "../basic/DatePicker/meta";

afterEach(cleanup);

describe("表单物料交互", (): void => {
  it("后补选项会解析已配置的默认值，并保留原生节点和焦点", (): void => {
    const ref = createRef<HTMLSelectElement>();
    const view = render(<Select {...selectDefaultProps} ref={ref} value="option-2" options={[]} />);
    const control = screen.getByRole("combobox");
    control.focus();
    expect(control).toHaveValue("");

    view.rerender(<Select {...selectDefaultProps} ref={ref} value="option-2" />);
    expect(control).toHaveValue("option-2");
    expect(ref.current).toBe(control);
    expect(control).toHaveFocus();
  });

  it("移除或恢复配置默认项，不覆盖仍合法的本地选择", async (): Promise<void> => {
    const user = userEvent.setup();
    const view = render(<Select {...selectDefaultProps} value="option-1" />);
    const control = screen.getByRole("combobox");
    await user.selectOptions(control, "option-2");
    view.rerender(<Select {...selectDefaultProps} value="option-1" options={[{ label: "仍可选", value: "option-2" }]} />);
    expect(control).toHaveValue("option-2");
    view.rerender(<Select {...selectDefaultProps} value="option-1" />);
    expect(control).toHaveValue("option-2");
  });

  it("输入框可以编辑，外部值更新后同步并暴露原生聚焦方法", async (): Promise<void> => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const ref = createRef<HTMLInputElement>();
    const view = render(<Input {...inputDefaultProps} ref={ref} onChange={onChange} />);
    await user.type(screen.getByRole("textbox"), "示例输入");
    expect(screen.getByRole("textbox")).toHaveValue("示例输入");
    expect(onChange).toHaveBeenCalled();
    const nativeInput = ref.current;
    view.rerender(<Input {...inputDefaultProps} ref={ref} value="更新的配置" />);
    expect(screen.getByRole("textbox")).toHaveValue("更新的配置");
    expect(ref.current).toBe(nativeInput);
    expect(screen.getByRole("textbox")).toHaveFocus();
    ref.current?.focus();
    expect(screen.getByRole("textbox")).toHaveFocus();
    view.rerender(<Input {...inputDefaultProps} ref={ref} value="" />);
    expect(screen.getByRole("textbox")).toHaveValue("");
  });

  it("多行文本保留换行，响应配置更新并支持聚焦", async (): Promise<void> => {
    const user = userEvent.setup();
    const ref = createRef<HTMLTextAreaElement>();
    const onChange = vi.fn();
    const view = render(<TextArea {...textAreaDefaultProps} ref={ref} onChange={onChange} />);
    await user.type(screen.getByRole("textbox"), "第一行{Enter}第二行");
    expect(screen.getByRole("textbox")).toHaveValue("第一行\n第二行");
    expect(onChange).toHaveBeenCalled();
    view.rerender(<TextArea {...textAreaDefaultProps} ref={ref} value="新的备注" rows={5} />);
    expect(screen.getByRole("textbox")).toHaveValue("新的备注");
    expect(screen.getByRole("textbox")).toHaveAttribute("rows", "5");
    ref.current?.focus();
    expect(screen.getByRole("textbox")).toHaveFocus();
  });

  it("数字输入支持清空后输入小数，并应用范围和外部值", async (): Promise<void> => {
    const user = userEvent.setup();
    const ref = createRef<HTMLInputElement>();
    const onChange = vi.fn();
    const view = render(<NumberInput {...numberInputDefaultProps} ref={ref} step={0.5} onChange={onChange} />);
    await user.clear(screen.getByRole("spinbutton"));
    expect(screen.getByRole("spinbutton")).toHaveValue(null);
    await user.type(screen.getByRole("spinbutton"), "2.5");
    expect(screen.getByRole("spinbutton")).toHaveValue(2.5);
    expect(screen.getByRole("spinbutton")).toHaveAttribute("step", "0.5");
    expect(screen.getByRole("spinbutton")).toHaveAttribute("min", "0");
    expect(screen.getByRole("spinbutton")).toHaveAttribute("max", "100");
    expect(onChange).toHaveBeenCalled();
    view.rerender(<NumberInput {...numberInputDefaultProps} ref={ref} value={12} />);
    expect(screen.getByRole("spinbutton")).toHaveValue(12);
    ref.current?.focus();
    expect(screen.getByRole("spinbutton")).toHaveFocus();
  });

  it("下拉选择可以切换选项且接受外部选中值", async (): Promise<void> => {
    const user = userEvent.setup();
    const ref = createRef<HTMLSelectElement>();
    const onChange = vi.fn();
    const view = render(<Select {...selectDefaultProps} ref={ref} onChange={onChange} />);
    await user.selectOptions(screen.getByRole("combobox"), "option-2");
    expect(screen.getByRole("combobox")).toHaveValue("option-2");
    expect(onChange).toHaveBeenCalledOnce();
    view.rerender(<Select {...selectDefaultProps} ref={ref} value="option-1" />);
    expect(screen.getByRole("combobox")).toHaveValue("option-1");
    ref.current?.focus();
    expect(screen.getByRole("combobox")).toHaveFocus();
  });

  it("复选框可以通过标签点击和键盘切换并同步外部状态", async (): Promise<void> => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const view = render(<Checkbox {...checkboxDefaultProps} onChange={onChange} />);
    await user.click(screen.getByText(checkboxDefaultProps.label));
    expect(screen.getByRole("checkbox")).toBeChecked();
    await user.keyboard(" ");
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(onChange).toHaveBeenCalledTimes(2);
    view.rerender(<Checkbox {...checkboxDefaultProps} checked />);
    expect(screen.getByRole("checkbox")).toBeChecked();
    view.rerender(<Checkbox {...checkboxDefaultProps} />);
    expect(screen.getByRole("checkbox")).not.toBeChecked();
  });

  it("下拉选项删除后丢弃失效草稿，恢复选项时不恢复旧选择", async (): Promise<void> => {
    const user = userEvent.setup();
    const view = render(<Select {...selectDefaultProps} />);
    await user.selectOptions(screen.getByRole("combobox"), "option-2");
    view.rerender(<Select {...selectDefaultProps} options={[{ label: "示例选项一", value: "option-1" }]} />);
    expect(screen.getByRole("combobox")).toHaveValue("");
    view.rerender(<Select {...selectDefaultProps} />);
    expect(screen.getByRole("combobox")).toHaveValue("");
  });

  it("数字输入允许编辑中间态，越界时使用原生校验并明确标记", (): void => {
    render(<NumberInput {...numberInputDefaultProps} />);
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "200" } });
    expect(screen.getByRole("spinbutton")).toHaveValue(200);
    expect(screen.getByRole("spinbutton")).toBeInvalid();
    expect(screen.getByRole("spinbutton")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("spinbutton")).toHaveAttribute("title", "数值须在 0 到 100 之间，步长为 1");
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "42" } });
    expect(screen.getByRole("spinbutton")).toBeValid();
    expect(screen.getByRole("spinbutton")).toHaveAttribute("aria-invalid", "false");
  });

  it("开关使用原生键盘交互并同步外部状态", async (): Promise<void> => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const view = render(<Switch {...switchDefaultProps} onChange={onChange} />);
    await user.tab();
    expect(screen.getByRole("switch")).toHaveFocus();
    await user.keyboard(" ");
    expect(screen.getByRole("switch")).toBeChecked();
    expect(onChange).toHaveBeenCalledOnce();
    view.rerender(<Switch {...switchDefaultProps} checked />);
    expect(screen.getByRole("switch")).toBeChecked();
    view.rerender(<Switch {...switchDefaultProps} />);
    expect(screen.getByRole("switch")).not.toBeChecked();
  });

  it("日期选择使用原生日期值并支持外部更新和聚焦", (): void => {
    const ref = createRef<HTMLInputElement>();
    const onChange = vi.fn();
    const view = render(<DatePicker {...datePickerDefaultProps} ref={ref} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("日期"), { target: { value: "2026-09-09" } });
    expect(screen.getByLabelText("日期")).toHaveValue("2026-09-09");
    expect(onChange).toHaveBeenCalledOnce();
    view.rerender(<DatePicker {...datePickerDefaultProps} ref={ref} value="2026-10-01" />);
    expect(screen.getByLabelText("日期")).toHaveValue("2026-10-01");
    ref.current?.focus();
    expect(screen.getByLabelText("日期")).toHaveFocus();
  });

  it("禁用时所有原生控件不可编辑或触发变更", async (): Promise<void> => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<>
      <Input {...inputDefaultProps} disabled onChange={onChange} />
      <TextArea {...textAreaDefaultProps} disabled onChange={onChange} />
      <NumberInput {...numberInputDefaultProps} disabled onChange={onChange} />
      <Select {...selectDefaultProps} disabled onChange={onChange} />
      <Checkbox {...checkboxDefaultProps} disabled onChange={onChange} />
      <Switch {...switchDefaultProps} disabled onChange={onChange} />
      <DatePicker {...datePickerDefaultProps} disabled onChange={onChange} />
    </>);
    for (const label of ["姓名", "备注", "数量", "状态", "同意此选项", "启用", "日期"]) {
      const control = screen.getByLabelText(label);
      expect(control).toBeDisabled();
      await user.click(control);
      await user.keyboard("123 ");
    }
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(screen.getByRole("switch")).not.toBeChecked();
    expect(screen.getByRole("combobox")).toHaveValue("");
  });

  it("页面重新挂载后输入恢复配置初始值", async (): Promise<void> => {
    const user = userEvent.setup();
    const view = render(<Input key="page-one" {...inputDefaultProps} />);
    await user.type(screen.getByRole("textbox"), "本页草稿");
    view.rerender(<Input key="page-two" {...inputDefaultProps} />);
    expect(screen.getByRole("textbox")).toHaveValue("");
  });
});

describe("表单物料属性协议", (): void => {
  it("全部默认属性通过严格校验且可 JSON 往返", (): void => {
    const definitions = [
      [inputPropsSchema, inputDefaultProps],
      [textAreaPropsSchema, textAreaDefaultProps],
      [numberInputPropsSchema, numberInputDefaultProps],
      [selectPropsSchema, selectDefaultProps],
      [checkboxPropsSchema, checkboxDefaultProps],
      [switchPropsSchema, switchDefaultProps],
      [datePickerPropsSchema, datePickerDefaultProps],
    ] as const;
    for (const [schema, defaults] of definitions) {
      expect(schema.safeParse(JSON.parse(JSON.stringify(defaults))).success).toBe(true);
      expect(schema.safeParse({ ...defaults, undeclared: true }).success).toBe(false);
    }
  });

  it("拒绝非法输入类型、行数、数值范围、重复选项与无效日期", (): void => {
    expect(inputPropsSchema.safeParse({ ...inputDefaultProps, type: "file" }).success).toBe(false);
    expect(textAreaPropsSchema.safeParse({ ...textAreaDefaultProps, rows: 0 }).success).toBe(false);
    expect(numberInputPropsSchema.safeParse({ ...numberInputDefaultProps, step: 0 }).success).toBe(false);
    expect(numberInputPropsSchema.safeParse({ ...numberInputDefaultProps, min: 200 }).success).toBe(false);
    expect(numberInputPropsSchema.safeParse({ ...numberInputDefaultProps, value: Infinity }).success).toBe(false);
    expect(numberInputPropsSchema.safeParse({ ...numberInputDefaultProps, value: 200 }).success).toBe(false);
    expect(selectPropsSchema.safeParse({ ...selectDefaultProps, options: [{ label: "甲", value: "a" }, { label: "乙", value: "a" }] }).success).toBe(false);
    expect(selectPropsSchema.safeParse({ ...selectDefaultProps, options: [{ label: "甲" }] }).success).toBe(false);
    expect(datePickerPropsSchema.safeParse({ ...datePickerDefaultProps, value: "2026-02-30" }).success).toBe(false);
  });
});
