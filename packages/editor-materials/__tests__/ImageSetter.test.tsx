import type { PropSetterConfig } from "@low-code/core";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ImageSetter } from "../setters/ImageSetter";

const config: PropSetterConfig = {
  propName: "src",
  label: "图片地址",
  setter: "ImageSetter",
  placeholder: "请输入图片 URL 或 Data URL",
};
const originalSource = "https://example.com/original.png";
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>';

function createImage(): File {
  return new File([svg], "local.svg", { type: "image/svg+xml" });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("本地图片设置器", () => {
  it("读取图片为可保存的 Data URL，允许再次选择同一个文件", async () => {
    const onChange = vi.fn();
    const view = render(<ImageSetter config={config} value={originalSource} onChange={onChange} />);
    const input = view.getByLabelText("图片地址本地文件");
    const file = createImage();

    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(`data:image/svg+xml;base64,${btoa(svg)}`));
    expect(input).toHaveProperty("value", "");
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(2));
  });

  it.each([
    [new File(["text"], "test.txt", { type: "text/plain" }), "请选择图片文件"],
    [new File([], "empty.png", { type: "image/png" }), "图片文件为空，请重新选择"],
    [new File([new ArrayBuffer(2 * 1024 * 1024 + 1)], "large.png", { type: "image/png" }), "图片不能超过 2 MB"],
  ])("拒绝无效文件且保留原图片：%s", (file, message) => {
    const onChange = vi.fn();
    const view = render(<ImageSetter config={config} value={originalSource} onChange={onChange} />);
    fireEvent.change(view.getByLabelText("图片地址本地文件"), { target: { files: [file] } });
    expect(view.getByRole("alert").textContent).toContain(message);
    expect(view.getByRole("textbox")).toHaveProperty("value", originalSource);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("取消文件选择不修改图片，仍支持地址输入和清空", () => {
    const onChange = vi.fn();
    const view = render(<ImageSetter config={config} value={originalSource} onChange={onChange} />);
    fireEvent.change(view.getByLabelText("图片地址本地文件"), { target: { files: [] } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(view.getByRole("textbox"), { target: { value: "https://example.com/new.png" } });
    expect(onChange).toHaveBeenLastCalledWith("https://example.com/new.png");
    fireEvent.change(view.getByRole("textbox"), { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith("");
  });

  it("禁用状态下不可选择文件或修改地址", () => {
    const onChange = vi.fn();
    const view = render(<ImageSetter config={config} value={originalSource} onChange={onChange} disabled />);
    expect(view.getByRole("button", { name: "上传本地图片" })).toHaveProperty("disabled", true);
    expect(view.getByRole("textbox")).toHaveProperty("disabled", true);
    const input = view.getByLabelText("图片地址本地文件");
    expect(input).toHaveProperty("disabled", true);
    fireEvent.change(input, { target: { files: [createImage()] } });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("读取失败显示错误并保留原图，重新上传可恢复", async () => {
    const onChange = vi.fn();
    const read = vi.spyOn(FileReader.prototype, "readAsDataURL");
    read.mockImplementationOnce(function (this: FileReader): void {
      this.dispatchEvent(new ProgressEvent("error"));
    });
    const view = render(<ImageSetter config={config} value={originalSource} onChange={onChange} />);
    const input = view.getByLabelText("图片地址本地文件");
    fireEvent.change(input, { target: { files: [createImage()] } });
    expect(view.getByRole("alert").textContent).toContain("图片读取失败，请重新选择");
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { files: [createImage()] } });
    await waitFor(() => expect(onChange).toHaveBeenCalledOnce());
    expect(view.queryByRole("alert")).toBeNull();
  });

  it("卸载时终止读取，延迟完成不会修改旧节点", () => {
    const onChange = vi.fn();
    const readers: FileReader[] = [];
    vi.spyOn(FileReader.prototype, "readAsDataURL").mockImplementation(function (this: FileReader): void {
      readers.push(this);
    });
    const abort = vi.spyOn(FileReader.prototype, "abort");
    const view = render(<ImageSetter config={config} value={originalSource} onChange={onChange} />);
    fireEvent.change(view.getByLabelText("图片地址本地文件"), { target: { files: [createImage()] } });
    expect(view.getByRole("textbox")).toHaveProperty("disabled", true);
    view.unmount();
    expect(abort).toHaveBeenCalledOnce();
    const reader = readers[0];
    if (reader === undefined) {
      throw new Error("未创建图片读取器");
    }
    Object.defineProperty(reader, "result", { value: `data:image/svg+xml;base64,${btoa(svg)}` });
    reader.dispatchEvent(new ProgressEvent("load"));
    expect(onChange).not.toHaveBeenCalled();
  });
});
