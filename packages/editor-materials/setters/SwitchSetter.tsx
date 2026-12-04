import { Switch } from "antd";
import type { SetterControlProps } from "./types";

/** 只接受和回传布尔值，不将字符串 "false" 等配置隐式解释为开启状态。 */
export function SwitchSetter({
  value,
  onChange,
  disabled,
}: SetterControlProps): React.JSX.Element {
  return (
    <Switch
      checked={typeof value === "boolean" ? value : false}
      {...(disabled === undefined ? {} : { disabled })}
      onChange={(checked) => onChange(checked)}
    />
  );
}
