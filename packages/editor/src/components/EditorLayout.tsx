import { Allotment, LayoutPriority } from "allotment";
import type { ReactNode } from "react";

export interface EditorLayoutProps {
  canvas: ReactNode;
  materials: ReactNode;
  settings: ReactNode;
}

export function EditorLayout({
  canvas,
  materials,
  settings
}: EditorLayoutProps): ReactNode {
  return (
    <div className="editor-layout">
      <Allotment minSize={180} proportionalLayout={false}>
        <Allotment.Pane maxSize={360} minSize={240} preferredSize={280} priority={LayoutPriority.Low}>
          <aside className="editor-panel editor-panel--left">{materials}</aside>
        </Allotment.Pane>
        <Allotment.Pane minSize={320} priority={LayoutPriority.High}>
          <main className="editor-canvas-viewport">{canvas}</main>
        </Allotment.Pane>
        <Allotment.Pane maxSize={380} minSize={280} preferredSize={304} priority={LayoutPriority.Low}>
          <aside className="editor-panel editor-panel--right">{settings}</aside>
        </Allotment.Pane>
      </Allotment>
    </div>
  );
}
