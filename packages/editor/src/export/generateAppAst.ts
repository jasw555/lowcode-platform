import generate from "@babel/generator";
import * as t from "@babel/types";
import { getEventSteps } from "@low-code/core";
import type {
  ComponentLayout,
  ComponentLayoutPatch,
  EventStep,
  JsonObject,
  JsonValue,
  MaterialMeta,
  MaterialMethodConfig,
  PageSchema,
  ProjectRoute,
} from "@low-code/core";

import {
  buildExportIntermediateRepresentation,
  type ExportAppIR,
  type ExportEventIR,
  type ExportNodeIR,
} from "./buildExportIntermediateRepresentation";
import { parseEventCode } from "./parseEventCode";

interface CustomHandlerIR {
  readonly eventName: string;
  readonly key: string;
  readonly name: string;
  readonly nodeId: string;
  readonly source: string;
}

interface CustomHandlerRegistry {
  readonly byKey: ReadonlyMap<string, string>;
  readonly handlers: readonly CustomHandlerIR[];
}

function jsonObjectToProperties(value: JsonObject): t.ObjectProperty[] {
  return Object.entries(value).map(([key, item]) =>
    t.objectProperty(
      key !== "__proto__" && t.isValidIdentifier(key) ? t.identifier(key) : t.stringLiteral(key),
      jsonValueToExpression(item),
      key === "__proto__",
    ),
  );
}

function jsonValueToExpression(value: JsonValue): t.Expression {
  if (value === null) return t.nullLiteral();
  if (typeof value === "string") return t.stringLiteral(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error("源码导出失败：JSON 数字必须是有限值");
    }
    return t.valueToNode(value);
  }
  if (typeof value === "boolean") return t.booleanLiteral(value);
  if (Array.isArray(value)) {
    return t.arrayExpression(value.map((item) => jsonValueToExpression(item)));
  }
  return t.objectExpression(jsonObjectToProperties(value));
}

function layoutPatchToJson(patch: ComponentLayoutPatch): JsonObject {
  return {
    ...(patch.x === undefined ? {} : { x: patch.x }),
    ...(patch.y === undefined ? {} : { y: patch.y }),
    ...(patch.zIndex === undefined ? {} : { zIndex: patch.zIndex }),
    ...(patch.opacity === undefined ? {} : { opacity: patch.opacity }),
    ...(patch.width === undefined ? {} : { width: patch.width }),
    ...(patch.height === undefined ? {} : { height: patch.height }),
  };
}

function layoutToJson(layout: ComponentLayout): JsonObject {
  return {
    mode: layout.mode,
    x: layout.x,
    y: layout.y,
    ...(layout.zIndex === undefined ? {} : { zIndex: layout.zIndex }),
    ...(layout.opacity === undefined ? {} : { opacity: layout.opacity }),
    ...(layout.width === undefined ? {} : { width: layout.width }),
    ...(layout.height === undefined ? {} : { height: layout.height }),
  };
}

function methodToJson(method: MaterialMethodConfig): JsonObject {
  return {
    description: method.description,
    label: method.label,
    name: method.name,
    parameters: method.parameters.map((parameter) => ({
      label: parameter.label,
      name: parameter.name,
      type: parameter.type,
      ...(parameter.required === undefined
        ? {}
        : { required: parameter.required }),
    })),
    returns: method.returns,
  };
}

function runtimeCall(method: string, args: readonly t.Expression[]): t.CallExpression {
  return t.callExpression(
    t.memberExpression(t.identifier("runtime"), t.identifier(method)),
    [...args],
  );
}

function componentCommandCall(
  method: string,
  args: readonly t.Expression[],
): t.CallExpression {
  return t.callExpression(
    t.memberExpression(
      t.memberExpression(t.identifier("context"), t.identifier("components")),
      t.identifier(method),
    ),
    [...args],
  );
}

