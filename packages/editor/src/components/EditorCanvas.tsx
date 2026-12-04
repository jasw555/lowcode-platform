import {
  EDITOR_ROOT_NODE_ID,
  EditorNodeProvider,
  useEditorNode,
} from "@low-code/editor-engine";
import { materialDefinitions } from "@low-code/editor-materials";
import { memo, type ReactNode } from "react";

import { CanvasRoot } from "./CanvasRoot";

/**
 * 按当前节点的 childIds 递归创建节点上下文，让每个编辑态物料订阅自己的快照。
 * ROOT 只是编辑内核的虚拟根，由 CanvasRoot 承接 DOM 与投放；它不会作为物料导出。
 */
function EditorNodeContent(): ReactNode {
  const node = useEditorNode();
  const children = node.childIds.map((id) => <EditorNode key={id} id={id} />);
  if (node.id === EDITOR_ROOT_NODE_ID) {
    return <CanvasRoot>{children}</CanvasRoot>;
  }
  const definition = materialDefinitions.find(
    ({ meta }) => meta.componentName === node.componentName,
  );
  if (definition === undefined) {
    throw new Error(`未注册编辑态物料 ${node.componentName}`);
  }
  return definition.renderEditor(node.props, children);
}

export interface EditorNodeProps {
  readonly id: string;
}

const EditorNode = memo(function EditorNode({ id }: EditorNodeProps): ReactNode {
  return (
    <EditorNodeProvider id={id}>
      <EditorNodeContent />
    </EditorNodeProvider>
  );
});

export function EditorCanvas(): ReactNode {
  return <EditorNode id={EDITOR_ROOT_NODE_ID} />;
}
