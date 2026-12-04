import { ColorPicker, Flex, Input } from "antd";
import type { SetterControlProps } from "./types";

const FALLBACK_COLOR = "#000000";

function normalizeHex(value: string): string {
  return value.toUpperCase();
}

/** 选色器回传大写 HEX；手动输入保留原文，由外层管理未通过颜色校验的草稿。 */
export function ColorSetter({
  value,
  onChange,
  disabled,
}: SetterControlProps): React.JSX.Element {
  const color = typeof value === "string" ? value : FALLBACK_COLOR;

  return (
    <Flex gap={8}>
      <ColorPicker
        {...(disabled === undefined ? {} : { disabled })}
        value={color}
        onChange={(nextColor) => onChange(normalizeHex(nextColor.toHexString()))}
      />
      <Input
        {...(disabled === undefined ? {} : { disabled })}
        value={color}
        onChange={(event) => onChange(event.target.value)}
      />
    </Flex>
  );
}
