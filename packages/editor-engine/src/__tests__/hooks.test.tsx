import { act, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

import { createEditorStore, EditorNodeProvider, EditorProvider, useEditorNode, useEditorSnapshot } from "../index";
import { createPage, registry } from "./fixtures";

describe("编辑器 React 订阅", (): void => {
  it("节点只订阅自身数据，删除前后的生命周期能够正常读取", (): void => {
    const renderNode = vi.fn();
    const store = createEditorStore(createPage(), registry);
    function NodeView(): ReactElement {
      const node = useEditorNode();
      renderNode(node.id);
      return <span>{String(node.props.text)}</span>;
    }
    function Tree(): ReactElement {
      const snapshot = useEditorSnapshot();
      return <>{snapshot.nodes.has("button-a") && <EditorNodeProvider id="button-a"><NodeView /></EditorNodeProvider>}</>;
    }
    const view = render(<EditorProvider store={store}><EditorNodeProvider id="button-a"><NodeView /></EditorNodeProvider></EditorProvider>);
    expect(renderNode).toHaveBeenCalledTimes(1);
    act((): void => { store.selectNode("button-b"); });
    act((): void => { store.setProps("button-b", (draft: Record<string, unknown>): void => { draft.text = "别的节点"; }); });
    expect(renderNode).toHaveBeenCalledTimes(1);
    act((): void => { store.setProps("button-a", (draft: Record<string, unknown>): void => { draft.text = "当前节点"; }); });
    expect(screen.getByText("当前节点")).toBeTruthy();
    expect(renderNode).toHaveBeenCalledTimes(2);
    act((): void => { store.deleteNode("button-a"); });
    expect(screen.getByText("button-a")).toBeTruthy();
    view.unmount();
    act((): void => { store.undo(); });
    render(<EditorProvider store={store}><Tree /></EditorProvider>);
    act((): void => { store.deleteNode("button-a"); });
    expect(screen.queryByText("当前节点")).toBeNull();
  });
});
