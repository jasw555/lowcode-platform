import { createEditorStore, EditorProvider } from "@low-code/editor-engine";
import { materialMetaRegistry } from "@low-code/materials";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { EditorStateBridge } from "../components/EditorStateBridge";
import { createNestedPage } from "./testPages";

const { publish } = vi.hoisted(() => ({ publish: vi.fn() }));
vi.mock("../hooks/useEditorStore", () => ({
  useEditorStore: (selector: (state: { setDerivedPage: typeof publish }) => unknown): unknown =>
    selector({ setDerivedPage: publish }),
}));
afterEach(() => { cleanup(); publish.mockClear(); });

describe("页面文档同步桥", () => {
  it("打开和选中节点时保留原稿，修改属性后发布一次", () => {
    const store = createEditorStore(createNestedPage(), materialMetaRegistry);
    render(<EditorProvider store={store}><EditorStateBridge /></EditorProvider>);
    expect(publish).not.toHaveBeenCalled();
    act(() => store.selectNode("text-1"));
    expect(publish).not.toHaveBeenCalled();
    act(() => store.setProps("text-1", (props) => { props.text = "实际编辑"; }));
    expect(publish).toHaveBeenCalledOnce();
    expect(publish).toHaveBeenCalledWith(store.getSnapshot().page);
  });

  it("切页卸载后停止发布旧会话变更", () => {
    const store = createEditorStore(createNestedPage(), materialMetaRegistry);
    const view = render(<EditorProvider store={store}><EditorStateBridge /></EditorProvider>);
    view.unmount();
    publish.mockClear();
    store.setProps("text-1", (props) => { props.text = "卸载后的变更"; });
    expect(publish).not.toHaveBeenCalled();
  });
});
