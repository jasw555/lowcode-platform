import { Divider, type DividerVisualProps } from "@low-code/materials";
import { FreeCanvasNode } from "../../canvas/FreeCanvasNode";

export type DividerDevProps = DividerVisualProps;

export function DividerDev(props: DividerDevProps): React.JSX.Element {
  return <FreeCanvasNode><Divider {...props} /></FreeCanvasNode>;
}

