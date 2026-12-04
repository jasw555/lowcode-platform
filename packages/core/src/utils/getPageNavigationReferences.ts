import type { ComponentSchema } from "../schema/componentSchema";
import { getEventSteps } from "../schema/eventSchema";
import type { ProjectSchema } from "../schema/projectSchema";

export interface PageNavigationReference {
  readonly sourcePageId: string;
  readonly nodeId: string;
  readonly eventName: string;
  readonly targetPageId: string;
}

export function getPageNavigationReferences(project: ProjectSchema): readonly PageNavigationReference[] {
  const references: PageNavigationReference[] = [];
  for (const { page } of project.pages) {
    const visit = (node: ComponentSchema): void => {
      for (const [eventName, binding] of Object.entries(node.events ?? {})) {
        for (const step of getEventSteps(binding)) {
          if (step.kind === "action" && step.action === "navigatePage") {
            references.push({ sourcePageId: page.id, nodeId: node.id, eventName, targetPageId: step.args.pageId });
          }
        }
      }
      node.children.forEach(visit);
    };
    page.components.forEach(visit);
  }
  return references;
}
