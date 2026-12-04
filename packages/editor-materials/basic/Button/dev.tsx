import {
  Button,
  type ButtonVisualProps,
} from "@low-code/materials";
import { FreeCanvasNode } from "../../canvas/FreeCanvasNode";

export type ButtonDevProps = ButtonVisualProps;

export function ButtonDev(props: ButtonDevProps): React.JSX.Element {
  return (
    <FreeCanvasNode>
      <Button {...props} />
    </FreeCanvasNode>
  );
}