function structuredStepStatement(step: Exclude<EventStep, { kind: "customCode" }>): t.Statement {
  if (step.action === "navigatePage") {
    return t.expressionStatement(t.callExpression(
      t.memberExpression(t.memberExpression(t.identifier("context"), t.identifier("router")), t.identifier("navigateTo")),
      [t.stringLiteral(step.args.pageId), jsonValueToExpression({ replace: step.args.replace ?? false })],
    ));
  }
  if (step.action === "alert") {
    return t.expressionStatement(
      t.callExpression(
        t.memberExpression(t.identifier("window"), t.identifier("alert")),
        [t.stringLiteral(step.args.message)],
      ),
    );
  }
  if (step.action === "setComponentProps") {
    return t.expressionStatement(
      componentCommandCall("setProps", [
        t.stringLiteral(step.args.targetId),
        jsonValueToExpression(step.args.props),
      ]),
    );
  }
  if (step.action === "setComponentLayout") {
    return t.expressionStatement(
      componentCommandCall("setLayout", [
        t.stringLiteral(step.args.targetId),
        jsonValueToExpression(layoutPatchToJson(step.args.layout)),
      ]),
    );
  }
  if (step.action === "invokeComponentMethod") {
    return t.expressionStatement(
      componentCommandCall("invoke", [
        t.stringLiteral(step.args.targetId),
        t.stringLiteral(step.args.method),
        t.arrayExpression(
          step.args.arguments.map((argument) => jsonValueToExpression(argument)),
        ),
      ]),
    );
  }
  return t.expressionStatement(
    step.args.source === "props"
      ? componentCommandCall("toggleProp", [
          t.stringLiteral(step.args.targetId),
          t.stringLiteral(step.args.property),
          jsonValueToExpression(step.args.value),
        ])
      : componentCommandCall("toggleLayout", [
          t.stringLiteral(step.args.targetId),
          t.stringLiteral(step.args.property),
          jsonValueToExpression(step.args.value),
        ]),
  );
}

function customHandlerKey(
  nodeId: string,
  eventName: string,
  stepIndex: number,
): string {
  return `${nodeId}\u0000${eventName}\u0000${stepIndex}`;
}

function collectCustomHandlers(nodes: readonly ExportNodeIR[]): CustomHandlerRegistry {
  const handlers: CustomHandlerIR[] = [];
  const byKey = new Map<string, string>();

  const visit = (node: ExportNodeIR): void => {
    for (const event of node.events) {
      getEventSteps(event.binding).forEach((step, stepIndex) => {
        if (step.kind !== "customCode") return;
        const key = customHandlerKey(node.id, event.eventName, stepIndex);
        const name = `customEvent${handlers.length + 1}`;
        handlers.push({
          eventName: event.eventName,
          key,
          name,
          nodeId: node.id,
          source: step.source,
        });
        byKey.set(key, name);
      });
    }
    node.children.forEach(visit);
  };
  nodes.forEach(visit);
  return { byKey, handlers };
}

function createCustomHandlerDeclaration(
  handler: CustomHandlerIR,
): t.VariableDeclaration {
  let expression: t.ArrowFunctionExpression;
  try {
    expression = parseEventCode(handler.source);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "未知解析错误";
    throw new Error(
      `源码导出失败：节点 ${handler.nodeId} 的事件 ${handler.eventName} 无效：${message}`,
      { cause: error },
    );
  }
  const identifier = t.identifier(handler.name);
  identifier.typeAnnotation = t.tsTypeAnnotation(
    t.tsTypeReference(t.identifier("CustomEventHandler")),
  );
  return t.variableDeclaration("const", [
    t.variableDeclarator(identifier, expression),
  ]);
}

function eventToExpression(
  nodeId: string,
  event: ExportEventIR,
  customHandlers: CustomHandlerRegistry,
): t.ArrowFunctionExpression {
  const steps = getEventSteps(event.binding);
  const statements: t.Statement[] = [
    t.variableDeclaration("const", [
      t.variableDeclarator(
        t.identifier("context"),
        runtimeCall("createEventContext", [
          t.stringLiteral(nodeId),
          t.stringLiteral(event.eventName),
        ]),
      ),
    ]),
  ];

  const callbacks = steps.map((step, stepIndex): t.ArrowFunctionExpression => {
    if (step.kind === "action") {
      return t.arrowFunctionExpression([], t.blockStatement([structuredStepStatement(step)]));
    }
    const handlerName = customHandlers.byKey.get(
      customHandlerKey(nodeId, event.eventName, stepIndex),
    );
    if (handlerName === undefined) {
      throw new Error(
        `源码导出失败：节点 ${nodeId} 的事件 ${event.eventName} 缺少自定义函数`,
      );
    }
    const call = t.callExpression(t.identifier(handlerName), [
      t.identifier("event"),
      t.identifier("context"),
    ]);
    return t.arrowFunctionExpression([], call);
  });
  statements.push(t.returnStatement(runtimeCall("runEvent", [
    t.identifier("context"), t.arrayExpression(callbacks),
  ])));

  return t.arrowFunctionExpression(
    [t.identifier("event")],
    t.blockStatement(statements),
  );
}

