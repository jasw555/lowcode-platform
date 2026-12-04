import {
  Button, buttonMeta, buttonPropsSchema,
  Container, containerMeta, containerPropsSchema,
  Image, imageMeta, imagePropsSchema,
  Text, textMeta, textPropsSchema,
  Input, inputMeta, inputPropsSchema,
  TextArea, textAreaMeta, textAreaPropsSchema,
  NumberInput, numberInputMeta, numberInputPropsSchema,
  Select, selectMeta, selectPropsSchema,
  Checkbox, checkboxMeta, checkboxPropsSchema,
  Switch, switchMeta, switchPropsSchema,
  DatePicker, datePickerMeta, datePickerPropsSchema,
  Card, cardMeta, cardPropsSchema,
  Divider, dividerMeta, dividerPropsSchema,
  Tag, tagMeta, tagPropsSchema,
  Alert, alertMeta, alertPropsSchema,
  Progress, progressMeta, progressPropsSchema,
  Statistic, statisticMeta, statisticPropsSchema,
  Table, tableMeta, tablePropsSchema,
  BarChart, barChartMeta, barChartPropsSchema,
  LineChart, lineChartMeta, lineChartPropsSchema,
  PieChart, pieChartMeta, pieChartPropsSchema,
  materialMetaRegistry, prodRegistry, type MaterialComponentName,
} from "@low-code/materials";
import { createElement, type ReactElement, type ReactNode } from "react";
import { ButtonDev } from "./basic/Button/dev";
import { ContainerDev } from "./basic/Container/dev";
import { ImageDev } from "./basic/Image/dev";
import { TextDev } from "./basic/Text/dev";
import { InputDev } from "./basic/Input/dev";
import { TextAreaDev } from "./basic/TextArea/dev";
import { NumberInputDev } from "./basic/NumberInput/dev";
import { SelectDev } from "./basic/Select/dev";
import { CheckboxDev } from "./basic/Checkbox/dev";
import { SwitchDev } from "./basic/Switch/dev";
import { DatePickerDev } from "./basic/DatePicker/dev";
import { CardDev } from "./basic/Card/dev";
import { DividerDev } from "./basic/Divider/dev";
import { TagDev } from "./basic/Tag/dev";
import { AlertDev } from "./basic/Alert/dev";
import { ProgressDev } from "./basic/Progress/dev";
import { StatisticDev } from "./basic/Statistic/dev";
import { TableDev } from "./basic/Table/dev";

import { BarChartDev } from "./basic/BarChart/dev";
import { LineChartDev } from "./basic/LineChart/dev";
import { PieChartDev } from "./basic/PieChart/dev";

export { materialMetaRegistry, prodRegistry };
export type { MaterialComponentName };

export const devResolver = {
  Button: ButtonDev,
  Container: ContainerDev,
  Image: ImageDev,
  Text: TextDev,
  Input: InputDev,
  TextArea: TextAreaDev,
  NumberInput: NumberInputDev,
  Select: SelectDev,
  Checkbox: CheckboxDev,
  Switch: SwitchDev,
  DatePicker: DatePickerDev,
  Card: CardDev,
  Divider: DividerDev,
  Tag: TagDev,
  Alert: AlertDev,
  Progress: ProgressDev,
  Statistic: StatisticDev,
  Table: TableDev,
  BarChart: BarChartDev,
  LineChart: LineChartDev,
  PieChart: PieChartDev,
} as const;

