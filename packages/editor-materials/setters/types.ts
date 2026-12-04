import type {
  EventBinding,
  JsonValue,
  MaterialEventConfig,
  PropSetterConfig,
} from "@low-code/core";
import type { ComponentType, ReactNode } from "react";

export type SetterConfig = PropSetterConfig | MaterialEventConfig;

export type SetterValue = JsonValue | EventBinding | undefined;

export interface NestedPropSetterProps {
  readonly config: PropSetterConfig;
  readonly value: JsonValue | undefined;
  readonly onChange: (value: JsonValue | undefined) => void;
  readonly disabled?: boolean;
}

export type RenderPropSetter = (props: NestedPropSetterProps) => ReactNode;

export interface SetterControlProps {
  readonly config: SetterConfig;
  readonly value: SetterValue;
  readonly onChange: (value: SetterValue) => void;
  readonly disabled?: boolean;
  readonly renderPropSetter?: RenderPropSetter;
}

export interface SetterRegistration {
  readonly component: ComponentType<SetterControlProps>;
  readonly historyThrottleRate?: number;
}
