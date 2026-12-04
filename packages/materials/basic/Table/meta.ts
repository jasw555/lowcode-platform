import type { JsonObject, MaterialMeta } from "@low-code/core";
import { z } from "zod";
import {
  LEAF_NESTING_RULES,
  STANDARD_EDITOR_BEHAVIORS,
  STANDARD_MATERIAL_CAPABILITIES,
} from "../../metaDefaults";
import tableSource from "./prod.tsx?raw";
import type { TableColumn, TableVisualProps } from "./prod";

export interface TableMaterialProps extends JsonObject, TableVisualProps {}

export const tableDefaultProps: TableMaterialProps = {
  title: "数据表格",
  columns: [
    { key: "name", title: "名称" },
    { key: "status", title: "状态" },
    { key: "count", title: "数量" },
  ],
  dataSource: [
    { name: "设备巡检", status: "进行中", count: 12 },
    { name: "库存盘点", status: "已完成", count: 28 },
    { name: "产线排班", status: "待开始", count: 6 },
  ],
  showHeader: true,
  striped: true,
  bordered: false,
  fontSize: 14,
  textColor: "#374151",
  headerBackgroundColor: "#F8FAFC",
  borderColor: "#E5E7EB",
  emptyText: "",
};

// 列 key 同时承担 React 身份与数据寻址，禁止重复或歧义名称，避免列配置与单元格错位。
const columnSchema = z.object({
  key: z.string().min(1).max(100).refine(
    (key: string): boolean => key.trim() === key && !["__proto__", "prototype", "constructor"].includes(key),
    "列标识不能包含首尾空白或使用保留名称",
  ),
  title: z.string().min(1).max(200),
}).strict();

const columnsSchema = z.array(columnSchema).min(1).max(30).refine(
  (columns: TableColumn[]): boolean => new Set(columns.map((column: TableColumn): string => column.key)).size === columns.length,
  "列标识不能重复",
);

// 单元格仅接受可直接展示的基础值；嵌套对象需业务侧先整理为列，避免隐式显示 [object Object]。
const cellSchema = z.union([z.string().max(5000), z.number().finite(), z.boolean(), z.null()]);

export const tablePropsSchema = z.object({
  title: z.string().min(1).max(200),
  columns: columnsSchema,
  dataSource: z.array(z.record(z.string(), cellSchema)).max(1000),
  showHeader: z.boolean(),
  striped: z.boolean(),
  bordered: z.boolean(),
  fontSize: z.number().finite().min(10).max(48),
  textColor: z.string().min(1),
  headerBackgroundColor: z.string().min(1),
  borderColor: z.string().min(1),
  emptyText: z.string().max(200),
}).strict();

export const tableMeta = {
  metaVersion: 2,
  componentName: "Table",
  title: "表格",
  description: "按列展示行数据，支持表头、交替行色和横向滚动。",
  category: "数据展示",
  defaultProps: tableDefaultProps,
  defaultLayout: { width: 520, height: 240 },
  propsSchema: tablePropsSchema,
  propsConfig: [
    { propName: "title", label: "表格名称", setter: "InputSetter" },
    { propName: "columns", label: "列配置", setter: "JsonSetter", placeholder: "[{\"key\":\"name\",\"title\":\"名称\"}]" },
    { propName: "dataSource", label: "表格数据", setter: "JsonSetter", placeholder: "[{\"name\":\"设备巡检\"}]" },
    { propName: "showHeader", label: "显示表头", setter: "SwitchSetter" },
    { propName: "striped", label: "斑马纹", setter: "SwitchSetter" },
    { propName: "bordered", label: "显示边框", setter: "SwitchSetter" },
    { propName: "fontSize", label: "字号", setter: "NumberSetter", min: 10, max: 48, step: 1 },
    { propName: "textColor", label: "文字颜色", setter: "ColorSetter" },
    { propName: "headerBackgroundColor", label: "表头背景色", setter: "ColorSetter" },
    { propName: "borderColor", label: "边框颜色", setter: "ColorSetter" },
    { propName: "emptyText", label: "空数据提示", setter: "InputSetter" },
  ],
  eventsConfig: [],
  capabilities: STANDARD_MATERIAL_CAPABILITIES,
  nestingRules: LEAF_NESTING_RULES,
  editorBehaviors: STANDARD_EDITOR_BEHAVIORS,
  methods: [],
  exportConfig: {
    exportName: "Table",
    fileName: "Table.tsx",
    source: tableSource,
    dependencies: {},
  },
} as const satisfies MaterialMeta<TableMaterialProps>;
