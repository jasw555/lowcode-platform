import { PieChart, type PieChartVisualProps } from "@low-code/materials";
import { FreeCanvasNode } from "../../canvas/FreeCanvasNode";

export type PieChartDevProps = PieChartVisualProps;

export function PieChartDev(props: PieChartDevProps): React.JSX.Element {
  return <FreeCanvasNode><PieChart {...props} /></FreeCanvasNode>;
}
