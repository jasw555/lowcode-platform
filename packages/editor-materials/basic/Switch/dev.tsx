import { Switch, type SwitchVisualProps } from "@low-code/materials";
import { FreeCanvasNode } from "../../canvas/FreeCanvasNode";

export type SwitchDevProps = SwitchVisualProps;

export function SwitchDev(props: SwitchDevProps): React.JSX.Element {
  return (
    <FreeCanvasNode>
      <Switch {...props} />
    </FreeCanvasNode>
  );
}
