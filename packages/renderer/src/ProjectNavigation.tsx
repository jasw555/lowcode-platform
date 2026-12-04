import type { ReactElement } from "react";
import type { ProjectSchema } from "@low-code/core";

export interface ProjectNavigationProps {
  readonly project: ProjectSchema;
  readonly activePath: string;
}

export function ProjectNavigation({
  project,
  activePath,
}: ProjectNavigationProps): ReactElement {
  return (
    <nav
      aria-label="页面导航"
      style={{
        alignItems: "center",
        background: "#ffffff",
        borderBottom: "1px solid #e2e8f0",
        display: "flex",
        flexShrink: 0,
        gap: 8,
        lineHeight: "20px",
        minHeight: 60,
        overflowX: "auto",
        padding: "10px 20px",
      }}
    >
      {project.pages.map(({ path, page }) => (
        <a
          key={page.id}
          aria-current={activePath === path ? "page" : undefined}
          href={`#${path}`}
          style={{
            background: activePath === path ? "#eef2ff" : "transparent",
            borderRadius: 8,
            color: activePath === path ? "#4338ca" : "#475569",
            flexShrink: 0,
            fontSize: 14,
            fontWeight: activePath === path ? 600 : 400,
            padding: "9px 16px",
            textDecoration: "none",
            whiteSpace: "nowrap",
          }}
        >
          {page.title.trim() || "未命名页面"}
        </a>
      ))}
    </nav>
  );
}