function createPropsExpression(node: ExportNodeIR): t.CallExpression {
  const call = runtimeCall("getProps", [t.stringLiteral(node.id)]);
  call.typeArguments = t.tsTypeParameterInstantiation([
    t.tsTypeReference(
      t.identifier("ComponentProps"),
      t.tsTypeParameterInstantiation([
        t.tsTypeQuery(t.identifier(node.exportName)),
      ]),
    ),
  ]);
  return call;
}

function componentToJsx(
  node: ExportNodeIR,
  customHandlers: CustomHandlerRegistry,
): t.JSXElement {
  if (!/^[A-Z][A-Za-z0-9_$]*$/.test(node.exportName)) {
    throw new Error(`源码导出失败：非法组件导出名 ${node.exportName}`);
  }
  const attributes: Array<t.JSXAttribute | t.JSXSpreadAttribute> = [
    t.jsxSpreadAttribute(createPropsExpression(node)),
    ...(node.layout === undefined ? [] : [t.jsxAttribute(
      t.jsxIdentifier("style"),
      t.jsxExpressionContainer(runtimeCall("getContentStyle", [t.stringLiteral(node.id)])),
    )]),
    t.jsxAttribute(
      t.jsxIdentifier("ref"),
      t.jsxExpressionContainer(
        runtimeCall("getRef", [t.stringLiteral(node.id)]),
      ),
    ),
    ...node.events.map((event) =>
      t.jsxAttribute(
        t.jsxIdentifier(event.propName),
        t.jsxExpressionContainer(
          eventToExpression(node.id, event, customHandlers),
        ),
      ),
    ),
  ];
  const children = node.children.map((child) =>
    componentToJsx(child, customHandlers),
  );
  const selfClosing = children.length === 0;
  const tag = t.jsxIdentifier(node.exportName);
  const component = t.jsxElement(
    t.jsxOpeningElement(tag, attributes, selfClosing),
    selfClosing ? null : t.jsxClosingElement(t.jsxIdentifier(node.exportName)),
    children,
  );
  if (node.layout === undefined) return component;

  return t.jsxElement(
    t.jsxOpeningElement(
      t.jsxIdentifier("div"),
      [
        t.jsxAttribute(
          t.jsxIdentifier("style"),
          t.jsxExpressionContainer(
            runtimeCall("getStyle", [t.stringLiteral(node.id)]),
          ),
        ),
      ],
      false,
    ),
    t.jsxClosingElement(t.jsxIdentifier("div")),
    [component],
  );
}

function createInitialState(nodes: readonly ExportNodeIR[]): t.ObjectExpression {
  const properties: t.ObjectProperty[] = [];
  const visit = (node: ExportNodeIR): void => {
    properties.push(
      t.objectProperty(
        t.stringLiteral(node.id),
        t.objectExpression([
          t.objectProperty(
            t.identifier("props"),
            jsonValueToExpression(node.props),
          ),
          ...(node.layout === undefined
            ? []
            : [
                t.objectProperty(
                  t.identifier("layout"),
                  jsonValueToExpression(layoutToJson(node.layout)),
                ),
              ]),
          t.objectProperty(
            t.identifier("methods"),
            t.arrayExpression(
              node.methods.map((method) =>
                jsonValueToExpression(methodToJson(method)),
              ),
            ),
          ),
        ]),
        // 对象字面量的 __proto__ 有特殊原型语义，计算属性才能保留合法的 DSL ID。
        node.id === "__proto__",
      ),
    );
    node.children.forEach(visit);
  };
  nodes.forEach(visit);
  return t.objectExpression(properties);
}

