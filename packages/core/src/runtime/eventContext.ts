import type {
  ComponentLayout,
  ComponentLayoutPatch,
} from "../schema/componentLayout";
import type {
  JsonObject,
  JsonPrimitive,
  JsonValue,
} from "../schema/jsonValue";
import type { LowCodeRouter } from "./projectRouter";

/** 自定义事件的受控节点操作；实现方必须按目标物料校验补丁和方法白名单，不直接暴露 DOM。 */
export interface LowCodeComponentCommands {
  getProps(targetId: string): Readonly<JsonObject>;
  setProps(targetId: string, patch: JsonObject): void;
  toggleProp(
    targetId: string,
    property: string,
    value: JsonPrimitive,
  ): void;
  getLayout(targetId: string): Readonly<ComponentLayout>;
  setLayout(targetId: string, patch: ComponentLayoutPatch): void;
  toggleLayout(
    targetId: string,
    property: "zIndex",
    value: number,
  ): void;
  invoke(
    targetId: string,
    method: string,
    args: readonly JsonValue[],
  ): unknown;
}

/** 事件来源和本页组件命令集合；sourceId 与所有目标 ID 均在当前页面内解析。 */
export interface LowCodeEventContext {
  readonly sourceId: string;
  readonly eventName: string;
  readonly components: LowCodeComponentCommands;
  readonly router: LowCodeRouter;
  /** 页面卸载时取消，可直接传给 fetch 的 signal 选项。 */
  readonly signal: AbortSignal;
}

export type LowCodeCustomEventHandler = (
  event: unknown,
  context: LowCodeEventContext,
) => unknown;
