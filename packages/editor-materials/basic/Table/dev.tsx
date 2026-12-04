import { Table, type TableVisualProps } from "@low-code/materials";
import { FreeCanvasNode } from "../../canvas/FreeCanvasNode";

export type TableDevProps = TableVisualProps;

export function TableDev(props: TableDevProps): React.JSX.Element {
  return <FreeCanvasNode><Table {...props} /></FreeCanvasNode>;
}

