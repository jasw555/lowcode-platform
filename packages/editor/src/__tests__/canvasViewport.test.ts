import { describe, expect, it } from "vitest";

import { getFitCanvasZoom, isCanvasKeyboardControl, isCanvasTextInput } from "../utils/canvasViewport";

describe("画布视图坐标", () => {
  it("同时受宽高约束，保留两侧留白且不会放大小画布", () => {
    expect(getFitCanvasZoom(1000, 600, 556, 800)).toBe(0.5);
    expect(getFitCanvasZoom(1000, 600, 1800, 356)).toBe(0.5);
    expect(getFitCanvasZoom(320, 320, 1000, 1000)).toBe(1);
  });

  it("最大画布在窄视口可缩小至25%以下", () => {
    const zoom = getFitCanvasZoom(3840, 5000, 420, 640);
    expect(zoom).toBeLessThan(0.25);
    expect(3840 * zoom).toBeLessThanOrEqual(420 - 56);
    expect(5000 * zoom).toBeLessThanOrEqual(640 - 56);
  });

  it("忽略表单、可编辑区域及代码编辑器内的空格键", () => {
    for (const html of ['<input />', '<textarea></textarea>', '<select></select>', '<div contenteditable="true"><span>正文</span></div>', '<div class="monaco-editor"><span>代码</span></div>']) {
      const wrapper = document.createElement("div");
      wrapper.innerHTML = html;
      expect(isCanvasTextInput(wrapper.querySelector("span") ?? wrapper.firstElementChild)).toBe(true);
    }
    expect(isCanvasTextInput(document.createElement("div"))).toBe(false);
    expect(isCanvasTextInput(null)).toBe(false);
  });

  it("输入判断支持iframe所属文档的DOM", () => {
    const frame = document.createElement("iframe");
    document.body.append(frame);
    const input = frame.contentDocument?.createElement("input");
    expect(isCanvasTextInput(input ?? null)).toBe(true);
    frame.remove();
  });

  it("识别按钮内部图标及链接，保留空格键原生激活", () => {
    const button = document.createElement("button");
    button.innerHTML = "<span>适应窗口</span>";
    expect(isCanvasKeyboardControl(button.firstElementChild)).toBe(true);
    const link = document.createElement("a");
    link.href = "#/about";
    expect(isCanvasKeyboardControl(link)).toBe(true);
    expect(isCanvasKeyboardControl(document.createElement("div"))).toBe(false);
  });
});
