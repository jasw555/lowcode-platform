import { Alert, type AlertVisualProps } from "@low-code/materials";
import { FreeCanvasNode } from "../../canvas/FreeCanvasNode";

export type AlertDevProps = AlertVisualProps;

export function AlertDev(props: AlertDevProps): React.JSX.Element {
  return <FreeCanvasNode><Alert {...props} /></FreeCanvasNode>;
}

