import { componentLayoutSchema } from "../schema/componentLayout";
import { isJsonObject, isJsonValue } from "../schema/jsonValue";
import type {
  MaterialMeta,
  MaterialMethodConfig,
} from "../schema/materialMeta";

const COMPONENT_NAME_PATTERN = /^[A-Z][A-Za-z0-9_$]*$/;
const MEMBER_NAME_PATTERN = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const FILE_NAME_PATTERN = /^[A-Za-z0-9]+\.tsx$/;

export class MaterialMetaValidationError extends Error {
  public constructor(componentName: string, message: string) {
    super(`物料 ${componentName || "<unknown>"} 的 Meta 无效：${message}`);
    this.name = "MaterialMetaValidationError";
  }
}

function fail(meta: MaterialMeta, message: string): never {
  throw new MaterialMetaValidationError(meta.componentName, message);
}

function assertUniqueNames(
  meta: MaterialMeta,
  names: readonly string[],
  field: string,
): void {
  const seen = new Set<string>();
  for (const name of names) {
    if (seen.has(name)) {
      fail(meta, `${field} 中存在重复名称 ${name}`);
    }
    seen.add(name);
  }
}

function assertMethod(meta: MaterialMeta, method: MaterialMethodConfig): void {
  if (!MEMBER_NAME_PATTERN.test(method.name)) {
    fail(meta, `方法名 ${method.name} 不是合法标识符`);
  }
  if (method.label.trim().length === 0 || method.description.trim().length === 0) {
    fail(meta, `方法 ${method.name} 缺少标签或说明`);
  }
  assertUniqueNames(
    meta,
    method.parameters.map((parameter) => parameter.name),
    `methods.${method.name}.parameters`,
  );
  for (const parameter of method.parameters) {
    if (!MEMBER_NAME_PATTERN.test(parameter.name)) {
      fail(meta, `方法 ${method.name} 的参数名 ${parameter.name} 非法`);
    }
    if (parameter.label.trim().length === 0) {
      fail(meta, `方法 ${method.name} 的参数 ${parameter.name} 缺少标签`);
    }
  }
  const firstOptionalIndex = method.parameters.findIndex(
    (parameter) => parameter.required === false,
  );
  if (
    firstOptionalIndex >= 0 &&
    method.parameters
      .slice(firstOptionalIndex + 1)
      .some((parameter) => parameter.required !== false)
  ) {
    fail(meta, `方法 ${method.name} 的必填参数不能位于可选参数之后`);
  }
}

/**
 * 按方法声明检查完整的 JSON 参数数组；可选参数允许省略，但不允许留下空槽或传入 undefined。
 * 必须先检查数组本身，否则 Array.every 会跳过空槽，并可能执行访问器属性。
 */
export function validateMaterialMethodArguments(
  method: MaterialMethodConfig,
  args: readonly unknown[],
): boolean {
  if (!isJsonValue(args)) {
    return false;
  }
  const requiredCount = method.parameters.filter(
    (parameter) => parameter.required !== false,
  ).length;
  if (args.length < requiredCount || args.length > method.parameters.length) {
    return false;
  }

  return args.every((value, index) => {
    const parameter = method.parameters[index];
    if (parameter === undefined) {
      return false;
    }
    if (parameter.type === "json") {
      return isJsonValue(value);
    }
    if (parameter.type === "number") {
      return typeof value === "number" && Number.isFinite(value);
    }
    return typeof value === parameter.type;
  });
}

