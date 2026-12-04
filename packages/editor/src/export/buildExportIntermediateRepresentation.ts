import {
  getEventSteps,
  findJsonValueIssue,
  pageSchemaSchema,
  validatePageSchema,
  type ComponentLayout,
  type EventBinding,
  type JsonObject,
  type MaterialMeta,
  type MaterialMethodConfig,
  type PageCanvas,
  type PageSchema,
} from "@low-code/core";

export interface ExportEventIR {
  readonly binding: EventBinding;
  readonly eventName: string;
  readonly propName: string;
}

export interface ExportNodeIR {
  readonly children: readonly ExportNodeIR[];
  readonly componentName: string;
  readonly events: readonly ExportEventIR[];
  readonly exportName: string;
  readonly id: string;
  readonly layout?: ComponentLayout;
  readonly methods: readonly MaterialMethodConfig[];
  readonly props: JsonObject;
}

export interface ExportMaterialIR {
  readonly componentName: string;
  readonly exportName: string;
  readonly fileBaseName: string;
}

/**
 * 已通过页面与物料语义校验的出码中间层：保留运行需要的属性、布局和方法声明，
 * 将语义事件映射为真实组件 prop，避免 AST 生成器依赖编辑器组件或面板配置。
 */
export interface ExportAppIR {
  readonly canvas: PageCanvas;
  readonly materials: readonly ExportMaterialIR[];
  readonly nodes: readonly ExportNodeIR[];
  readonly pageId: string;
  readonly title: string;
}

function collectNodes(
  nodes: readonly PageSchema["components"][number][],
  result: Map<string, PageSchema["components"][number]>,
): void {
  for (const node of nodes) {
    if (result.has(node.id)) {
      throw new Error(`源码导出失败：页面包含重复节点 ID ${node.id}`);
    }
    result.set(node.id, node);
    collectNodes(node.children, result);
  }
}

function assertEventTargets(
  nodeIndex: ReadonlyMap<string, PageSchema["components"][number]>,
): void {
  for (const node of nodeIndex.values()) {
    for (const [eventName, binding] of Object.entries(node.events ?? {})) {
      for (const step of getEventSteps(binding)) {
        if (
          step.kind === "action" &&
          step.action !== "alert" &&
          step.action !== "navigatePage" &&
          !nodeIndex.has(step.args.targetId)
        ) {
          throw new Error(
            `源码导出失败：节点 ${node.id} 的事件 ${eventName} 引用了不存在的目标组件 ${step.args.targetId}`,
          );
        }
      }
    }
  }
}

function createNodeIR(
  node: PageSchema["components"][number],
  registry: Readonly<Record<string, MaterialMeta>>,
): ExportNodeIR {
  const material = registry[node.componentName];
  if (material === undefined) {
    throw new Error(
      `源码导出失败：节点 ${node.id} 使用未知物料 ${node.componentName}`,
    );
  }
  const events = Object.entries(node.events ?? {}).map(
    ([eventName, binding]): ExportEventIR => {
      const config = material.eventsConfig.find(
        (candidate) => candidate.eventName === eventName,
      );
      if (config === undefined) {
        throw new Error(
          `源码导出失败：节点 ${node.id} 的事件 ${eventName} 未在物料中注册`,
        );
      }
      return { binding, eventName, propName: config.propName };
    },
  );

  return {
    children: node.children.map((child) => createNodeIR(child, registry)),
    componentName: node.componentName,
    events,
    exportName: material.exportConfig.exportName,
    id: node.id,
    ...(node.layout === undefined ? {} : { layout: node.layout }),
    methods: material.methods,
    props: material.propsSchema.parse(node.props),
  };
}

export function buildExportIntermediateRepresentation(
  pageInput: PageSchema,
  registry: Readonly<Record<string, MaterialMeta>>,
): ExportAppIR {
  const nodeIndex = new Map<string, PageSchema["components"][number]>();

  let page: PageSchema;
  try {
    // 先阻断循环、访问器和结构错误，之后才递归收集 ID 与生成可定位的事件错误。
    const jsonIssue = findJsonValueIssue(pageInput);
    if (jsonIssue !== null) throw new Error(jsonIssue.message);
    const structuralPage = pageSchemaSchema.parse(pageInput);
    collectNodes(structuralPage.components, nodeIndex);
    assertEventTargets(nodeIndex);
    page = validatePageSchema(structuralPage, registry);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "页面协议无效";
    throw new Error(`源码导出失败：${message}`, { cause: error });
  }

  const materialNames = new Set(
    [...nodeIndex.values()].map((node) => node.componentName),
  );
  const exportNames = new Set(["App", "ComponentProps", "JSX", "CustomEventHandler"]);
  const materials = [...materialNames].sort().map((componentName) => {
    const material = registry[componentName];
    if (material === undefined) {
      throw new Error(`源码导出失败：未注册物料 ${componentName}`);
    }
    const exportName = material.exportConfig.exportName;
    if (exportNames.has(exportName)) {
      throw new Error(`源码导出失败：物料 ${componentName} 的导出名 ${exportName} 与已有声明冲突`);
    }
    exportNames.add(exportName);
    const fileBaseName = material.exportConfig.fileName.replace(/\.tsx$/, "");
    return {
      componentName,
      exportName: material.exportConfig.exportName,
      fileBaseName,
    } satisfies ExportMaterialIR;
  });

  return {
    canvas: page.canvas,
    materials,
    nodes: page.components.map((node) => createNodeIR(node, registry)),
    pageId: page.id,
    title: page.title,
  };
}
