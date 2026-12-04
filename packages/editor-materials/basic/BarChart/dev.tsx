import { BarChart, type BarChartVisualProps } from "@low-code/materials";
import { FreeCanvasNode } from "../../canvas/FreeCanvasNode";

export type BarChartDevProps = BarChartVisualProps;

export function BarChartDev(props: BarChartDevProps): React.JSX.Element {
  return <FreeCanvasNode><BarChart {...props} /></FreeCanvasNode>;
}