/** 检查物料内部的属性、能力、嵌套、事件、方法与导出描述是否一致；失败时携带物料名称抛错。 */
export function validateMaterialMeta(meta: MaterialMeta): void {
  if (meta.metaVersion !== 2) {
    fail(meta, "metaVersion 必须为 2");
  }
  if (!COMPONENT_NAME_PATTERN.test(meta.componentName)) {
    fail(meta, `componentName ${meta.componentName} 非法`);
  }
  if (
    meta.title.trim().length === 0 ||
    meta.description.trim().length === 0 ||
    meta.category.trim().length === 0
  ) {
    fail(meta, "title、description 和 category 不能为空");
  }
  if (!isJsonObject(meta.defaultProps)) {
    fail(meta, "defaultProps 必须是 JSON 对象");
  }
  const propsResult = meta.propsSchema.safeParse(meta.defaultProps);
  if (!propsResult.success || !isJsonObject(propsResult.data)) {
    fail(meta, "defaultProps 必须完整通过 propsSchema");
  }
  if (
    !componentLayoutSchema.safeParse({
      mode: "absolute",
      x: 0,
      y: 0,
      ...meta.defaultLayout,
    }).success
  ) {
    fail(meta, "defaultLayout 无效");
  }

  assertUniqueNames(
    meta,
    meta.propsConfig.map((config) => config.propName),
    "propsConfig",
  );
  for (const config of meta.propsConfig) {
    if (!Object.hasOwn(meta.defaultProps, config.propName)) {
      fail(meta, `propsConfig.${config.propName} 不存在于 defaultProps`);
    }
  }

  assertUniqueNames(
    meta,
    meta.eventsConfig.map((config) => config.eventName),
    "eventsConfig.eventName",
  );
  assertUniqueNames(
    meta,
    meta.eventsConfig.map((config) => config.propName),
    "eventsConfig.propName",
  );
  for (const event of meta.eventsConfig) {
    if (!/^[a-z][A-Za-z0-9]*$/.test(event.eventName)) {
      fail(meta, `事件名 ${event.eventName} 非法`);
    }
    if (!/^on[A-Z][A-Za-z0-9]*$/.test(event.propName)) {
      fail(meta, `事件属性 ${event.propName} 必须使用 onXxx 命名`);
    }
  }

  if (
    !meta.capabilities.resizable &&
    meta.editorBehaviors.resizeHandles.length > 0
  ) {
    fail(meta, "不可缩放物料不能声明 resizeHandles");
  }
  assertUniqueNames(meta, meta.editorBehaviors.resizeHandles, "resizeHandles");
  if (
    !meta.nestingRules.canHaveChildren &&
    (meta.nestingRules.allowedChildComponents?.length ?? 0) > 0
  ) {
    fail(meta, "叶子物料不能声明 allowedChildComponents");
  }
  if (
    meta.nestingRules.maxChildren !== undefined &&
    (!Number.isInteger(meta.nestingRules.maxChildren) ||
      meta.nestingRules.maxChildren < 0)
  ) {
    fail(meta, "maxChildren 必须是非负整数");
  }

  assertUniqueNames(
    meta,
    meta.methods.map((method) => method.name),
    "methods",
  );
  meta.methods.forEach((method) => assertMethod(meta, method));

  if (!COMPONENT_NAME_PATTERN.test(meta.exportConfig.exportName)) {
    fail(meta, `exportName ${meta.exportConfig.exportName} 非法`);
  }
  if (!FILE_NAME_PATTERN.test(meta.exportConfig.fileName)) {
    fail(meta, `fileName ${meta.exportConfig.fileName} 非法`);
  }
  if (meta.exportConfig.source.trim().length === 0) {
    fail(meta, "exportConfig.source 不能为空");
  }
  for (const [name, version] of Object.entries(meta.exportConfig.dependencies)) {
    if (name.trim().length === 0 || version.trim().length === 0) {
      fail(meta, "导出依赖名和版本不能为空");
    }
  }
}

/** 校验后保留原对象及其字面量类型，供运行态、设置器和出码器共享同一份物料描述。 */
export function defineMaterialMeta<const TMeta extends MaterialMeta>(
  meta: TMeta,
): TMeta {
  validateMaterialMeta(meta);
  return meta;
}

/** 先检查每项 Meta，再校验注册键和跨物料嵌套引用；注册表不在此处隐式补齐或修改。 */
export function defineMaterialMetaRegistry<
  const TRegistry extends Readonly<Record<string, MaterialMeta>>,
>(registry: TRegistry): TRegistry {
  for (const [componentName, meta] of Object.entries(registry)) {
    validateMaterialMeta(meta);
    if (componentName !== meta.componentName) {
      fail(meta, `注册键 ${componentName} 必须与 componentName 一致`);
    }
  }

  const knownNames = new Set(Object.keys(registry));
  for (const meta of Object.values(registry)) {
    for (const relatedName of [
      ...(meta.nestingRules.allowedParentComponents ?? []),
      ...(meta.nestingRules.allowedChildComponents ?? []),
    ]) {
      if (!knownNames.has(relatedName)) {
        fail(meta, `嵌套规则引用了未注册物料 ${relatedName}`);
      }
    }
  }

  return registry;
}
