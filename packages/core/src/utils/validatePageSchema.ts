import type { z } from "zod";

import type { ComponentSchema } from "../schema/componentSchema";
import { getEventSteps } from "../schema/eventSchema";
import { findJsonValueIssue } from "../schema/jsonValue";
import type {
  MaterialValidationDefinition,
  MaterialValidationRegistry,
} from "../schema/materialMeta";
import { pageSchemaSchema, type PageSchema } from "../schema/pageSchema";
import { validateMaterialMethodArguments } from "./defineMaterialMeta";

export type PageSchemaValidationIssueCode =
  | "invalid_schema"
  | "duplicate_id"
  | "unknown_material"
  | "invalid_props"
  | "invalid_children"
  | "out_of_bounds"
  | "unknown_event"
  | "invalid_event_target"
  | "invalid_event_props"
  | "invalid_event_method";

export type SchemaPathSegment = string | number;

export interface PageSchemaValidationIssue {
  readonly code: PageSchemaValidationIssueCode;
  readonly path: readonly SchemaPathSegment[];
  readonly message: string;
}

export type PageSchemaValidationResult =
  | {
      readonly success: true;
      readonly data: PageSchema;
    }
  | {
      readonly success: false;
      readonly issues: readonly PageSchemaValidationIssue[];
    };

interface LayoutBounds {
  readonly height?: number | undefined;
  readonly width?: number | undefined;
}

function normalizeZodPath(
  path: readonly PropertyKey[],
): readonly SchemaPathSegment[] {
  return path.map((segment) =>
    typeof segment === "symbol" ? segment.toString() : segment,
  );
}

function mapZodIssues(
  issues: readonly z.core.$ZodIssue[],
  code: PageSchemaValidationIssueCode,
  prefix: readonly SchemaPathSegment[] = [],
): PageSchemaValidationIssue[] {
  return issues.map((issue) => ({
    code,
    path: [...prefix, ...normalizeZodPath(issue.path)],
    message: issue.message,
  }));
}

function isMaterialValidationDefinition(
  value: unknown,
): value is MaterialValidationDefinition {
  return (
    typeof value === "object" &&
    value !== null &&
    "propsSchema" in value &&
    typeof value.propsSchema === "object" &&
    value.propsSchema !== null &&
    "safeParse" in value.propsSchema &&
    typeof value.propsSchema.safeParse === "function"
  );
}

function getDefinition(
  registry: MaterialValidationRegistry,
  componentName: string,
): MaterialValidationDefinition | undefined {
  if (registry instanceof Map) {
    const definition: unknown = registry.get(componentName);
    return isMaterialValidationDefinition(definition) ? definition : undefined;
  }

  if (!Object.prototype.hasOwnProperty.call(registry, componentName)) {
    return undefined;
  }

  const definition: unknown = Reflect.get(registry, componentName);
  return isMaterialValidationDefinition(definition) ? definition : undefined;
}

function validateLayoutBounds(
  component: ComponentSchema,
  path: readonly SchemaPathSegment[],
  parentBounds: LayoutBounds,
  issues: PageSchemaValidationIssue[],
): void {
  const layout = component.layout;
  if (layout === undefined) {
    return;
  }

  const exceedsWidth =
    parentBounds.width !== undefined &&
    (layout.x >= parentBounds.width ||
      (layout.width !== undefined &&
        layout.x + layout.width > parentBounds.width));
  const exceedsHeight =
    parentBounds.height !== undefined &&
    (layout.y >= parentBounds.height ||
      (layout.height !== undefined &&
        layout.y + layout.height > parentBounds.height));

  if (exceedsWidth || exceedsHeight) {
    const availableWidth = parentBounds.width ?? "不受限";
    const availableHeight = parentBounds.height ?? "不受限";
    issues.push({
      code: "out_of_bounds",
      path: [...path, "layout"],
      message: `组件 ${component.id} 超出父级可用范围 ${availableWidth} × ${availableHeight}`,
    });
  }
}

function indexComponents(
  components: readonly ComponentSchema[],
): ReadonlyMap<string, ComponentSchema> {
  // 先建立全页索引，允许事件引用文档中排在来源之后的节点；重复 ID 由后续校验单独报告。
  const index = new Map<string, ComponentSchema>();

  const visit = (component: ComponentSchema): void => {
    if (!index.has(component.id)) {
      index.set(component.id, component);
    }

    component.children.forEach(visit);
  };

  components.forEach(visit);

  return index;
}

