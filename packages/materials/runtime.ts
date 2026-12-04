import { defineMaterialMetaRegistry, type MaterialMeta } from "@low-code/core";

import { buttonMeta } from "./basic/Button/meta";
import { Button } from "./basic/Button/prod";
import { containerMeta } from "./basic/Container/meta";
import { Container } from "./basic/Container/prod";
import { imageMeta } from "./basic/Image/meta";
import { Image } from "./basic/Image/prod";
import { textMeta } from "./basic/Text/meta";
import { Text } from "./basic/Text/prod";
import { inputMeta } from "./basic/Input/meta";
import { Input } from "./basic/Input/prod";
import { textAreaMeta } from "./basic/TextArea/meta";
import { TextArea } from "./basic/TextArea/prod";
import { numberInputMeta } from "./basic/NumberInput/meta";
import { NumberInput } from "./basic/NumberInput/prod";
import { selectMeta } from "./basic/Select/meta";
import { Select } from "./basic/Select/prod";
import { checkboxMeta } from "./basic/Checkbox/meta";
import { Checkbox } from "./basic/Checkbox/prod";
import { switchMeta } from "./basic/Switch/meta";
import { Switch } from "./basic/Switch/prod";
import { datePickerMeta } from "./basic/DatePicker/meta";
import { DatePicker } from "./basic/DatePicker/prod";
import { cardMeta } from "./basic/Card/meta";
import { Card } from "./basic/Card/prod";
import { dividerMeta } from "./basic/Divider/meta";
import { Divider } from "./basic/Divider/prod";
import { tagMeta } from "./basic/Tag/meta";
import { Tag } from "./basic/Tag/prod";
import { alertMeta } from "./basic/Alert/meta";
import { Alert } from "./basic/Alert/prod";
import { progressMeta } from "./basic/Progress/meta";
import { Progress } from "./basic/Progress/prod";
import { statisticMeta } from "./basic/Statistic/meta";
import { Statistic } from "./basic/Statistic/prod";
import { tableMeta } from "./basic/Table/meta";
import { Table } from "./basic/Table/prod";

import { barChartMeta } from "./basic/BarChart/meta";
import { BarChart } from "./basic/BarChart/prod";
import { lineChartMeta } from "./basic/LineChart/meta";
import { LineChart } from "./basic/LineChart/prod";
import { pieChartMeta } from "./basic/PieChart/meta";
import { PieChart } from "./basic/PieChart/prod";

/** 生产组件保持与 Meta 同名，避免预览可用而源码导出缺少物料。 */
export const prodRegistry = {
  Button,
  Container,
  Image,
  Text,
  Input,
  TextArea,
  NumberInput,
  Select,
  Checkbox,
  Switch,
  DatePicker,
  Card,
  Divider,
  Tag,
  Alert,
  Progress,
  Statistic,
  Table,
  BarChart,
  LineChart,
  PieChart,
} as const;

/** 注册时集中验证默认属性、嵌套关系及导出声明，尽早暴露物料契约不一致。 */
export const materialMetaRegistry = defineMaterialMetaRegistry({
  Button: buttonMeta,
  Container: containerMeta,
  Image: imageMeta,
  Text: textMeta,
  Input: inputMeta,
  TextArea: textAreaMeta,
  NumberInput: numberInputMeta,
  Select: selectMeta,
  Checkbox: checkboxMeta,
  Switch: switchMeta,
  DatePicker: datePickerMeta,
  Card: cardMeta,
  Divider: dividerMeta,
  Tag: tagMeta,
  Alert: alertMeta,
  Progress: progressMeta,
  Statistic: statisticMeta,
  Table: tableMeta,
  BarChart: barChartMeta,
  LineChart: lineChartMeta,
  PieChart: pieChartMeta,
} as const);

export type MaterialComponentName = keyof typeof materialMetaRegistry;

/** 仅接受注册表自有名称，拒绝 constructor 等继承属性被误识别为物料。 */
export function isMaterialComponentName(value: string): value is MaterialComponentName {
  return Object.hasOwn(materialMetaRegistry, value);
}

export function getMaterialMeta(value: string): MaterialMeta | undefined {
  return isMaterialComponentName(value) ? materialMetaRegistry[value] : undefined;
}
