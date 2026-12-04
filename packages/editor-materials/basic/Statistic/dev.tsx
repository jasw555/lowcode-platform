import { Statistic, type StatisticVisualProps } from "@low-code/materials";
import { FreeCanvasNode } from "../../canvas/FreeCanvasNode";

export type StatisticDevProps = StatisticVisualProps;

export function StatisticDev(props: StatisticDevProps): React.JSX.Element {
  return <FreeCanvasNode><Statistic {...props} /></FreeCanvasNode>;
}

