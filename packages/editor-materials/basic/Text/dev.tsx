import {
  Text,
  type TextVisualProps,
} from "@low-code/materials";
import { FreeCanvasNode } from "../../canvas/FreeCanvasNode";

export type TextDevProps = TextVisualProps;

export function TextDev(props: TextDevProps): React.JSX.Element {
  return (
    <FreeCanvasNode>
      <Text {...props} />
    </FreeCanvasNode>
  );
}
