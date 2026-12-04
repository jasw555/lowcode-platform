import { NumberInput, type NumberInputVisualProps } from "@low-code/materials";
import { FreeCanvasNode } from "../../canvas/FreeCanvasNode";

export type NumberInputDevProps = NumberInputVisualProps;

export function NumberInputDev(props: NumberInputDevProps): React.JSX.Element {
  return (
    <FreeCanvasNode>
      <NumberInput {...props} />
    </FreeCanvasNode>
  );
}
