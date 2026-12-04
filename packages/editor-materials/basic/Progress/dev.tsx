import { Progress, type ProgressVisualProps } from "@low-code/materials";
import { FreeCanvasNode } from "../../canvas/FreeCanvasNode";

export type ProgressDevProps = ProgressVisualProps;

export function ProgressDev(props: ProgressDevProps): React.JSX.Element {
  return <FreeCanvasNode><Progress {...props} /></FreeCanvasNode>;
}

