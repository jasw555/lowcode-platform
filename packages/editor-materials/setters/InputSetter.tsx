import { Input } from "antd";
import type { SetterControlProps } from "./types";

/** 字符串字段保留清空输入，是否合法由外层 Meta 校验，避免设置器自行修改业务含义。 */
export function InputSetter({
  config,
  value,
  onChange,
  disabled,
}: SetterControlProps): React.JSX.Element {
  const placeholder = "placeholder" in config ? config.placeholder : undefined;

  return (
    <Input
      allowClear
      {...(disabled === undefined ? {} : { disabled })}
      {...(placeholder === undefined ? {} : { placeholder })}
      value={typeof value === "string" ? value : ""}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
