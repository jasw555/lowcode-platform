import {
  Image,
  type ImageVisualProps,
} from "@low-code/materials";
import { FreeCanvasNode } from "../../canvas/FreeCanvasNode";

export type ImageDevProps = ImageVisualProps;

export function ImageDev(props: ImageDevProps): React.JSX.Element {
  return (
    <FreeCanvasNode>
      <Image {...props} />
    </FreeCanvasNode>
  );
}
