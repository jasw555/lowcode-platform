import { z } from "zod";

import {
  componentLayoutSchema,
  type ComponentLayout,
} from "./componentLayout";
import { eventBindingsSchema, type EventBinding } from "./eventSchema";
import { jsonObjectSchema, type JsonObject } from "./jsonValue";

/** 单页中的组件节点；属性只保存 JSON 数据，事件和子树分别保存，React 回调与 DOM 不进入协议。 */
export interface ComponentSchema {
  readonly id: string;
  readonly componentName: string;
  readonly props: JsonObject;
  readonly layout?: ComponentLayout;
  readonly events?: Readonly<Record<string, EventBinding>>;
  readonly children: ComponentSchema[];
}

export const componentSchema: z.ZodType<ComponentSchema> = z.lazy(() =>
  z.strictObject({
    id: z.string().min(1, "组件 ID 不能为空"),
    componentName: z.string().min(1, "组件名称不能为空"),
    props: jsonObjectSchema,
    layout: componentLayoutSchema.optional(),
    events: eventBindingsSchema.optional(),
    children: z.array(componentSchema),
  }).transform<ComponentSchema>((component) => {
    return {
      id: component.id,
      componentName: component.componentName,
      props: component.props,
      ...(component.layout === undefined ? {} : { layout: component.layout }),
      ...(component.events === undefined ? {} : { events: component.events }),
      children: component.children,
    };
  }),
);
