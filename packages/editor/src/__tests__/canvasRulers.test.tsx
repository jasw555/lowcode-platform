import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CanvasRulers, type CanvasRulersProps } from "../components/CanvasRulers";
import { createRulerTicks, getCanvasGuideStorageKey, loadCanvasGuides, saveCanvasGuides } from "../utils/canvasRulers";

class TestPointerEvent extends MouseEvent {
  readonly pointerId: number;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 1;
  }
}

const props: CanvasRulersProps = {
  width: 1000,
  height: 600,
  zoom: 0.5,
  originX: 100,
  originY: 80,
  viewportWidth: 800,
  viewportHeight: 500,
  projectId: "project-one",
  pageId: "page-one",
};

beforeEach((): void => {
  localStorage.clear();
  vi.stubGlobal("PointerEvent", TestPointerEvent);
});

afterEach((): void => {
  cleanup();
  vi.unstubAllGlobals();
});

function createHorizontalGuide(): void {
  fireEvent.pointerDown(screen.getByTestId("canvas-ruler-horizontal"), { button: 0, pointerId: 1, clientX: 300, clientY: 12 });
  fireEvent.pointerMove(screen.getByTestId("canvas-guide-drag-mask"), { pointerId: 1, clientX: 300, clientY: 180 });
  fireEvent.pointerUp(screen.getByTestId("canvas-guide-drag-mask"), { pointerId: 1, clientX: 300, clientY: 180 });
}

describe("标尺逻辑坐标", (): void => {
  it("平移和缩放后刻度仍按画布原点对齐，只计算可见刻度", (): void => {
    const ticks = createRulerTicks({ length: 2000, zoom: 0.5, origin: -150, viewportLength: 600 });
    expect(ticks.length).toBeGreaterThan(0);
    expect(ticks.every((tick): boolean => tick.offset >= 24 && tick.offset <= 600)).toBe(true);
    expect(ticks.every((tick): boolean => tick.offset === -150 + tick.value * 0.5)).toBe(true);
    expect(ticks.some((tick): boolean => tick.value === 400 && tick.major)).toBe(true);
  });

  it("不同缩放使用可读的主刻度间距，极大画布不会生成离屏刻度", (): void => {
    for (const zoom of [0.1, 0.25, 1, 2, 4]) {
      const ticks = createRulerTicks({ length: 1000000, zoom, origin: 40, viewportLength: 1000 });
      const majorTicks = ticks.filter((tick): boolean => tick.major);
      const first = majorTicks[0];
      const second = majorTicks[1];
      expect(first).toBeDefined();
      expect(second).toBeDefined();
      if (first !== undefined && second !== undefined) {
        expect(second.offset - first.offset).toBeGreaterThanOrEqual(64);
        expect(second.offset - first.offset).toBeLessThanOrEqual(160);
      }
      expect(ticks.length).toBeLessThan(100);
    }
    expect(createRulerTicks({ length: 100, zoom: 0, origin: 0, viewportLength: 500 })).toEqual([]);
  });
});

describe("参考线持久化", (): void => {
  it("按项目和页面隔离保存且不会写入 DSL", (): void => {
    const guides = [{ id: "guide-one", axis: "horizontal", position: 200 }] as const;
    saveCanvasGuides(localStorage, "project/a", "page-one", guides);
    expect(loadCanvasGuides(localStorage, "project/a", "page-one")).toEqual(guides);
    expect(loadCanvasGuides(localStorage, "project/a", "page-two")).toEqual([]);
    expect(loadCanvasGuides(localStorage, "project/b", "page-one")).toEqual([]);
    expect(localStorage.length).toBe(1);
    expect(localStorage.key(0)).toBe(getCanvasGuideStorageKey("project/a", "page-one"));
  });

  it("忽略损坏内容、非法参考线和重复 id，存储失败不会阻断编辑", (): void => {
    const key = getCanvasGuideStorageKey("p", "a");
    localStorage.setItem(key, "invalid-json");
    expect(loadCanvasGuides(localStorage, "p", "a")).toEqual([]);
    localStorage.setItem(key, JSON.stringify({ version: 1, guides: [
      { id: "one", axis: "vertical", position: 20 },
      { id: "one", axis: "horizontal", position: 30 },
      { id: "two", axis: "horizontal", position: -1 },
      { id: "three", axis: "invalid", position: 5 },
    ] }));
    expect(loadCanvasGuides(localStorage, "p", "a")).toEqual([{ id: "one", axis: "vertical", position: 20 }]);
    expect((): void => saveCanvasGuides({ setItem: (): never => { throw new Error("存储不可用"); } }, "p", "a", [])).not.toThrow();
  });
});

