import type { z } from "zod";

import type { MaterialDefaultLayout } from "./componentLayout";
import type { JsonObject, JsonPrimitive } from "./jsonValue";

export type PropertySetterType =
  | "InputSetter"
  | "ImageSetter"
  | "JsonSetter"
  | "SelectSetter"
  | "NumberSetter"
  | "ColorSetter"
  | "SwitchSetter";

export interface SetterOption {
  readonly label: string;
  readonly value: JsonPrimitive;
}

export interface PropSetterConfig {
  readonly propName: string;
  readonly label: string;
  readonly setter: PropertySetterType;
  readonly options?: readonly SetterOption[];
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly placeholder?: string;
}

export interface MaterialEventConfig {
  readonly eventName: string;
  readonly label: string;
  readonly setter: "EventSetter";
  readonly propName: string;
}

/** 导出器复制的生产源码及其精确依赖；不能依赖不会被复制的编辑态文件或工作区包。 */
export interface MaterialExportConfig {
  readonly exportName: string;
  readonly fileName: string;
  readonly source: string;
  readonly dependencies: Readonly<Record<string, string>>;
}

export interface MaterialCapabilities {
  readonly movable: boolean;
  readonly resizable: boolean;
  readonly layerable: boolean;
  readonly styleConfigurable: boolean;
}

export type MaterialResizeHandle =
  | "north-west"
  | "north"
  | "north-east"
  | "east"
  | "south-east"
  | "south"
  | "south-west"
  | "west";

export interface MaterialEditorBehaviors {
  readonly deletable: boolean;
  readonly duplicable: boolean;
  readonly hideable: boolean;
  readonly resizeHandles: readonly MaterialResizeHandle[];
}

/** 父子双方的约束共同生效；可作为容器不代表可放入任意父节点，根级权限也需单独检查。 */
export interface MaterialNestingRules {
  readonly canHaveChildren: boolean;
  readonly allowAtRoot: boolean;
  readonly allowedParentComponents?: readonly string[];
  readonly allowedChildComponents?: readonly string[];
  readonly maxChildren?: number;
}

export type MaterialMethodParameterType =
  | "string"
  | "number"
  | "boolean"
  | "json";

export interface MaterialMethodParameter {
  readonly name: string;
  readonly label: string;
  readonly type: MaterialMethodParameterType;
  readonly required?: boolean;
}

export interface MaterialMethodConfig {
  readonly name: string;
  readonly label: string;
  readonly description: string;
  readonly parameters: readonly MaterialMethodParameter[];
  readonly returns: "void" | "json";
}

/** 物料的共享契约，统一驱动校验、设置面板、交互能力、生产渲染和源码导出。 */
export interface MaterialMeta<TProps extends JsonObject = JsonObject> {
  readonly metaVersion: 2;
  readonly componentName: string;
  readonly title: string;
  readonly description: string;
  readonly category: string;
  readonly defaultProps: TProps;
  readonly defaultLayout: MaterialDefaultLayout;
  readonly propsSchema: z.ZodType<TProps>;
  readonly propsConfig: readonly PropSetterConfig[];
  readonly eventsConfig: readonly MaterialEventConfig[];
  readonly capabilities: MaterialCapabilities;
  readonly nestingRules: MaterialNestingRules;
  readonly editorBehaviors: MaterialEditorBehaviors;
  readonly methods: readonly MaterialMethodConfig[];
  readonly exportConfig: MaterialExportConfig;
}

export interface MaterialValidationDefinition {
  readonly propsSchema: z.ZodType<unknown>;
  readonly defaultLayout?: MaterialDefaultLayout;
  readonly eventsConfig?: readonly Pick<MaterialEventConfig, "eventName">[];
  readonly methods?: readonly MaterialMethodConfig[];
  readonly nestingRules?: MaterialNestingRules;
  /** @deprecated 仅用于兼容旧的外部校验注册表。 */
  readonly canHaveChildren?: boolean;
}

export type MaterialValidationRegistry =
  | ReadonlyMap<string, MaterialValidationDefinition>
  | Readonly<Record<string, MaterialValidationDefinition>>;
