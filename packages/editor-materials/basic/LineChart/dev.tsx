import { LineChart, type LineChartVisualProps } from "@low-code/materials";
import { FreeCanvasNode } from "../../canvas/FreeCanvasNode";

export type LineChartDevProps = LineChartVisualProps;

export function LineChartDev(props: LineChartDevProps): React.JSX.Element {
  return <FreeCanvasNode><LineChart {...props} /></FreeCanvasNode>;
}
