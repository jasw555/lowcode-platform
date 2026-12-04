import { z } from "zod";
import { describe, expect, it, vi } from "vitest";

import {
  defineMaterialMeta,
  defineMaterialMetaRegistry,
  MaterialMetaValidationError,
  validateMaterialMethodArguments,
  type JsonObject,
  type MaterialMeta,
} from "../index";

interface TestMaterialProps extends JsonObject {
  readonly label: string;
}

function createMeta(
  overrides: Partial<MaterialMeta<TestMaterialProps>> = {},
): MaterialMeta<TestMaterialProps> {
  return {
    metaVersion: 2,
    componentName: "TestMaterial",
    title: "测试物料",
    description: "用于验证 MaterialMeta v2 的物料。",
    category: "测试",
    defaultProps: { label: "默认值" },
    defaultLayout: { width: 120, height: 36 },
    propsSchema: z.strictObject({ label: z.string() }),
    propsConfig: [
      { propName: "label", label: "标签", setter: "InputSetter" },
    ],
    eventsConfig: [
      {
        eventName: "click",
        label: "点击",
        setter: "EventSetter",
        propName: "onClick",
      },
    ],
    capabilities: {
      layerable: true,
      movable: true,
      resizable: true,
      styleConfigurable: true,
    },
    nestingRules: {
      allowAtRoot: true,
      canHaveChildren: false,
    },
    editorBehaviors: {
      deletable: true,
      duplicable: true,
      hideable: false,
      resizeHandles: ["south-east"],
    },
    methods: [
      {
        name: "setLabel",
        label: "设置标签",
        description: "设置物料标签。",
        parameters: [
          { name: "label", label: "标签", type: "string" },
          {
            name: "silent",
            label: "静默执行",
            type: "boolean",
            required: false,
          },
        ],
        returns: "void",
      },
    ],
    exportConfig: {
      dependencies: {},
      exportName: "TestMaterial",
      fileName: "TestMaterial.tsx",
      source: "export function TestMaterial() { return null; }",
    },
    ...overrides,
  };
}

describe("MaterialMeta v2", () => {
  it("拒绝稀疏方法参数，空槽不能代替必填参数", (): void => {
    const method = createMeta().methods[0];
    if (method === undefined) throw new Error("测试物料缺少方法");
    const requiredHole: unknown[] = [];
    requiredHole.length = 1;
    const optionalHole: unknown[] = ["标签"];
    optionalHole.length = 2;

    expect(validateMaterialMethodArguments(method, requiredHole)).toBe(false);
    expect(validateMaterialMethodArguments(method, optionalHole)).toBe(false);
    expect(validateMaterialMethodArguments(method, ["标签"])).toBe(true);
  });

  it("方法参数必须是数据数组，不会执行访问器参数", (): void => {
    const method = createMeta().methods[0];
    if (method === undefined) throw new Error("测试物料缺少方法");
    const getter = vi.fn((): string => "标签");
    const args: unknown[] = [];
    Object.defineProperty(args, "0", { enumerable: true, get: getter });

    expect(validateMaterialMethodArguments(method, args)).toBe(false);
    expect(getter).not.toHaveBeenCalled();
  });

  it("定义并返回通过完整契约校验的 Meta", () => {
    const meta = createMeta();

    expect(defineMaterialMeta(meta)).toBe(meta);
    expect(
      defineMaterialMetaRegistry({ TestMaterial: meta }).TestMaterial,
    ).toBe(meta);
  });

  it("拒绝能力与编辑行为互相矛盾的 Meta", () => {
    const meta = createMeta({
      capabilities: {
        ...createMeta().capabilities,
        resizable: false,
      },
    });

    expect(() => defineMaterialMeta(meta)).toThrowError(
      MaterialMetaValidationError,
    );
  });

  it("拒绝可选参数之后再次出现必填参数", () => {
    const meta = createMeta({
      methods: [
        {
          name: "invalidMethod",
          label: "非法方法",
          description: "参数顺序非法。",
          parameters: [
            {
              name: "optional",
              label: "可选参数",
              type: "string",
              required: false,
            },
            { name: "required", label: "必填参数", type: "number" },
          ],
          returns: "void",
        },
      ],
    });

    expect(() => defineMaterialMeta(meta)).toThrow(
      /必填参数不能位于可选参数之后/,
    );
  });

  it("按声明检查方法参数数量、类型和有限数值", () => {
    const method = createMeta().methods[0];
    if (method === undefined) {
      throw new Error("测试 Meta 缺少方法");
    }

    expect(validateMaterialMethodArguments(method, ["新标签"])).toBe(true);
    expect(validateMaterialMethodArguments(method, ["新标签", true])).toBe(
      true,
    );
    expect(validateMaterialMethodArguments(method, [])).toBe(false);
    expect(validateMaterialMethodArguments(method, [1])).toBe(false);

    const numberMethod = {
      ...method,
      parameters: [
        { name: "value", label: "数值", type: "number" as const },
      ],
    };
    expect(validateMaterialMethodArguments(numberMethod, [Number.POSITIVE_INFINITY])).toBe(
      false,
    );
  });

  it("拒绝嵌套规则引用未注册物料", () => {
    const meta = createMeta({
      nestingRules: {
        allowAtRoot: true,
        allowedParentComponents: ["MissingContainer"],
        canHaveChildren: false,
      },
    });

    expect(() => defineMaterialMetaRegistry({ TestMaterial: meta })).toThrow(
      /引用了未注册物料 MissingContainer/,
    );
  });
});
