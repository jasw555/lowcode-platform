import { ColorSetter } from "./ColorSetter";
import { EventSetter } from "./EventSetter";
import { ImageSetter } from "./ImageSetter";
import { InputSetter } from "./InputSetter";
import { JsonSetter } from "./JsonSetter";
import { NumberSetter } from "./NumberSetter";
import { SelectSetter } from "./SelectSetter";
import { SwitchSetter } from "./SwitchSetter";
import type { SetterRegistration } from "./types";

export const setterRegistry = {
  JsonSetter: {
    component: JsonSetter,
  },
  InputSetter: {
    component: InputSetter,
    historyThrottleRate: 400,
  },
  ImageSetter: {
    component: ImageSetter,
  },
  SelectSetter: {
    component: SelectSetter,
  },
  NumberSetter: {
    component: NumberSetter,
    historyThrottleRate: 400,
  },
  ColorSetter: {
    component: ColorSetter,
    historyThrottleRate: 400,
  },
  SwitchSetter: {
    component: SwitchSetter,
  },
  EventSetter: {
    component: EventSetter,
    historyThrottleRate: 400,
  },
} as const satisfies Readonly<Record<string, SetterRegistration>>;

export type RegisteredSetterName = keyof typeof setterRegistry;