export const materialDefinitions = [
  {
    meta: buttonMeta,
    dev: ButtonDev,
    prod: Button,
    renderEditor: (props: Readonly<Record<string, unknown>>, children: ReactNode): ReactElement => {
      void children;
      return createElement(ButtonDev, buttonPropsSchema.parse(props));
    },
  },
  {
    meta: containerMeta,
    dev: ContainerDev,
    prod: Container,
    renderEditor: (props: Readonly<Record<string, unknown>>, children: ReactNode): ReactElement =>
      createElement(ContainerDev, containerPropsSchema.parse(props), children),
  },
  {
    meta: imageMeta,
    dev: ImageDev,
    prod: Image,
    renderEditor: (props: Readonly<Record<string, unknown>>, children: ReactNode): ReactElement => {
      void children;
      return createElement(ImageDev, imagePropsSchema.parse(props));
    },
  },
  {
    meta: textMeta,
    dev: TextDev,
    prod: Text,
    renderEditor: (props: Readonly<Record<string, unknown>>, children: ReactNode): ReactElement => {
      void children;
      return createElement(TextDev, textPropsSchema.parse(props));
    },
  },
  {
    meta: inputMeta,
    dev: InputDev,
    prod: Input,
    renderEditor: (props: Readonly<Record<string, unknown>>, children: ReactNode): ReactElement => {
      void children;
      return createElement(InputDev, inputPropsSchema.parse(props));
    },
  },
  {
    meta: textAreaMeta,
    dev: TextAreaDev,
    prod: TextArea,
    renderEditor: (props: Readonly<Record<string, unknown>>, children: ReactNode): ReactElement => {
      void children;
      return createElement(TextAreaDev, textAreaPropsSchema.parse(props));
    },
  },
  {
    meta: numberInputMeta,
    dev: NumberInputDev,
    prod: NumberInput,
    renderEditor: (props: Readonly<Record<string, unknown>>, children: ReactNode): ReactElement => {
      void children;
      return createElement(NumberInputDev, numberInputPropsSchema.parse(props));
    },
  },
  {
    meta: selectMeta,
    dev: SelectDev,
    prod: Select,
    renderEditor: (props: Readonly<Record<string, unknown>>, children: ReactNode): ReactElement => {
      void children;
      return createElement(SelectDev, selectPropsSchema.parse(props));
    },
  },
  {
    meta: checkboxMeta,
    dev: CheckboxDev,
    prod: Checkbox,
    renderEditor: (props: Readonly<Record<string, unknown>>, children: ReactNode): ReactElement => {
      void children;
      return createElement(CheckboxDev, checkboxPropsSchema.parse(props));
    },
  },
  {
    meta: switchMeta,
    dev: SwitchDev,
    prod: Switch,
    renderEditor: (props: Readonly<Record<string, unknown>>, children: ReactNode): ReactElement => {
      void children;
      return createElement(SwitchDev, switchPropsSchema.parse(props));
    },
  },
  {
    meta: datePickerMeta,
    dev: DatePickerDev,
    prod: DatePicker,
    renderEditor: (props: Readonly<Record<string, unknown>>, children: ReactNode): ReactElement => {
      void children;
      return createElement(DatePickerDev, datePickerPropsSchema.parse(props));
    },
  },
  {
    meta: cardMeta,
    dev: CardDev,
    prod: Card,
    renderEditor: (props: Readonly<Record<string, unknown>>, children: ReactNode): ReactElement =>
      createElement(CardDev, cardPropsSchema.parse(props), children),
  },
  {
    meta: dividerMeta,
    dev: DividerDev,
    prod: Divider,
    renderEditor: (props: Readonly<Record<string, unknown>>, children: ReactNode): ReactElement => {
      void children;
      return createElement(DividerDev, dividerPropsSchema.parse(props));
    },
  },
  {
    meta: tagMeta,
    dev: TagDev,
    prod: Tag,
    renderEditor: (props: Readonly<Record<string, unknown>>, children: ReactNode): ReactElement => {
      void children;
      return createElement(TagDev, tagPropsSchema.parse(props));
    },
  },
  {
    meta: alertMeta,
    dev: AlertDev,
    prod: Alert,
    renderEditor: (props: Readonly<Record<string, unknown>>, children: ReactNode): ReactElement => {
      void children;
      return createElement(AlertDev, alertPropsSchema.parse(props));
    },
  },
  {
    meta: progressMeta,
    dev: ProgressDev,
    prod: Progress,
    renderEditor: (props: Readonly<Record<string, unknown>>, children: ReactNode): ReactElement => {
      void children;
      return createElement(ProgressDev, progressPropsSchema.parse(props));
    },
  },
  {
    meta: statisticMeta,
    dev: StatisticDev,
    prod: Statistic,
    renderEditor: (props: Readonly<Record<string, unknown>>, children: ReactNode): ReactElement => {
      void children;
      return createElement(StatisticDev, statisticPropsSchema.parse(props));
    },
  },
  {
    meta: tableMeta,
    dev: TableDev,
    prod: Table,
    renderEditor: (props: Readonly<Record<string, unknown>>, children: ReactNode): ReactElement => {
      void children;
      return createElement(TableDev, tablePropsSchema.parse(props));
    },
  },
  {
    meta: barChartMeta, dev: BarChartDev, prod: BarChart,
    renderEditor: (props: Readonly<Record<string, unknown>>, children: ReactNode): ReactElement => {
      void children;
      return createElement(BarChartDev, barChartPropsSchema.parse(props));
    },
  },
  {
    meta: lineChartMeta, dev: LineChartDev, prod: LineChart,
    renderEditor: (props: Readonly<Record<string, unknown>>, children: ReactNode): ReactElement => {
      void children;
      return createElement(LineChartDev, lineChartPropsSchema.parse(props));
    },
  },
  {
    meta: pieChartMeta, dev: PieChartDev, prod: PieChart,
    renderEditor: (props: Readonly<Record<string, unknown>>, children: ReactNode): ReactElement => {
      void children;
      return createElement(PieChartDev, pieChartPropsSchema.parse(props));
    },
  },
] as const;

export type MaterialDefinition = (typeof materialDefinitions)[number];
