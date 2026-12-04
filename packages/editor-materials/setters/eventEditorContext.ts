import type { ProjectRoute } from "@low-code/core";
import { createContext, useContext, type ReactNode } from "react";

export interface FunctionEditorProps {
  readonly source: string;
  readonly onChange: (source: string) => void;
  readonly disabled?: boolean | undefined;
}

/** 由项目宿主注入页面目录和函数编辑能力，物料设置器无需依赖平台 Store 或 Monaco。 */
export interface EventEditorHost {
  readonly routes: readonly ProjectRoute[];
  readonly validateFunction?: (source: string) => void;
  readonly renderFunctionEditor?: (props: FunctionEditorProps) => ReactNode;
}

export const EventEditorContext = createContext<EventEditorHost>({ routes: [] });

export function useEventEditorHost(): EventEditorHost {
  return useContext(EventEditorContext);
}
