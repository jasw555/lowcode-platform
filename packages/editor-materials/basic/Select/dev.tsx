import { Select, type SelectVisualProps } from "@low-code/materials";
import { FreeCanvasNode } from "../../canvas/FreeCanvasNode";

export type SelectDevProps = SelectVisualProps;

export function SelectDev(props: SelectDevProps): React.JSX.Element {
  return (
    <FreeCanvasNode>
      <Select {...props} />
    </FreeCanvasNode>
  );
}
