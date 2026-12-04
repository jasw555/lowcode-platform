import { useEffect, useRef, type ReactNode } from "react";

import { useEditorStoreApi } from "@low-code/editor-engine";
import { useEditorStore } from "../hooks/useEditorStore";

export function EditorStateBridge(): ReactNode {
  const store = useEditorStoreApi();
  const setDerivedPage = useEditorStore((state) => state.setDerivedPage);
  const lastPage = useRef(store.getSnapshot().page);

  useEffect(() => {
    const publishChanges = (): void => {
      const page = store.getSnapshot().page;
      if (page !== lastPage.current) {
        lastPage.current = page;
        setDerivedPage(page);
      }
    };
    const unsubscribe = store.subscribe(publishChanges);
    // 先订阅再补读，覆盖首次渲染到 effect 建立订阅之间发生的真实编辑。
    publishChanges();
    return unsubscribe;
  }, [store, setDerivedPage]);

  return null;
}