function validateEventTargets(
  component: ComponentSchema,
  path: readonly SchemaPathSegment[],
  registry: MaterialValidationRegistry | undefined,
  componentIndex: ReadonlyMap<string, ComponentSchema>,
  issues: PageSchemaValidationIssue[],
): void {
  for (const [eventName, binding] of Object.entries(component.events ?? {})) {
    const steps = getEventSteps(binding);
    steps.forEach((step, stepIndex) => {
      if (step.kind !== "action" || step.action === "alert" || step.action === "navigatePage") {
        return;
      }

      const eventPath = [
        ...path,
        "events",
        eventName,
        ...(binding.kind === "sequence" ? ["actions", stepIndex] : []),
        "args",
      ] as const;
      const target = componentIndex.get(step.args.targetId);
      if (target === undefined) {
        issues.push({
          code: "invalid_event_target",
          path: [...eventPath, "targetId"],
          message: `事件 ${eventName} 引用了不存在的目标组件 ${step.args.targetId}`,
        });
        return;
      }

      if (
        step.action === "setComponentLayout" ||
        (step.action === "toggleComponentState" &&
          step.args.source === "layout")
      ) {
        if (target.layout === undefined) {
          issues.push({
            code: "invalid_event_props",
            path: [...eventPath, "layout"],
            message: `事件 ${eventName} 的目标组件 ${target.id} 没有可修改的布局`,
          });
        }
        return;
      }

      if (registry === undefined) {
        return;
      }

      const targetDefinition = getDefinition(registry, target.componentName);
      if (targetDefinition === undefined) {
        return;
      }

      if (step.action === "invokeComponentMethod") {
        const method = targetDefinition.methods?.find(
          (candidate) => candidate.name === step.args.method,
        );
        if (
          method === undefined ||
          !validateMaterialMethodArguments(method, step.args.arguments)
        ) {
          issues.push({
            code: "invalid_event_method",
            path: [...eventPath, "method"],
            message: `事件 ${eventName} 调用了目标组件 ${target.id} 未声明或参数无效的方法 ${step.args.method}`,
          });
        }
        return;
      }

      const patch =
        step.action === "setComponentProps"
          ? step.args.props
          : { [step.args.property]: step.args.value };
      const mergedProps = { ...target.props, ...patch };
      const propsResult = targetDefinition.propsSchema.safeParse(mergedProps);
      if (!propsResult.success) {
        issues.push(
          ...mapZodIssues(propsResult.error.issues, "invalid_event_props", [
            ...eventPath,
            "props",
          ]),
        );
      }
    });
  }
}

function getCanHaveChildren(
  definition: MaterialValidationDefinition,
): boolean | undefined {
  return definition.nestingRules?.canHaveChildren ?? definition.canHaveChildren;
}

function validateNestingRules(
  component: ComponentSchema,
  path: readonly SchemaPathSegment[],
  definition: MaterialValidationDefinition,
  registry: MaterialValidationRegistry,
  parentComponentName: string | null,
  issues: PageSchemaValidationIssue[],
): void {
  const rules = definition.nestingRules;
  if (getCanHaveChildren(definition) === false && component.children.length > 0) {
    issues.push({
      code: "invalid_children",
      path: [...path, "children"],
      message: `叶子物料 ${component.componentName} 不能包含子节点`,
    });
  }
  if (
    rules?.maxChildren !== undefined &&
    component.children.length > rules.maxChildren
  ) {
    issues.push({
      code: "invalid_children",
      path: [...path, "children"],
      message: `物料 ${component.componentName} 最多允许 ${rules.maxChildren} 个子节点`,
    });
  }
  if (parentComponentName === null) {
    if (rules?.allowAtRoot === false) {
      issues.push({
        code: "invalid_children",
        path,
        message: `物料 ${component.componentName} 不允许放置在页面根级`,
      });
    }
    return;
  }

  if (
    rules?.allowedParentComponents !== undefined &&
    !rules.allowedParentComponents.includes(parentComponentName)
  ) {
    issues.push({
      code: "invalid_children",
      path,
      message: `物料 ${component.componentName} 不允许放入 ${parentComponentName}`,
    });
  }
  const parentDefinition = getDefinition(registry, parentComponentName);
  const allowedChildren = parentDefinition?.nestingRules?.allowedChildComponents;
  if (
    allowedChildren !== undefined &&
    !allowedChildren.includes(component.componentName)
  ) {
    issues.push({
      code: "invalid_children",
      path,
      message: `物料 ${parentComponentName} 不允许包含 ${component.componentName}`,
    });
  }
}

