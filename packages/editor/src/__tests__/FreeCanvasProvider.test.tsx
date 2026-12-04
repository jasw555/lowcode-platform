import { useContext } from "react";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createEditorStore, EditorProvider } from "@low-code/editor-engine";
import { materialMetaRegistry } from "@low-code/materials";
import { FreeCanvasControllerContext, type MaterialDropRequest } from "../../../editor-materials/canvas/freeCanvasTypes";
import { FreeCanvasProvider } from "../components/FreeCanvasProvider";
import { createNestedPage } from "./testPages";

function DropTrigger({ request }: { readonly request: MaterialDropRequest }): React.JSX.Element {
  const controller = useContext(FreeCanvasControllerContext);
  return <button type="button" onClick={(): void => controller?.dropMaterial(request)}>放置物料</button>;
}

afterEach(cleanup);

describe("物料投放边界", (): void => {
  it.each([
    { availableWidth: undefined, availableHeight: undefined, x: 240, y: 320 },
    { availableWidth: 278, availableHeight: 158, x: 38, y: 118 },
    { availableWidth: 1200, availableHeight: 900, x: 240, y: 320 },
  ])("兼容无 DOM 调用并取实际内容区与 DSL 的交集：%j", (scenario): void => {
    const store = createEditorStore(createNestedPage(), materialMetaRegistry);
    const request: MaterialDropRequest = {
      componentName: "Input", parentId: "container-1", x: 999, y: 999,
      ...(scenario.availableWidth === undefined ? {} : { availableWidth: scenario.availableWidth }),
      ...(scenario.availableHeight === undefined ? {} : { availableHeight: scenario.availableHeight }),
    };
    const view = render(<EditorProvider store={store}><FreeCanvasProvider><DropTrigger request={request} /></FreeCanvasProvider></EditorProvider>);
    fireEvent.click(view.getByRole("button", { name: "放置物料" }));
    const inserted = Array.from(store.getSnapshot().nodes.values()).find((node): boolean => node.componentName === "Input");
    expect(inserted?.layout).toMatchObject({ x: scenario.x, y: scenario.y, width: 240, height: 40 });
  });
});
