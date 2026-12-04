import { z } from "zod";

import {
  componentLayoutPatchSchema,
  type ComponentLayoutPatch,
} from "./componentLayout";
import {
  jsonObjectSchema,
  jsonValueSchema,
  type JsonObject,
  type JsonPrimitive,
  type JsonValue,
} from "./jsonValue";

export interface AlertAction {
  readonly kind: "action";
  readonly action: "alert";
  readonly args: {
    readonly message: string;
  };
}

export interface CustomCodeAction {
  readonly kind: "customCode";
  readonly source: string;
}

/** 使用稳定页面 ID 寻址，路由重命名不会使已配置的跳转失效。 */
export interface NavigatePageAction {
  readonly kind: "action";
  readonly action: "navigatePage";
  readonly args: {
    readonly pageId: string;
    readonly replace?: boolean | undefined;
  };
}

export interface SetComponentPropsAction {
  readonly kind: "action";
  readonly action: "setComponentProps";
  readonly args: {
    readonly targetId: string;
    readonly props: JsonObject;
  };
}

export interface SetComponentLayoutAction {
  readonly kind: "action";
  readonly action: "setComponentLayout";
  readonly args: {
    readonly targetId: string;
    readonly layout: ComponentLayoutPatch;
  };
}

export interface InvokeComponentMethodAction {
  readonly kind: "action";
  readonly action: "invokeComponentMethod";
  readonly args: {
    readonly targetId: string;
    readonly method: string;
    readonly arguments: readonly JsonValue[];
  };
}

export type ToggleComponentStateActionArgs =
  | {
      readonly targetId: string;
      readonly source: "props";
      readonly property: string;
      readonly value: JsonPrimitive;
    }
  | {
      readonly targetId: string;
      readonly source: "layout";
      readonly property: "zIndex";
      readonly value: number;
    };

export interface ToggleComponentStateAction {
  readonly kind: "action";
  readonly action: "toggleComponentState";
  readonly args: ToggleComponentStateActionArgs;
}

export type StructuredAction =
  | AlertAction
  | NavigatePageAction
  | SetComponentLayoutAction
  | SetComponentPropsAction
  | ToggleComponentStateAction
  | InvokeComponentMethodAction;

export type EventStep = StructuredAction | CustomCodeAction;

export interface ActionSequence {
  readonly kind: "sequence";
  readonly actions: readonly EventStep[];
}

/** 持久化语义事件：单步或有序动作序列；生产组件的 React 回调由 Renderer 运行时注入。 */
export type EventBinding = EventStep | ActionSequence;

export const alertActionSchema = z.strictObject({
  kind: z.literal("action"),
  action: z.literal("alert"),
  args: z.strictObject({
    message: z.string(),
  }),
}) satisfies z.ZodType<AlertAction>;

export const customCodeActionSchema = z.strictObject({
  kind: z.literal("customCode"),
  source: z.string().min(1, "自定义事件源码不能为空").max(50_000, "自定义函数不能超过 50000 个字符"),
}) satisfies z.ZodType<CustomCodeAction>;

export const navigatePageActionSchema = z.strictObject({
  kind: z.literal("action"),
  action: z.literal("navigatePage"),
  args: z.strictObject({
    pageId: z.string().min(1, "请选择目标页面"),
    replace: z.boolean().optional(),
  }),
}) satisfies z.ZodType<NavigatePageAction>;

export const setComponentPropsActionSchema = z.strictObject({
  kind: z.literal("action"),
  action: z.literal("setComponentProps"),
  args: z.strictObject({
    targetId: z.string().min(1, "目标组件 ID 不能为空"),
    props: jsonObjectSchema,
  }),
}) satisfies z.ZodType<SetComponentPropsAction>;

export const setComponentLayoutActionSchema = z.strictObject({
  kind: z.literal("action"),
  action: z.literal("setComponentLayout"),
  args: z.strictObject({
    targetId: z.string().min(1, "目标组件 ID 不能为空"),
    layout: componentLayoutPatchSchema,
  }),
}) satisfies z.ZodType<SetComponentLayoutAction>;

export const invokeComponentMethodActionSchema = z.strictObject({
  kind: z.literal("action"),
  action: z.literal("invokeComponentMethod"),
  args: z.strictObject({
    targetId: z.string().min(1, "目标组件 ID 不能为空"),
    method: z.string().min(1, "组件方法名不能为空"),
    arguments: z.array(jsonValueSchema).max(20, "组件方法参数不能超过 20 个"),
  }),
}) satisfies z.ZodType<InvokeComponentMethodAction>;

const jsonPrimitiveSchema = z.union([
  z.string(),
  z.number().finite(),
  z.boolean(),
  z.null(),
]) satisfies z.ZodType<JsonPrimitive>;

export const toggleComponentStateActionSchema = z.strictObject({
  kind: z.literal("action"),
  action: z.literal("toggleComponentState"),
  args: z.discriminatedUnion("source", [
    z.strictObject({
      targetId: z.string().min(1, "目标组件 ID 不能为空"),
      source: z.literal("props"),
      property: z.string().min(1, "目标属性不能为空"),
      value: jsonPrimitiveSchema,
    }),
    z.strictObject({
      targetId: z.string().min(1, "目标组件 ID 不能为空"),
      source: z.literal("layout"),
      property: z.literal("zIndex"),
      value: z.number().finite().int().min(-9_999).max(9_999),
    }),
  ]),
}) satisfies z.ZodType<ToggleComponentStateAction>;

export const structuredActionSchema = z.discriminatedUnion("action", [
  alertActionSchema,
  navigatePageActionSchema,
  setComponentLayoutActionSchema,
  setComponentPropsActionSchema,
  toggleComponentStateActionSchema,
  invokeComponentMethodActionSchema,
]) satisfies z.ZodType<StructuredAction>;

export const eventStepSchema = z.union([
  structuredActionSchema,
  customCodeActionSchema,
]) satisfies z.ZodType<EventStep>;

export const actionSequenceSchema = z.strictObject({
  kind: z.literal("sequence"),
  actions: z
    .array(eventStepSchema)
    .min(1, "动作序列不能为空")
    .max(50, "单个事件最多包含 50 个动作"),
}) satisfies z.ZodType<ActionSequence>;

export const eventBindingSchema = z.union([
  eventStepSchema,
  actionSequenceSchema,
]) satisfies z.ZodType<EventBinding>;

export const eventBindingsSchema = z.record(
  z.string().min(1, "事件名称不能为空"),
  eventBindingSchema,
);

/** 将单动作和动作序列统一为只读步骤，供校验、引用清理与运行时按原顺序消费。 */
export function getEventSteps(binding: EventBinding): readonly EventStep[] {
  return binding.kind === "sequence" ? binding.actions : [binding];
}
