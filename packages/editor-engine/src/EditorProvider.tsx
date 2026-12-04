import type { ReactElement, ReactNode } from "react";

import { EditorStoreContext } from "./context";
import type { EditorStore } from "./types";

export interface EditorProviderProps {
  readonly store: EditorStore;
  readonly children: ReactNode;
}

export function EditorProvider({ store, children }: EditorProviderProps): ReactElement {
  return <EditorStoreContext value={store}>{children}</EditorStoreContext>;
}
