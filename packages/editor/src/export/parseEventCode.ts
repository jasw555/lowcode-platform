import { parseExpression } from "@babel/parser";
import * as t from "@babel/types";

export class EventCodeError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "EventCodeError";
  }
}

function assertSafeFunction(node: t.FunctionExpression | t.ArrowFunctionExpression): void {
  if (node.generator) {
    throw new EventCodeError("自定义事件不支持 generator 函数");
  }

  const inspection: { violation: string | null } = { violation: null };
  t.traverseFast(node, (child) => {
    if (inspection.violation !== null) {
      return t.traverseFast.stop;
    }

    if (t.isThisExpression(child)) {
      inspection.violation = "this";
    } else if (t.isSuper(child)) {
      inspection.violation = "super";
    } else if (t.isYieldExpression(child)) {
      inspection.violation = "yield";
    } else if (t.isMetaProperty(child)) {
      inspection.violation = `${child.meta.name}.${child.property.name}`;
    } else if (t.isIdentifier(child, { name: "arguments" })) {
      inspection.violation = "arguments";
    } else if (
      t.isNewExpression(child) &&
      t.isIdentifier(child.callee, { name: "Function" })
    ) {
      inspection.violation = "new Function";
    } else if (
      t.isIdentifier(child, { name: "eval" })
    ) {
      inspection.violation = "eval";
    } else if (
      t.isIdentifier(child, { name: "Function" })
    ) {
      inspection.violation = "Function";
    } else if (
      t.isMemberExpression(child) &&
      child.computed &&
      t.isStringLiteral(child.property) &&
      (child.property.value === "eval" || child.property.value === "Function")
    ) {
      inspection.violation = child.property.value;
    }

    return undefined;
  });

  if (inspection.violation !== null) {
    throw new EventCodeError(
      `自定义事件包含禁止语法：${inspection.violation}`,
    );
  }
}

/**
 * 将用户提供的单个函数表达式解析为 AST，并限制依赖动态作用域的语法，便于安全出码。
 * 这里只做语法与作用域约束，不执行源码，也不是隔离沙箱；导出的自定义函数仍拥有浏览器能力。
 * 普通函数转换为箭头函数前拒绝 this/arguments 等，避免转换后悄悄改变含义。
 */
export function parseEventCode(source: string): t.ArrowFunctionExpression {
  const normalizedSource = source.trim();
  if (normalizedSource.length === 0) {
    throw new EventCodeError("自定义事件源码不能为空");
  }
  if (normalizedSource.length > 50_000) throw new EventCodeError("自定义函数不能超过 50000 个字符");

  let expression: t.Expression;
  try {
    expression = parseExpression(normalizedSource, {
      sourceType: "module",
      // 事件是原生 JavaScript 函数；JSX/TypeScript 应在物料源码中编译。
      plugins: []
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "未知解析错误";
    throw new EventCodeError(`自定义事件不是合法 JavaScript：${message}`);
  }

  if (!t.isFunctionExpression(expression) && !t.isArrowFunctionExpression(expression)) {
    throw new EventCodeError("自定义事件必须是函数表达式或箭头函数");
  }

  if (t.isFunctionExpression(expression) && expression.id !== null) {
    throw new EventCodeError("自定义事件不支持具名函数，请使用匿名函数或箭头函数");
  }

  assertSafeFunction(expression);
  if (expression.params.length > 2 || expression.params.some((parameter) => !t.isIdentifier(parameter))) {
    throw new EventCodeError("自定义事件最多接收 event、ctx 两个普通参数，不支持解构、默认值或剩余参数");
  }

  if (t.isArrowFunctionExpression(expression)) {
    return expression;
  }

  return t.arrowFunctionExpression(
    expression.params,
    expression.body,
    expression.async
  );
}
