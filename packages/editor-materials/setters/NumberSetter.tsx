import { InputNumber } from "antd";
import type { SetterControlProps } from "./types";

/** 读取 Meta 范围和步长，仅回传有限数值；清空过程不将 null 写入数字属性。 */
export function NumberSetter({
  config,
  value,
  onChange,
  disabled,
}: SetterControlProps): React.JSX.Element {
  return (
    <InputNumber
      {...(disabled === undefined ? {} : { disabled })}
      {...("max" in config && config.max !== undefined ? { max: config.max } : {})}
      {...("min" in config && config.min !== undefined ? { min: config.min } : {})}
      {...("step" in config && config.step !== undefined ? { step: config.step } : {})}
      style={{ width: "100%" }}
      value={typeof value === "number" && Number.isFinite(value) ? value : null}
      onChange={(nextValue) => {
        if (typeof nextValue === "number" && Number.isFinite(nextValue)) {
          onChange(nextValue);
        }
      }}
    />
  );
}
