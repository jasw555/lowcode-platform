import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FreeCanvasControllerProvider } from "../canvas/FreeCanvasControllerProvider";
import { MATERIAL_DRAG_MIME, useMaterialDropZone } from "../canvas/freeCanvasContext";

function DropZone(): React.JSX.Element {
  const attach = useMaterialDropZone("container-1");
  return <div ref={attach} data-testid="drop-zone" />;
}

afterEach(cleanup);

describe("iframe 内物料投放坐标", (): void => {
  it("以未缩放的定位区计算坐标、扣除边框并传递实际可用尺寸", (): void => {
    const dropMaterial = vi.fn();
    const view = render(<FreeCanvasControllerProvider value={{ dropMaterial }}><DropZone /></FreeCanvasControllerProvider>);
    const element = view.getByTestId("drop-zone");
    Object.defineProperties(element, {
      clientWidth: { value: 278 }, clientHeight: { value: 158 },
      clientLeft: { value: 1 }, clientTop: { value: 1 },
      getBoundingClientRect: { value: (): DOMRect => new DOMRect(20, 30, 280, 160) },
    });
    const event = new MouseEvent("drop", { bubbles: true, cancelable: true, clientX: 100, clientY: 110 });
    Object.defineProperty(event, "dataTransfer", { value: {
      types: [MATERIAL_DRAG_MIME],
      getData: (type: string): string => type === MATERIAL_DRAG_MIME ? "Input" : "",
    } });
    fireEvent(element, event);
    expect(dropMaterial).toHaveBeenCalledWith({ componentName: "Input", parentId: "container-1", x: 79, y: 79, availableWidth: 278, availableHeight: 158 });
  });
});
