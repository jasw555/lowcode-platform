import { useEditorNode } from "@low-code/editor-engine";
import { Card, type CardVisualProps } from "@low-code/materials";
import type { ReactNode } from "react";
import { FreeCanvasNode } from "../../canvas/FreeCanvasNode";
import { useMaterialDropZone } from "../../canvas/freeCanvasContext";

export interface CardDevProps extends CardVisualProps {
  readonly children?: ReactNode;
}

export function CardDev({ children, ...props }: CardDevProps): React.JSX.Element {
  const { id } = useEditorNode();
  const attachDropZone = useMaterialDropZone(id);
  return (
    <FreeCanvasNode>
      <Card ref={attachDropZone} {...props}>{children}</Card>
    </FreeCanvasNode>
  );
}

