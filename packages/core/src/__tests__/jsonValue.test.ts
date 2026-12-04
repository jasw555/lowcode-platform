import { describe, expect, it } from "vitest";

import {
  findJsonValueIssue,
  isJsonObject,
  isJsonValue,
  jsonObjectSchema,
} from "../index";

describe("strict JSON validation", () => {
  it("accepts nested JSON values", () => {
    const value = {
      title: "页面",
      visible: true,
      count: 2,
      nullable: null,
      nested: [{ key: "value" }],
    };

    expect(isJsonValue(value)).toBe(true);
    expect(isJsonObject(value)).toBe(true);
    expect(jsonObjectSchema.safeParse(value).success).toBe(true);
  });

  it.each([
    undefined,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    () => "event",
    Symbol("value"),
    1n,
    new Date(),
    new Map<string, string>(),
    { element: { $$typeof: Symbol.for("react.element") } },
  ])("rejects non-JSON input %#", (value) => {
    expect(isJsonValue(value)).toBe(false);
  });

  it("rejects cyclic structures and returns the failing path", () => {
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;

    expect(findJsonValueIssue(cyclic)).toEqual({
      path: ["self"],
      message: "JSON 数据不能包含循环引用",
    });
  });

  it("allows the same object to appear in separate non-cyclic branches", () => {
    const shared = { value: 1 };
    expect(isJsonValue({ first: shared, second: shared })).toBe(true);
  });

  it("rejects sparse arrays", () => {
    const sparse = new Array<unknown>(2);
    sparse[1] = "value";

    expect(findJsonValueIssue(sparse)?.path).toEqual([0]);
  });
});