function createRootJsx(
  ir: ExportAppIR,
  customHandlers: CustomHandlerRegistry,
): t.JSXElement {
  const children: Array<t.JSXElement | t.JSXExpressionContainer> = ir.nodes.map((node) =>
    componentToJsx(node, customHandlers),
  );
  children.unshift(t.jsxExpressionContainer(runtimeCall("renderError", [])));
  return t.jsxElement(
    t.jsxOpeningElement(
      t.jsxIdentifier("main"),
      [
        t.jsxAttribute(
          t.jsxIdentifier("style"),
          t.jsxExpressionContainer(
            jsonValueToExpression({
              background: "#ffffff",
              height: ir.canvas.height,
              isolation: "isolate",
              overflow: "hidden",
              position: "relative",
              width: ir.canvas.width,
            }),
          ),
        ),
      ],
      children.length === 0,
    ),
    children.length === 0
      ? null
      : t.jsxClosingElement(t.jsxIdentifier("main")),
    children,
  );
}

function createProgram(ir: ExportAppIR, routes: readonly ProjectRoute[]): t.Program {
  const customHandlers = collectCustomHandlers(ir.nodes);
  const reactTypeImport = t.importDeclaration(
    [
      t.importSpecifier(t.identifier("ComponentProps"), t.identifier("ComponentProps")),
      t.importSpecifier(t.identifier("JSX"), t.identifier("JSX")),
    ],
    t.stringLiteral("react"),
  );
  reactTypeImport.importKind = "type";
  const runtimeTypeImports = customHandlers.handlers.length === 0
    ? []
    : [
        (() => {
          const declaration = t.importDeclaration(
            [
              t.importSpecifier(
                t.identifier("CustomEventHandler"),
                t.identifier("CustomEventHandler"),
              ),
            ],
            t.stringLiteral("./lowCodeRuntime"),
          );
          declaration.importKind = "type";
          return declaration;
        })(),
      ];
  const materialImports = ir.materials.map((material) =>
    t.importDeclaration(
      [
        t.importSpecifier(
          t.identifier(material.exportName),
          t.identifier(material.exportName),
        ),
      ],
      t.stringLiteral(`./components/${material.fileBaseName}`),
    ),
  );
  const runtimeDeclaration = t.variableDeclaration("const", [
    t.variableDeclarator(
      t.identifier("runtime"),
      t.callExpression(t.identifier("useLowCodeRuntime"), [
        createInitialState(ir.nodes),
        jsonValueToExpression(routes.map(({ pageId, path, title }) => ({ pageId, path, title }))),
      ]),
    ),
  ]);
  const appFunction = t.functionDeclaration(
    t.identifier("App"),
    [],
    t.blockStatement([
      runtimeDeclaration,
      t.returnStatement(createRootJsx(ir, customHandlers)),
    ]),
  );
  appFunction.returnType = t.tsTypeAnnotation(
    t.tsTypeReference(
      t.tsQualifiedName(t.identifier("JSX"), t.identifier("Element")),
    ),
  );

  return t.program([
    t.importDeclaration(
      [
        t.importSpecifier(
          t.identifier("useLowCodeRuntime"),
          t.identifier("useLowCodeRuntime"),
        ),
      ],
      t.stringLiteral("./lowCodeRuntime"),
    ),
    ...runtimeTypeImports,
    reactTypeImport,
    ...materialImports,
    ...customHandlers.handlers.map(createCustomHandlerDeclaration),
    t.exportNamedDeclaration(appFunction),
  ]);
}

/**
 * 先将完整页面校验为 IR，再生成 TSX AST；JSON 与事件源码分别走字面量和函数解析。
 * 不拼接用户字符串为 JSX，避免引号、尖括号及特殊对象键改变源码含义。
 */
export function generateAppSource(
  page: PageSchema,
  registry: Readonly<Record<string, MaterialMeta>>,
  routes: readonly ProjectRoute[] = [{ pageId: page.id, path: "/", title: page.title }],
): string {
  const ir = buildExportIntermediateRepresentation(page, registry);
  return `${generate(createProgram(ir, routes), { comments: false, retainLines: false }).code}\n`;
}
