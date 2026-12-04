import { z } from "zod";

export type JsonPrimitive = string | number | boolean | null;

/** 可进入 DSL 的值；不包含 undefined、函数、类实例和非有限数字。 */
export type JsonValue = JsonPrimitive | JsonValue[] | JsonObject;

export interface JsonObject {
  readonly [key: string]: JsonValue;
}

export type JsonPathSegment = string | number;

export interface JsonValueValidationIssue {
  readonly path: readonly JsonPathSegment[];
  readonly message: string;
}

function isPlainObject(value: object): boolean {
  const prototype = Reflect.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function createIssue(
  path: readonly JsonPathSegment[],
  message: string,
): JsonValueValidationIssue {
  return { path, message };
}

function inspectJsonValue(
  value: unknown,
  path: readonly JsonPathSegment[],
  ancestors: WeakSet<object>,
): JsonValueValidationIssue | null {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return null;
  }

  if (typeof value === "number") {
    return Number.isFinite(value)
      ? null
      : createIssue(path, "JSON 数字必须是有限值");
  }

  if (typeof value !== "object") {
    return createIssue(path, `不支持的 JSON 值类型：${typeof value}`);
  }

  if (ancestors.has(value)) {
    return createIssue(path, "JSON 数据不能包含循环引用");
  }

  if (!Array.isArray(value) && !isPlainObject(value)) {
    return createIssue(path, "JSON 对象必须是普通对象，不能使用类实例");
  }

  // 仅记录当前递归路径：重复引用同一个普通对象可以序列化，只有祖先回路才是循环。
  ancestors.add(value);

  try {
    if (Array.isArray(value)) {
      for (let index = 0; index < value.length; index += 1) {
        const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
        if (descriptor === undefined) {
          return createIssue([...path, index], "JSON 数组不能包含空槽位");
        }
        if (!("value" in descriptor) || !descriptor.enumerable) {
          return createIssue(
            [...path, index],
            "JSON 数组元素必须是可枚举的数据属性",
          );
        }

        const issue = inspectJsonValue(
          descriptor.value,
          [...path, index],
          ancestors,
        );
        if (issue !== null) {
          return issue;
        }
      }

      for (const key of Reflect.ownKeys(value)) {
        if (typeof key === "symbol") {
          return createIssue(path, "JSON 数组不能包含 Symbol 属性");
        }
        if (key === "length") {
          continue;
        }
        if (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= value.length) {
          return createIssue([...path, key], "JSON 数组不能包含额外属性");
        }
      }

      return null;
    }

    for (const key of Reflect.ownKeys(value)) {
      if (typeof key === "symbol") {
        return createIssue(path, "JSON 对象不能包含 Symbol 属性键");
      }

      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (descriptor === undefined) {
        return createIssue([...path, key], "无法读取 JSON 属性描述符");
      }
      if (!("value" in descriptor)) {
        return createIssue([...path, key], "JSON 对象不能包含访问器属性");
      }
      if (!descriptor.enumerable) {
        return createIssue([...path, key], "JSON 对象不能包含不可枚举属性");
      }

      const issue = inspectJsonValue(
        descriptor.value,
        [...path, key],
        ancestors,
      );
      if (issue !== null) {
        return issue;
      }
    }

    return null;
  } finally {
    ancestors.delete(value);
  }
}

/**
 * 返回首个不可无损 JSON 序列化的位置；合法时返回 null。
 * 使用属性描述符检查访问器、空槽和隐藏字段，不通过直接取值执行 getter。
 */
export function findJsonValueIssue(
  value: unknown,
): JsonValueValidationIssue | null {
  return inspectJsonValue(value, [], new WeakSet<object>());
}

/** 对任意边界输入做严格 JSON 类型收窄；不能以 JSON.stringify 成功代替此检查。 */
export function isJsonValue(value: unknown): value is JsonValue {
  return findJsonValueIssue(value) === null;
}

/** 在严格 JSON 检查基础上进一步排除数组和 null，供组件 Props 与对象补丁使用。 */
export function isJsonObject(value: unknown): value is JsonObject {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    isJsonValue(value)
  );
}

export const jsonValueSchema: z.ZodType<JsonValue> = z.custom<JsonValue>(
  isJsonValue,
  { message: "值必须是可序列化的严格 JSON 数据" },
);

export const jsonObjectSchema: z.ZodType<JsonObject> = z.custom<JsonObject>(
  isJsonObject,
  { message: "props 必须是可序列化的普通 JSON 对象" },
);
