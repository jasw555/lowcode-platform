import type { ComponentSchema } from "../schema/componentSchema";
import type { PageSchema } from "../schema/pageSchema";

function visitComponents(
  components: readonly ComponentSchema[],
  names: Set<string>,
): void {
  for (const component of components) {
    names.add(component.componentName);
    visitComponents(component.children, names);
  }
}

function isPageSchema(
  input: PageSchema | readonly ComponentSchema[],
): input is PageSchema {
  return !Array.isArray(input);
}

export function collectMaterialNames(
  input: PageSchema | readonly ComponentSchema[],
): ReadonlySet<string> {
  const names = new Set<string>();
  visitComponents(isPageSchema(input) ? input.components : input, names);
  return names;
}
