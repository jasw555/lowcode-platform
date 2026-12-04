import { Checkbox, type CheckboxVisualProps } from "@low-code/materials";
import { FreeCanvasNode } from "../../canvas/FreeCanvasNode";

export type CheckboxDevProps = CheckboxVisualProps;

export function CheckboxDev(props: CheckboxDevProps): React.JSX.Element {
  return (
    <FreeCanvasNode>
      <Checkbox {...props} />
    </FreeCanvasNode>
  );
}