describe("标尺参考线交互", (): void => {
  it("从标尺拖出参考线时转换缩放坐标，切页和重新挂载后保留", (): void => {
    const view = render(<CanvasRulers {...props} />);
    createHorizontalGuide();
    expect(screen.getByTestId("canvas-guide")).toHaveAttribute("data-axis", "horizontal");
    expect(screen.getByTestId("canvas-guide")).toHaveAttribute("data-position", "200");
    expect(loadCanvasGuides(localStorage, props.projectId, props.pageId)).toHaveLength(1);
    view.rerender(<CanvasRulers {...props} pageId="page-two" />);
    expect(screen.queryByTestId("canvas-guide")).not.toBeInTheDocument();
    view.rerender(<CanvasRulers {...props} />);
    expect(screen.getByTestId("canvas-guide")).toHaveAttribute("data-position", "200");
    view.unmount();
    render(<CanvasRulers {...props} />);
    expect(screen.getByTestId("canvas-guide")).toHaveAttribute("data-position", "200");
  });

  it("Escape 取消重拖并保留原位置，双击和 Delete 可以删除参考线", (): void => {
    render(<CanvasRulers {...props} />);
    createHorizontalGuide();
    fireEvent.pointerDown(screen.getByTestId("canvas-guide"), { button: 0, pointerId: 1, clientX: 300, clientY: 180 });
    fireEvent.pointerMove(screen.getByTestId("canvas-guide-drag-mask"), { pointerId: 1, clientX: 300, clientY: 230 });
    expect(screen.getByTestId("canvas-guide")).toHaveAttribute("data-position", "300");
    fireEvent.keyDown(screen.getByTestId("canvas-guide"), { key: "Escape" });
    expect(screen.getByTestId("canvas-guide")).toHaveAttribute("data-position", "200");
    expect(screen.queryByTestId("canvas-guide-drag-mask")).not.toBeInTheDocument();
    fireEvent.doubleClick(screen.getByTestId("canvas-guide"));
    expect(screen.queryByTestId("canvas-guide")).not.toBeInTheDocument();
    createHorizontalGuide();
    fireEvent.keyDown(screen.getByTestId("canvas-guide"), { key: "Delete" });
    expect(screen.queryByTestId("canvas-guide")).not.toBeInTheDocument();
    expect(loadCanvasGuides(localStorage, props.projectId, props.pageId)).toEqual([]);
  });

  it("从左标尺创建垂直参考线，拖出画布范围后移除", (): void => {
    render(<CanvasRulers {...props} />);
    fireEvent.pointerDown(screen.getByTestId("canvas-ruler-vertical"), { button: 0, pointerId: 1, clientX: 12, clientY: 180 });
    fireEvent.pointerUp(screen.getByTestId("canvas-guide-drag-mask"), { pointerId: 1, clientX: 250, clientY: 180 });
    expect(screen.getByTestId("canvas-guide")).toHaveAttribute("data-axis", "vertical");
    expect(screen.getByTestId("canvas-guide")).toHaveAttribute("data-position", "300");
    fireEvent.pointerDown(screen.getByTestId("canvas-guide"), { button: 0, pointerId: 1, clientX: 250, clientY: 180 });
    fireEvent.pointerUp(screen.getByTestId("canvas-guide-drag-mask"), { pointerId: 1, clientX: 12, clientY: 180 });
    expect(screen.queryByTestId("canvas-guide")).not.toBeInTheDocument();
  });

  it("窗口失焦或丢失指针捕获时取消草稿、释放遮罩并保留原参考线", (): void => {
    render(<CanvasRulers {...props} />);
    createHorizontalGuide();
    fireEvent.pointerDown(screen.getByTestId("canvas-guide"), { button: 0, pointerId: 1, clientX: 300, clientY: 180 });
    fireEvent.pointerMove(screen.getByTestId("canvas-guide-drag-mask"), { pointerId: 1, clientX: 300, clientY: 230 });
    fireEvent(window, new Event("blur"));
    expect(screen.queryByTestId("canvas-guide-drag-mask")).not.toBeInTheDocument();
    expect(screen.getByTestId("canvas-guide")).toHaveAttribute("data-position", "200");
    fireEvent.pointerDown(screen.getByTestId("canvas-guide"), { button: 0, pointerId: 1, clientX: 300, clientY: 180 });
    fireEvent.pointerMove(screen.getByTestId("canvas-guide-drag-mask"), { pointerId: 1, clientX: 300, clientY: 230 });
    fireEvent(screen.getByTestId("canvas-guide"), new TestPointerEvent("lostpointercapture", { bubbles: true, pointerId: 1 }));
    expect(screen.queryByTestId("canvas-guide-drag-mask")).not.toBeInTheDocument();
    expect(screen.getByTestId("canvas-guide")).toHaveAttribute("data-position", "200");
  });

  it("浏览器拒绝指针捕获时仍能通过遮罩拖出参考线", (): void => {
    render(<CanvasRulers {...props} />);
    Object.defineProperty(screen.getByTestId("canvas-ruler-horizontal"), "setPointerCapture", { value: (): never => { throw new Error("指针捕获不可用"); } });
    expect(createHorizontalGuide).not.toThrow();
    expect(screen.getByTestId("canvas-guide")).toHaveAttribute("data-position", "200");
    expect(screen.queryByTestId("canvas-guide-drag-mask")).not.toBeInTheDocument();
  });

  it("单击参考线热区边缘保持原坐标，重拖保留抓取偏移", (): void => {
    render(<CanvasRulers {...props} />);
    createHorizontalGuide();
    fireEvent.pointerDown(screen.getByTestId("canvas-guide"), { button: 0, pointerId: 1, clientX: 300, clientY: 184 });
    fireEvent.pointerUp(screen.getByTestId("canvas-guide-drag-mask"), { pointerId: 1, clientX: 300, clientY: 184 });
    expect(screen.getByTestId("canvas-guide")).toHaveAttribute("data-position", "200");
    fireEvent.pointerDown(screen.getByTestId("canvas-guide"), { button: 0, pointerId: 1, clientX: 300, clientY: 184 });
    fireEvent.pointerMove(screen.getByTestId("canvas-guide-drag-mask"), { pointerId: 1, clientX: 300, clientY: 234 });
    fireEvent.pointerUp(screen.getByTestId("canvas-guide-drag-mask"), { pointerId: 1, clientX: 300, clientY: 234 });
    expect(screen.getByTestId("canvas-guide")).toHaveAttribute("data-position", "300");
    fireEvent.pointerDown(screen.getByTestId("canvas-guide"), { button: 0, pointerId: 1, clientX: 300, clientY: 234 });
    fireEvent.pointerUp(screen.getByTestId("canvas-guide-drag-mask"), { pointerId: 1, clientX: 300, clientY: props.originY });
    expect(screen.queryByTestId("canvas-guide")).not.toBeInTheDocument();
    expect(loadCanvasGuides(localStorage, props.projectId, props.pageId)).toEqual([]);
  });

  it("保留亚像素抓取偏移，仅对最终参考线坐标取整", (): void => {
    render(<CanvasRulers {...props} />);
    createHorizontalGuide();
    fireEvent.pointerDown(screen.getByTestId("canvas-guide"), { button: 0, pointerId: 1, clientX: 300, clientY: 180.25 });
    fireEvent.pointerUp(screen.getByTestId("canvas-guide-drag-mask"), { pointerId: 1, clientX: 300, clientY: 230 });
    expect(screen.getByTestId("canvas-guide")).toHaveAttribute("data-position", "300");
  });

  it("快速连续指针事件在 React 尚未更新界面时仍能完成参考线创建", (): void => {
    render(<CanvasRulers {...props} />);
    const ruler = screen.getByTestId("canvas-ruler-horizontal");
    act((): void => {
      fireEvent.pointerDown(ruler, { button: 0, pointerId: 1, clientX: 300, clientY: 12 });
      fireEvent.pointerMove(ruler, { pointerId: 1, clientX: 300, clientY: 180 });
      fireEvent.pointerUp(ruler, { pointerId: 1, clientX: 300, clientY: 180 });
    });
    expect(screen.getByTestId("canvas-guide")).toHaveAttribute("data-position", "200");
    expect(screen.queryByTestId("canvas-guide-drag-mask")).not.toBeInTheDocument();
    expect(loadCanvasGuides(localStorage, props.projectId, props.pageId)).toHaveLength(1);
  });

  it("另一根指针结束或取消时，不打断当前参考线拖动", (): void => {
    render(<CanvasRulers {...props} />);
    const ruler = screen.getByTestId("canvas-ruler-horizontal");
    fireEvent.pointerDown(ruler, { button: 0, pointerId: 1, clientX: 300, clientY: 12 });
    fireEvent.pointerCancel(ruler, { pointerId: 2 });
    fireEvent.pointerUp(window, { pointerId: 2 });
    expect(screen.queryByTestId("canvas-guide-drag-mask")).not.toBeNull();
    fireEvent.pointerUp(ruler, { pointerId: 1, clientX: 300, clientY: 180 });
    expect(screen.getByTestId("canvas-guide")).toHaveAttribute("data-position", "200");
  });
});
