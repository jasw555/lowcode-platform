import { Select } from "antd";
import type { JsonPrimitive } from "@low-code/core";
import type { SetterControlProps } from "./types";

interface SelectOption {
  readonly label: string;
  readonly value: JsonPrimitive;
}

interface EncodedSelectOption {
  readonly label: string;
  readonly value: string;
  readonly materialValue: JsonPrimitive;
}

function getOptions(config: SetterControlProps["config"]): readonly SelectOption[] {
  return "options" in config && config.options ? config.options : [];
}

// UI 使用当前配置的索引作选项值，避免 0/false/null 与同名字符串发生类型混淆。
function encodeOptions(options: readonly SelectOption[]): readonly EncodedSelectOption[] {
  return options.map((option, index) => ({
    label: option.label,
    value: String(index),
    materialValue: option.value,
  }));
}

/** 根据 Meta 枚举展示选项，回传原始 JSON 基础值，不把 AntD 索引写入物料属性。 */
export function SelectSetter({
  config,
  value,
  onChange,
  disabled,
}: SetterControlProps): React.JSX.Element {
  const options = encodeOptions(getOptions(config));
  const selectedOption = options.find((option) => Object.is(option.materialValue, value));

  return (
    <Select<string>
      {...(disabled === undefined ? {} : { disabled })}
      options={options.map(({ label, value: optionValue }) => ({
        label,
        value: optionValue,
      }))}
      {...(selectedOption ? { value: selectedOption.value } : {})}
      onChange={(optionValue) => {
        const option = options.find((candidate) => candidate.value === optionValue);
        if (option) {
          onChange(option.materialValue);
        }
      }}
    />
  );
}
