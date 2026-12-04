import generate from "@babel/generator";
import type { ComponentSchema, EventBinding, EventStep, ProjectSchema } from "@low-code/core";
import { getEventSteps } from "@low-code/core";
import { parseEventCode } from "./parseEventCode";

/** 预览前使用与出码相同的解析器，保存规范化函数，预览入口无需携带编译器。 */
export function prepareProjectEventCode(project: ProjectSchema): ProjectSchema {
  const visit = (node: ComponentSchema): ComponentSchema => ({
    ...node,
    children: node.children.map(visit),
    ...(node.events === undefined ? {} : {
      events: Object.fromEntries(Object.entries(node.events).map(([eventName, binding]): [string, EventBinding] => {
        const steps = getEventSteps(binding).map((step, index): EventStep => {
          if (step.kind !== "customCode") return step;
          try {
            return { ...step, source: generate(parseEventCode(step.source)).code };
          } catch (error: unknown) {
            const message = error instanceof Error ? error.message : String(error);
            throw new Error(`组件 ${node.id} · ${eventName} · 动作 ${index + 1}：${message}`, { cause: error });
          }
        });
        const first = steps[0];
        if (first === undefined) throw new Error("动作序列不能为空");
        return [eventName, binding.kind === "sequence" ? { ...binding, actions: steps } : first];
      })),
    }),
  });
  return { ...project, pages: project.pages.map((entry) => ({ ...entry, page: {
    ...entry.page, components: entry.page.components.map(visit),
  } })) };
}
