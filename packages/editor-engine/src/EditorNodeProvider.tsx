import type { ReactElement, ReactNode } from "react";

import { EditorNodeContext } from "./context";

export interface EditorNodeProviderProps {
  readonly id: string;
  readonly children: ReactNode;
}

export function EditorNodeProvider({ id, children }: EditorNodeProviderProps): ReactElement {
  return <EditorNodeContext value={id}>{children}</EditorNodeContext>;
}
