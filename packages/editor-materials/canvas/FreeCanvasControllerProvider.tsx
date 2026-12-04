/**
 * 向编辑态物料注入宿主的投放和错误回调，维持运行态物料与编辑器 Store 的包边界。
 */
import type { ReactNode } from "react";

import {
  FreeCanvasControllerContext,
  type FreeCanvasController,
} from "./freeCanvasTypes";

export interface FreeCanvasControllerProviderProps {
  readonly children: ReactNode;
  readonly value: FreeCanvasController;
}

/** 只分发宿主能力；具体物料不持有第二份文档状态或撤销栈。 */
export function FreeCanvasControllerProvider({
  children,
  value,
}: FreeCanvasControllerProviderProps): React.JSX.Element {
  return (
    <FreeCanvasControllerContext.Provider value={value}>
      {children}
    </FreeCanvasControllerContext.Provider>
  );
}
