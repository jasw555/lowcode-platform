import { useEditorNode } from "@low-code/editor-engine";
import {
  Container,
  type ContainerVisualProps,
} from "@low-code/materials";
import type { ReactNode } from "react";
import { FreeCanvasNode } from "../../canvas/FreeCanvasNode";
import { useMaterialDropZone } from "../../canvas/freeCanvasContext";

export interface ContainerDevProps extends ContainerVisualProps {
  readonly children?: ReactNode;
}

export function ContainerDev({
  children,
  ...props
}: ContainerDevProps): React.JSX.Element {
  const { id } = useEditorNode();
  const attachDropZone = useMaterialDropZone(id);

  return (
    <FreeCanvasNode>
      <Container ref={attachDropZone} {...props}>
        {children}
      </Container>
    </FreeCanvasNode>
  );
}
