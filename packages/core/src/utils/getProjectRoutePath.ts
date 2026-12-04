import type { ProjectSchema } from "../schema/projectSchema";

export function getProjectRoutePath(
  hash: string,
  project: ProjectSchema,
): string {
  if (hash === "" || hash === "#") {
    return project.pages[0]?.path ?? "/";
  }
  return hash.startsWith("#") ? hash.slice(1) : hash;
}