function validateComponent(
  component: ComponentSchema,
  path: readonly SchemaPathSegment[],
  registry: MaterialValidationRegistry | undefined,
  parentBounds: LayoutBounds,
  componentIndex: ReadonlyMap<string, ComponentSchema>,
  parentComponentName: string | null,
  seenIds: Map<string, readonly SchemaPathSegment[]>,
  issues: PageSchemaValidationIssue[],
): void {
  const previousPath = seenIds.get(component.id);
  if (previousPath !== undefined) {
    issues.push({
      code: "duplicate_id",
      path: [...path, "id"],
      message: `组件 ID “${component.id}” 重复，首次出现在 ${formatSchemaPath(previousPath)}`,
    });
  } else {
    seenIds.set(component.id, [...path, "id"]);
  }

  const definition =
    registry === undefined
      ? undefined
      : getDefinition(registry, component.componentName);
  if (registry !== undefined) {
    if (definition === undefined) {
      issues.push({
        code: "unknown_material",
        path: [...path, "componentName"],
        message: `未注册的物料：${component.componentName}`,
      });
    } else {
      const propsResult = definition.propsSchema.safeParse(component.props);
      if (!propsResult.success) {
        issues.push(
          ...mapZodIssues(propsResult.error.issues, "invalid_props", [
            ...path,
            "props",
          ]),
        );
      }

      validateNestingRules(
        component,
        path,
        definition,
        registry,
        parentComponentName,
        issues,
      );

      if (component.events !== undefined && definition.eventsConfig !== undefined) {
        const knownEvents = new Set(
          definition.eventsConfig.map((eventConfig) => eventConfig.eventName),
        );
        for (const eventName of Object.keys(component.events)) {
          if (!knownEvents.has(eventName)) {
            issues.push({
              code: "unknown_event",
              path: [...path, "events", eventName],
              message: `物料 ${component.componentName} 不支持事件 ${eventName}`,
            });
          }
        }
      }
    }
  }

  validateEventTargets(component, path, registry, componentIndex, issues);
  validateLayoutBounds(component, path, parentBounds, issues);

  const childBounds: LayoutBounds = {
    width: component.layout?.width ?? definition?.defaultLayout?.width,
    height: component.layout?.height ?? definition?.defaultLayout?.height,
  };

  component.children.forEach((child, index) => {
    validateComponent(
      child,
      [...path, "children", index],
      registry,
      childBounds,
      componentIndex,
      component.componentName,
      seenIds,
      issues,
    );
  });
}

/** 将字段路径格式化为可定位 DSL 的表达式；特殊字段名使用 JSON 字符串括号语法。 */
export function formatSchemaPath(
  path: readonly SchemaPathSegment[],
): string {
  if (path.length === 0) {
    return "$";
  }

  return path.reduce<string>((result, segment) => {
    if (typeof segment === "number") {
      return `${result}[${segment}]`;
    }
    if (/^[A-Za-z_$][\w$]*$/.test(segment)) {
      return `${result}.${segment}`;
    }
    return `${result}[${JSON.stringify(segment)}]`;
  }, "$");
}

/**
 * 依次检查严格 JSON、协议结构及页面语义，返回带路径的错误集合而不抛出普通校验错误。
 * 未传注册表时仍检查 ID、事件目标和显式布局边界，但无法判断物料专属属性及嵌套白名单。
 */
export function safeValidatePageSchema(
  input: unknown,
  registry?: MaterialValidationRegistry,
): PageSchemaValidationResult {
  const jsonIssue = findJsonValueIssue(input);
  if (jsonIssue !== null) {
    return {
      success: false,
      issues: [
        {
          code: "invalid_schema",
          path: jsonIssue.path,
          message: jsonIssue.message,
        },
      ],
    };
  }

  const structuralResult = pageSchemaSchema.safeParse(input);
  if (!structuralResult.success) {
    return {
      success: false,
      issues: mapZodIssues(
        structuralResult.error.issues,
        "invalid_schema",
      ),
    };
  }

  const issues: PageSchemaValidationIssue[] = [];
  const componentIndex = indexComponents(structuralResult.data.components);
  const seenIds = new Map<string, readonly SchemaPathSegment[]>();
  structuralResult.data.components.forEach((component, index) => {
    validateComponent(
      component,
      ["components", index],
      registry,
      structuralResult.data.canvas,
      componentIndex,
      null,
      seenIds,
      issues,
    );
  });

  return issues.length === 0
    ? { success: true, data: structuralResult.data }
    : { success: false, issues };
}

export class PageSchemaValidationError extends Error {
  public readonly issues: readonly PageSchemaValidationIssue[];

  public constructor(issues: readonly PageSchemaValidationIssue[]) {
    const details = issues
      .map((issue) => `${formatSchemaPath(issue.path)}: ${issue.message}`)
      .join("; ");
    super(`PageSchema 校验失败：${details}`);
    this.name = "PageSchemaValidationError";
    this.issues = issues;
  }
}

/** 与 safeValidatePageSchema 使用同一校验链，失败时抛出包含全部问题路径的专用错误。 */
export function validatePageSchema(
  input: unknown,
  registry?: MaterialValidationRegistry,
): PageSchema {
  const result = safeValidatePageSchema(input, registry);
  if (!result.success) {
    throw new PageSchemaValidationError(result.issues);
  }
  return result.data;
}
