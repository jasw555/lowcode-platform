import { Input, type InputVisualProps } from "@low-code/materials";
import { FreeCanvasNode } from "../../canvas/FreeCanvasNode";

export type InputDevProps = InputVisualProps;

export function InputDev(props: InputDevProps): React.JSX.Element {
  return (
    <FreeCanvasNode>
      <Input {...props} />
    </FreeCanvasNode>
  );
}
