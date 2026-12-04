import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CanvasDragGuides } from "../components/CanvasDragGuides";
import { CanvasDragPreviewContext } from "../hooks/canvasDragPreviewContext";

afterEach(cleanup);

describe("组件拖动标尺投影", (): void => {
  it("缩放和平移后边界投影使用屏幕坐标，标签保留画布坐标，结束立即隐藏", (): void => {
    const guides = <CanvasDragGuides zoom={0.5} originX={-20} originY={30} viewportWidth={800} viewportHeight={600} />;
    const view = render(<CanvasDragPreviewContext.Provider value={{ nodeId: "nested", x: 200, y: 180, width: 120, height: 40 }}>{guides}</CanvasDragPreviewContext.Provider>);
    const x = view.container.querySelectorAll('line[data-axis="x"]');
    const y = view.container.querySelectorAll('line[data-axis="y"]');
    expect(x[0]).toHaveAttribute("x1", "80");
    expect(x[1]).toHaveAttribute("x1", "140");
    expect(x[0]).toHaveAttribute("y1", "24");
    expect(y[0]).toHaveAttribute("y1", "120");
    expect(y[1]).toHaveAttribute("y1", "140");
    expect(y[0]).toHaveAttribute("x1", "24");
    expect(screen.getByTestId("canvas-drag-x")).toHaveTextContent("200 px");
    expect(screen.getByTestId("canvas-drag-y")).toHaveTextContent("180 px");
    view.rerender(<CanvasDragPreviewContext.Provider value={null}>{guides}</CanvasDragPreviewContext.Provider>);
    expect(screen.queryByTestId("canvas-drag-guides")).not.toBeInTheDocument();
  });
});
