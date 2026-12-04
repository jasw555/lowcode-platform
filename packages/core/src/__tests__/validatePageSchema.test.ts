import { z } from "zod";
import { describe, expect, it } from "vitest";

import {
  collectMaterialNames,
  PageSchemaValidationError,
  safeValidatePageSchema,
  validatePageSchema,
  type MaterialValidationRegistry,
  type PageSchema,
} from "../index";

const registry = {
  Button: {
    propsSchema: z.strictObject({
      text: z.string(),
      disabled: z.boolean(),
    }),
    eventsConfig: [{ eventName: "click" }],
    methods: [
      {
        name: "focus",
        label: "聚焦",
        description: "聚焦按钮。",
        parameters: [],
        returns: "void",
      },
    ],
    nestingRules: {
      allowAtRoot: true,
      allowedParentComponents: ["Container"],
      canHaveChildren: false,
    },
  },
  Container: {
    propsSchema: z.strictObject({
      gap: z.number().nonnegative(),
    }),
    eventsConfig: [],
    methods: [],
    nestingRules: {
      allowAtRoot: true,
      allowedChildComponents: ["Button"],
      canHaveChildren: true,
      maxChildren: 10,
    },
  },
} satisfies MaterialValidationRegistry;

function createValidPage(): PageSchema {
  return {
    schemaVersion: 1,
    id: "page-1",
    title: "测试页面",
    canvas: { width: 1024, height: 768 },
    components: [
      {
        id: "container-1",
        componentName: "Container",
        props: { gap: 12 },
        children: [
          {
            id: "button-1",
            componentName: "Button",
            props: { text: "确定", disabled: false },
            events: {
              click: {
                kind: "action",
                action: "alert",
                args: { message: "Hello" },
              },
            },
            children: [],
          },
        ],
      },
    ],
  };
}

