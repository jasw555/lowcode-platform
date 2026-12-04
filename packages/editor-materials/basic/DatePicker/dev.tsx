import { DatePicker, type DatePickerVisualProps } from "@low-code/materials";
import { FreeCanvasNode } from "../../canvas/FreeCanvasNode";

export type DatePickerDevProps = DatePickerVisualProps;

export function DatePickerDev(props: DatePickerDevProps): React.JSX.Element {
  return (
    <FreeCanvasNode>
      <DatePicker {...props} />
    </FreeCanvasNode>
  );
}
