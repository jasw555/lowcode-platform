import generate from "@babel/generator";
import { describe, expect, it } from "vitest";

import { EventCodeError, parseEventCode } from "../export/parseEventCode";

describe("parseEventCode", () => {
  it.each([
    ["普通函数", "function () { window.alert('ok'); }"],
    ["箭头函数", "() => window.alert('ok')"],
    ["异步箭头函数", "async () => Promise.resolve()"],
  ])("接受%s并统一输出箭头函数", (_name, source) => {
    const expression = parseEventCode(source);

    expect(expression.type).toBe("ArrowFunctionExpression");
    expect(generate(expression).code).toContain("=>");
  });

  it.each([
    ["this", "function () { return this.value; }", /this/],
    ["arguments", "function () { return arguments[0]; }", /arguments/],
    ["eval", "() => eval('1 + 1')", /eval/],
    ["window.eval", "() => window.eval('1 + 1')", /eval/],
    ["计算属性 eval", "() => window['eval']('1 + 1')", /eval/],
    ["Function 调用", "() => Function('return 1')()", /Function/],
    [
      "globalThis.Function",
      "() => globalThis.Function('return 1')()",
      /Function/,
    ],
    ["new Function", "() => new Function('return 1')()", /new Function/],
    ["new.target", "function () { return new.target; }", /new\.target/],
    [
      "具名递归函数",
      "function recur() { return recur(); }",
      /不支持具名函数/,
    ],
    ["非函数表达式", "window.alert('not a function')", /必须是函数/],
    ["多余参数", "(event, ctx, extra) => extra", /最多接收/],
    ["解构参数", "({ target }, ctx) => target", /不支持解构/],
    ["默认参数", "(event, ctx = {}) => ctx", /不支持解构/],
    ["剩余参数", "(...args) => args", /不支持解构/],
    ["JSX", "() => <div />", /合法 JavaScript/],
    ["TypeScript", "(event: unknown) => event", /合法 JavaScript/],
  ])("拒绝%s", (_name, source, messagePattern) => {
    expect(() => parseEventCode(source)).toThrow(EventCodeError);
    expect(() => parseEventCode(source)).toThrow(messagePattern);
  });

  it("拒绝超长函数", (): void => {
    expect(() => parseEventCode(`() => { /* ${"x".repeat(50_000)} */ }`)).toThrow(/50000/);
  });
});
