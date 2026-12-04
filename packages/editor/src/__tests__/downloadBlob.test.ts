import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { downloadBlob } from "../utils/downloadBlob";

describe("浏览器文件下载", (): void => {
  const createObjectURL = vi.fn<(blob: Blob) => string>();
  const revokeObjectURL = vi.fn<(url: string) => void>();

  beforeEach((): void => {
    vi.useFakeTimers();
    createObjectURL.mockReturnValue("blob:download-test");
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });
  });

  afterEach((): void => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("下载原始 Blob 和中文文件名，移除临时链接并在浏览器读取后释放地址", (): void => {
    const blob = new Blob(['{"title":"多页工程"}'], { type: "application/json" });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement): void {
        expect(this.isConnected).toBe(true);
        expect(this.download).toBe("多页工程.schema.json");
        expect(this.href).toBe("blob:download-test");
        expect(this.hidden).toBe(true);
        expect(revokeObjectURL).not.toHaveBeenCalled();
      });

    downloadBlob(blob, "多页工程.schema.json");

    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(click).toHaveBeenCalledOnce();
    expect(document.querySelector("a[download]")).toBeNull();
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:download-test");
  });

  it("下载失败时保留错误供调用方展示，并清理临时资源", (): void => {
    const error = new Error("下载被浏览器拒绝");
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation((): never => {
      throw error;
    });

    expect((): void => downloadBlob(new Blob(), "project.zip")).toThrow(error);
    expect(document.querySelector("a[download]")).toBeNull();
    vi.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:download-test");
  });

  it.each([
    ["首页/帮助:指南?.schema.json", "首页_帮助_指南_.schema.json"],
    ["项目<说明>\\\"|*.zip", "项目_说明_____.zip"],
    ["项目\n.zip. ", "项目_.zip"],
    ["... ", "download"],
  ])("清理文件名 %s 中的 Windows 非法字符", (input: string, expected: string): void => {
    vi.spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement): void {
        expect(this.download).toBe(expected);
      });

    downloadBlob(new Blob(), input);
  });
});
