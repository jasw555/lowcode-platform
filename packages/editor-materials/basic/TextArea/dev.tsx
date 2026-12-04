import { TextArea, type TextAreaVisualProps } from "@low-code/materials";
import { FreeCanvasNode } from "../../canvas/FreeCanvasNode";

export type TextAreaDevProps = TextAreaVisualProps;

export function TextAreaDev(props: TextAreaDevProps): React.JSX.Element {
  return (
    <FreeCanvasNode>
      <TextArea {...props} />
    </FreeCanvasNode>
  );
}