describe("PageSchema validation", () => {
  it("returns a validated page", () => {
    const page = createValidPage();
    expect(validatePageSchema(page, registry)).toEqual(page);
  });

  it("normalizes legacy JSON without canvas to the default size", () => {
    const page = createValidPage();
    const legacyPage = {
      schemaVersion: page.schemaVersion,
      id: page.id,
      title: page.title,
      components: page.components,
    };

    expect(validatePageSchema(legacyPage, registry).canvas).toEqual({
      width: 1024,
      height: 768,
    });
  });

  it.each([
    { canvas: { width: 319, height: 768 }, label: "too narrow" },
    { canvas: { width: 3841, height: 768 }, label: "too wide" },
    { canvas: { width: 1024, height: 319 }, label: "too short" },
    { canvas: { width: 1024, height: 5001 }, label: "too tall" },
    { canvas: { width: 1024.5, height: 768 }, label: "fractional" },
  ])("rejects an invalid canvas: $label", ({ canvas }) => {
    expect(
      safeValidatePageSchema({ ...createValidPage(), canvas }, registry).success,
    ).toBe(false);
  });

  it("accepts valid absolute layout and rejects invalid coordinates", () => {
    const page = createValidPage();
    const component = page.components[0];
    if (component === undefined) {
      throw new Error("测试页面缺少 Container 节点");
    }
    const pageWithLayout: PageSchema = {
      ...page,
      components: [
        {
          ...component,
          layout: {
            mode: "absolute",
            x: 12,
            y: 20,
            zIndex: 0,
            width: 320,
            height: 200,
          },
        },
      ],
    };
    expect(validatePageSchema(pageWithLayout, registry)).toEqual(pageWithLayout);

    const invalidInput: unknown = {
      ...pageWithLayout,
      components: [
        {
          ...pageWithLayout.components[0],
          layout: { ...pageWithLayout.components[0]?.layout, x: -1 },
        },
      ],
    };
    expect(safeValidatePageSchema(invalidInput, registry).success).toBe(false);

    for (const zIndex of [-10_000, 1.5, 10_000]) {
      const invalidLayer: unknown = {
        ...pageWithLayout,
        components: [
          {
            ...pageWithLayout.components[0],
            layout: { ...pageWithLayout.components[0]?.layout, zIndex },
          },
        ],
      };
      expect(safeValidatePageSchema(invalidLayer, registry).success).toBe(false);
    }
  });

  it("rejects a root component outside the page canvas", () => {
    const page = createValidPage();
    const component = page.components[0];
    if (component === undefined) {
      throw new Error("测试页面缺少 Container 节点");
    }
    const result = safeValidatePageSchema(
      {
        ...page,
        components: [
          {
            ...component,
            layout: {
              mode: "absolute",
              x: 900,
              y: 20,
              width: 200,
              height: 200,
            },
          },
        ],
      },
      registry,
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "out_of_bounds",
            path: ["components", 0, "layout"],
          }),
        ]),
      );
    }
  });

  it("rejects a nested component outside its parent layout", () => {
    const page = createValidPage();
    const container = page.components[0];
    const button = container?.children[0];
    if (container === undefined || button === undefined) {
      throw new Error("测试页面缺少嵌套节点");
    }
    const result = safeValidatePageSchema(
      {
        ...page,
        components: [
          {
            ...container,
            layout: {
              mode: "absolute",
              x: 20,
              y: 20,
              width: 320,
              height: 200,
            },
            children: [
              {
                ...button,
                layout: {
                  mode: "absolute",
                  x: 250,
                  y: 20,
                  width: 120,
                  height: 36,
                },
              },
            ],
          },
        ],
      },
      registry,
    );

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "out_of_bounds",
            path: ["components", 0, "children", 0, "layout"],
          }),
        ]),
      );
    }
  });

  it("rejects duplicate IDs", () => {
    const page = createValidPage();
    page.components.push({
      id: "button-1",
      componentName: "Button",
      props: { text: "重复", disabled: false },
      children: [],
    });

    const result = safeValidatePageSchema(page, registry);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ code: "duplicate_id" }),
        ]),
      );
    }
  });

  it("rejects unknown materials and invalid props", () => {
    const page = createValidPage();
    page.components.push(
      {
        id: "unknown-1",
        componentName: "Unknown",
        props: {},
        children: [],
      },
      {
        id: "button-2",
        componentName: "Button",
        props: { text: 1, disabled: false },
        children: [],
      },
    );

    const result = safeValidatePageSchema(page, registry);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.issues.map((issue) => issue.code)).toEqual(
        expect.arrayContaining(["unknown_material", "invalid_props"]),
      );
    }
  });

  it("rejects unsupported material events", () => {
    const page = createValidPage();
    page.components[0]?.children.push({
      id: "button-2",
      componentName: "Button",
      props: { text: "按钮", disabled: false },
      events: {
        change: {
          kind: "customCode",
          source: "() => undefined",
        },
      },
      children: [],
    });

    const result = safeValidatePageSchema(page, registry);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ code: "unknown_event" }),
        ]),
      );
    }
  });

  it("accepts a component props linkage event with a valid target", () => {
    const page = createValidPage();
    const container = page.components[0];
    const source = container?.children[0];
    if (container === undefined || source === undefined) {
      throw new Error("测试页面缺少事件源节点");
    }
    const target = {
      id: "button-target",
      componentName: "Button",
      props: { text: "修改前", disabled: false },
      children: [],
    } satisfies PageSchema["components"][number];
    const linkedPage: PageSchema = {
      ...page,
      components: [
        {
          ...container,
          children: [
            {
              ...source,
              events: {
                click: {
                  kind: "action",
                  action: "setComponentProps",
                  args: {
                    targetId: target.id,
                    props: { text: "联动成功", disabled: true },
                  },
                },
              },
            },
            target,
          ],
        },
      ],
    };

    expect(validatePageSchema(linkedPage, registry)).toEqual(linkedPage);
  });

  it("accepts a component state toggle with a valid target property", () => {
    const page = createValidPage();
    const container = page.components[0];
    const source = container?.children[0];
    if (container === undefined || source === undefined) {
      throw new Error("测试页面缺少事件源节点");
    }
    const target = {
      id: "button-toggle-target",
      componentName: "Button",
      layout: { mode: "absolute", x: 160, y: 20, zIndex: 0 },
      props: { text: "切换前", disabled: false },
      children: [],
    } satisfies PageSchema["components"][number];
    const linkedPage: PageSchema = {
      ...page,
      components: [
        {
          ...container,
          children: [
            {
              ...source,
              events: {
                click: {
                  kind: "action",
                  action: "toggleComponentState",
                  args: {
                    targetId: target.id,
                    source: "props",
                    property: "disabled",
                    value: true,
                  },
                },
              },
            },
            target,
          ],
        },
      ],
    };

    expect(validatePageSchema(linkedPage, registry)).toEqual(linkedPage);
  });

  it("accepts ordered action sequences with layout and declared method commands", () => {
    const page = createValidPage();
    const container = page.components[0];
    const source = container?.children[0];
    if (container === undefined || source === undefined) {
      throw new Error("测试页面缺少事件源节点");
    }
    const target = {
      id: "button-sequence-target",
      componentName: "Button",
      layout: { mode: "absolute", x: 160, y: 20, zIndex: 0 },
      props: { text: "目标", disabled: false },
      children: [],
    } satisfies PageSchema["components"][number];
    const sequencePage: PageSchema = {
      ...page,
      components: [
        {
          ...container,
          children: [
            {
              ...source,
              events: {
                click: {
                  kind: "sequence",
                  actions: [
                    {
                      kind: "action",
                      action: "setComponentLayout",
                      args: {
                        targetId: target.id,
                        layout: { width: 180 },
                      },
                    },
                    {
                      kind: "action",
                      action: "invokeComponentMethod",
                      args: {
                        targetId: target.id,
                        method: "focus",
                        arguments: [],
                      },
                    },
                  ],
                },
              },
            },
            target,
          ],
        },
      ],
    };

    expect(validatePageSchema(sequencePage, registry)).toEqual(sequencePage);
  });

  it("rejects undeclared methods inside an action sequence with an exact path", () => {
    const page = createValidPage();
    const container = page.components[0];
    const source = container?.children[0];
    if (container === undefined || source === undefined) {
      throw new Error("测试页面缺少事件源节点");
    }
    const invalidPage: PageSchema = {
      ...page,
      components: [
        {
          ...container,
          children: [
            {
              ...source,
              events: {
                click: {
                  kind: "sequence",
                  actions: [
                    {
                      kind: "action",
                      action: "invokeComponentMethod",
                      args: {
                        targetId: source.id,
                        method: "missingMethod",
                        arguments: [],
                      },
                    },
                  ],
                },
              },
            },
          ],
        },
      ],
    };

    const result = safeValidatePageSchema(invalidPage, registry);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.issues).toContainEqual(
        expect.objectContaining({
          code: "invalid_event_method",
          path: [
            "components",
            0,
            "children",
            0,
            "events",
            "click",
            "actions",
            0,
            "args",
            "method",
          ],
        }),
      );
    }
  });

  it("rejects a linkage event whose target does not exist", () => {
    const page = createValidPage();
    const container = page.components[0];
    const source = container?.children[0];
    if (container === undefined || source === undefined) {
      throw new Error("测试页面缺少事件源节点");
    }
    const linkedPage: PageSchema = {
      ...page,
      components: [
        {
          ...container,
          children: [
            {
              ...source,
              events: {
                click: {
                  kind: "action",
                  action: "setComponentProps",
                  args: {
                    targetId: "missing-target",
                    props: { text: "不会应用" },
                  },
                },
              },
            },
          ],
        },
      ],
    };

    const result = safeValidatePageSchema(linkedPage, registry);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "invalid_event_target",
            path: [
              "components",
              0,
              "children",
              0,
              "events",
              "click",
              "args",
              "targetId",
            ],
          }),
        ]),
      );
    }
  });

  it("rejects linkage props that make the target material invalid", () => {
    const page = createValidPage();
    const container = page.components[0];
    const source = container?.children[0];
    if (container === undefined || source === undefined) {
      throw new Error("测试页面缺少事件源节点");
    }
    const target = {
      id: "button-target",
      componentName: "Button",
      props: { text: "修改前", disabled: false },
      children: [],
    } satisfies PageSchema["components"][number];
    const linkedPage: PageSchema = {
      ...page,
      components: [
        {
          ...container,
          children: [
            {
              ...source,
              events: {
                click: {
                  kind: "action",
                  action: "setComponentProps",
                  args: {
                    targetId: target.id,
                    props: { disabled: "不是布尔值" },
                  },
                },
              },
            },
            target,
          ],
        },
      ],
    };

    const result = safeValidatePageSchema(linkedPage, registry);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "invalid_event_props",
            path: [
              "components",
              0,
              "children",
              0,
              "events",
              "click",
              "args",
              "props",
              "disabled",
            ],
          }),
        ]),
      );
    }
  });

  it("rejects children on leaf materials", () => {
    const page = createValidPage();
    const button = page.components[0]?.children[0];
    if (button === undefined) {
      throw new Error("测试页面缺少 Button 节点");
    }

    button.children.push({
      id: "button-child",
      componentName: "Button",
      props: { text: "非法子节点", disabled: false },
      children: [],
    });

    const result = safeValidatePageSchema(page, registry);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "invalid_children",
            path: ["components", 0, "children", 0, "children"],
          }),
        ]),
      );
    }
  });

  it("rejects linkedNodes instead of silently dropping them", () => {
    const page = createValidPage();
    const input: unknown = {
      ...page,
      components: [
        {
          ...page.components[0],
          linkedNodes: { slot: "node-1" },
        },
      ],
    };

    expect(() => validatePageSchema(input, registry)).toThrow(
      PageSchemaValidationError,
    );
  });

  it("collects unique material names from a nested tree", () => {
    expect([...collectMaterialNames(createValidPage())]).toEqual([
      "Container",
      "Button",
    ]);
  });
});
