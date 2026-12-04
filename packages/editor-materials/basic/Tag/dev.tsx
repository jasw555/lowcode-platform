import { Tag, type TagVisualProps } from "@low-code/materials";
import { FreeCanvasNode } from "../../canvas/FreeCanvasNode";

export type TagDevProps = TagVisualProps;

export function TagDev(props: TagDevProps): React.JSX.Element {
  return <FreeCanvasNode><Tag {...props} /></FreeCanvasNode>;
}

