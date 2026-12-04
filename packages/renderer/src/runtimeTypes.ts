import type { ElementType } from "react";
import type {
  ComponentLayout,
  JsonObject,
  MaterialMeta,
} from "@low-code/core";

export type RuntimeMaterialComponent = ElementType;

export type MaterialRuntimeRegistry = Readonly<
  Record<string, RuntimeMaterialComponent>
>;

/**
 * 运行态只携带属性校验、事件、方法与嵌套规则；剔除设置器、设计态行为及导出源码，
 * 防止预览包反向引入整个编辑器。组件本体由单独的 RuntimeRegistry 按名称提供。
 */
export type RuntimeMaterialMeta = Pick<
  MaterialMeta,
  "eventsConfig" | "methods" | "nestingRules" | "propsSchema"
>;

export type MaterialRuntimeMetaRegistry = Readonly<
  Record<string, RuntimeMaterialMeta>
>;

export type ComponentPropsOverrideRegistry = ReadonlyMap<string, JsonObject>;
export type ComponentLayoutOverrideRegistry = ReadonlyMap<
  string,
  ComponentLayout
>;
