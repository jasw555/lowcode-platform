import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import {
  eventBindingSchema,
  jsonValueSchema,
  validateMaterialMethodArguments,
  type ActionSequence,
  type AlertAction,
  type CustomCodeAction,
  type EventStep,
  type InvokeComponentMethodAction,
  type NavigatePageAction,
  type JsonObject,
  type JsonPrimitive,
  type JsonValue,
  type MaterialMethodConfig,
  type PropSetterConfig,
  type SetComponentPropsAction,
  type ToggleComponentStateAction,
} from "@low-code/core";
import { useEditorNode, useEditorSnapshot } from "@low-code/editor-engine";
import { getMaterialMeta } from "@low-code/materials";
import { Alert, Button, Input, Select, Space, Typography } from "antd";
import { useMemo, useState } from "react";

import type { SetterControlProps } from "./types";
import { useEventEditorHost } from "./eventEditorContext";

type EventMode =
  | "none"
  | "navigatePage"
  | "alert"
  | "setComponentProps"
  | "toggleComponentState"
  | "invokeComponentMethod"
  | "sequence"
  | "customCode";

type TargetPropertyMode = "setComponentProps" | "toggleComponentState";

type TargetPropertySource = "props" | "layout";

interface EventTargetNode {
  readonly componentName: string;
  readonly defaultProps: JsonObject;
  readonly displayName: string;
  readonly id: string;
  readonly layoutZIndex: number;
  readonly methods: readonly MaterialMethodConfig[];
  readonly properties: readonly PropSetterConfig[];
  readonly props: Readonly<Record<string, unknown>>;
}

interface TargetProperty {
  readonly config: PropSetterConfig;
  readonly source: TargetPropertySource;
}

const LAYOUT_Z_INDEX_CONFIG: PropSetterConfig = {
  propName: "zIndex",
  label: "图层层级",
  setter: "NumberSetter",
  min: -9_999,
  max: 9_999,
  step: 1,
};

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readJsonValue(value: unknown): JsonValue | undefined {
  const result = jsonValueSchema.safeParse(value);
  return result.success ? result.data : undefined;
}

function readJsonPrimitive(value: unknown): JsonPrimitive | undefined {
  return value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value))
    ? value
    : undefined;
}

function isAlertAction(value: SetterControlProps["value"]): value is AlertAction {
  return (
    isRecord(value) &&
    value.kind === "action" &&
    value.action === "alert"
  );
}

function isSetComponentPropsAction(
  value: SetterControlProps["value"],
): value is SetComponentPropsAction {
  return (
    isRecord(value) &&
    value.kind === "action" &&
    value.action === "setComponentProps"
  );
}

function isToggleComponentStateAction(
  value: SetterControlProps["value"],
): value is ToggleComponentStateAction {
  return (
    isRecord(value) &&
    value.kind === "action" &&
    value.action === "toggleComponentState"
  );
}

function isCustomCodeAction(
  value: SetterControlProps["value"],
): value is CustomCodeAction {
  return isRecord(value) && value.kind === "customCode";
}

function isNavigatePageAction(value: SetterControlProps["value"]): value is NavigatePageAction {
  return isRecord(value) && value.kind === "action" && value.action === "navigatePage";
}

function isActionSequence(
  value: SetterControlProps["value"],
): value is ActionSequence {
  return isRecord(value) && value.kind === "sequence";
}

function isInvokeComponentMethodAction(
  value: SetterControlProps["value"],
): value is InvokeComponentMethodAction {
  return (
    isRecord(value) &&
    value.kind === "action" &&
    value.action === "invokeComponentMethod"
  );
}

function readEventStep(value: SetterControlProps["value"]): EventStep | undefined {
  if (isCustomCodeAction(value) && typeof value.source === "string") {
    return value;
  }
  const result = eventBindingSchema.safeParse(value);
  return result.success && result.data.kind !== "sequence"
    ? result.data
    : undefined;
}

function getTargetPropertyValue(
  target: EventTargetNode,
  config: PropSetterConfig,
): JsonValue {
  return (
    readJsonValue(target.props[config.propName]) ??
    readJsonValue(target.defaultProps[config.propName]) ??
    null
  );
}

function getTargetProperties(
  target: EventTargetNode,
  mode: TargetPropertyMode,
): readonly TargetProperty[] {
  const materialProperties = target.properties.map((config) => ({
    config,
    source: "props" as const,
  }));

  return mode === "toggleComponentState"
    ? [
        // 切换协议只比较 JSON 基础值；数组和对象应使用“设置组件属性”。
        ...materialProperties.filter(({ config }) =>
          readJsonPrimitive(getTargetPropertyValue(target, config)) !== undefined,
        ),
        { config: LAYOUT_Z_INDEX_CONFIG, source: "layout" as const },
      ]
    : materialProperties;
}

function getPropertyKey(property: TargetProperty): string {
  return `${property.source}:${property.config.propName}`;
}

function createSetComponentPropsAction(
  target: EventTargetNode,
  property: TargetProperty,
): SetComponentPropsAction {
  return {
    kind: "action",
    action: "setComponentProps",
    args: {
      targetId: target.id,
      props: {
        [property.config.propName]: getTargetPropertyValue(
          target,
          property.config,
        ),
      },
    },
  };
}

function createToggleComponentStateAction(
  target: EventTargetNode,
  property: TargetProperty,
): ToggleComponentStateAction {
  if (property.source === "layout") {
    return {
      kind: "action",
      action: "toggleComponentState",
      args: {
        targetId: target.id,
        source: "layout",
        property: "zIndex",
        value: target.layoutZIndex,
      },
    };
  }

  return {
    kind: "action",
    action: "toggleComponentState",
    args: {
      targetId: target.id,
      source: "props",
      property: property.config.propName,
      value:
        readJsonPrimitive(getTargetPropertyValue(target, property.config)) ??
        null,
    },
  };
}

function createTargetAction(
  mode: TargetPropertyMode,
  target: EventTargetNode,
  property: TargetProperty,
): SetComponentPropsAction | ToggleComponentStateAction {
  return mode === "toggleComponentState"
    ? createToggleComponentStateAction(target, property)
    : createSetComponentPropsAction(target, property);
}

interface MethodArgumentsSetterProps {
  readonly action: InvokeComponentMethodAction;
  readonly method: MaterialMethodConfig;
  readonly onChange: (action: InvokeComponentMethodAction) => void;
  readonly disabled?: boolean;
}

function MethodArgumentsSetter({
  action,
  method,
  onChange,
  disabled = false,
}: MethodArgumentsSetterProps): React.JSX.Element {
  const serializedArguments = JSON.stringify(action.args.arguments, null, 2);
  const [source, setSource] = useState(serializedArguments);
  const [error, setError] = useState<string | null>(null);
  const [committedArguments, setCommittedArguments] = useState(serializedArguments);

  // 区分本次输入的回传与外部历史恢复，既保留 JSON 编辑格式，又清除过期草稿和错误。
  if (committedArguments !== serializedArguments) {
    setCommittedArguments(serializedArguments);
    setSource(serializedArguments);
    setError(null);
  }

  return (
    <Space direction="vertical" size={4} style={{ display: "flex" }}>
      <Input.TextArea
        aria-label="组件方法参数"
        autoSize={{ minRows: 2, maxRows: 6 }}
        disabled={disabled}
        value={source}
        onChange={(event) => {
          const nextSource = event.target.value;
          setSource(nextSource);
          try {
            const input: unknown = JSON.parse(nextSource);
            const result = jsonValueSchema.array().safeParse(input);
            if (
              !result.success ||
              !validateMaterialMethodArguments(method, result.data)
            ) {
              setError("参数必须是符合方法描述的 JSON 数组");
              return;
            }
            setError(null);
            setCommittedArguments(JSON.stringify(result.data, null, 2));
            onChange({
              ...action,
              args: { ...action.args, arguments: result.data },
            });
          } catch {
            setError("参数不是合法 JSON");
          }
        }}
      />
      {error === null ? null : (
        <Typography.Text type="danger">{error}</Typography.Text>
      )}
    </Space>
  );
}

export interface EventSetterProps extends SetterControlProps {
  readonly allowSequence?: boolean;
}

function getEventMode(value: SetterControlProps["value"]): EventMode {
  if (isAlertAction(value)) return "alert";
  if (isNavigatePageAction(value)) return "navigatePage";
  if (isSetComponentPropsAction(value)) return "setComponentProps";
  if (isToggleComponentStateAction(value)) return "toggleComponentState";
  if (isInvokeComponentMethodAction(value)) return "invokeComponentMethod";
  if (isActionSequence(value)) return "sequence";
  if (isCustomCodeAction(value)) return "customCode";
  return "none";
}

/**
 * 将 Meta 中声明的目标、属性及方法映射为结构化事件绑定。
 * 非法 JSON 参数留在本地草稿中；只有通过方法契约校验的值才交给外层写入历史。
 * 序列复用同一设置器并禁止再嵌套序列，disabled 必须覆盖全部子编辑入口。
 */
export function EventSetter({
  config,
  value,
  onChange,
  disabled,
  renderPropSetter,
  allowSequence = true,
}: EventSetterProps): React.JSX.Element {
  const { id: currentNodeId } = useEditorNode();
  const { routes, renderFunctionEditor } = useEventEditorHost();
  const { nodes } = useEditorSnapshot();
  const targetNodes = useMemo(
    () => Array.from(nodes.entries()).flatMap<EventTargetNode>(
      ([nodeId, node]) => {
        if (nodeId === currentNodeId) {
          return [];
        }

        const meta = getMaterialMeta(node.componentName);
        if (meta === undefined) {
          return [];
        }

        return [
          {
            componentName: meta.componentName,
            defaultProps: meta.defaultProps,
            displayName: node.displayName,
            id: nodeId,
            layoutZIndex: node.layout?.zIndex ?? 0,
            methods: meta.methods,
            properties: meta.propsConfig,
            props: node.props,
          },
        ];
      },
    ),
    [currentNodeId, nodes],
  );
  const setPropsAction = isSetComponentPropsAction(value) ? value : null;
  const toggleStateAction = isToggleComponentStateAction(value) ? value : null;
  const propertyAction = setPropsAction ?? toggleStateAction;
  const propertyMode: TargetPropertyMode | null =
    setPropsAction !== null
      ? "setComponentProps"
      : toggleStateAction !== null
        ? "toggleComponentState"
        : null;
  const invokeAction = isInvokeComponentMethodAction(value) ? value : null;
  const sequence = isActionSequence(value) ? value : null;
  const mode = getEventMode(value);
  const selectedTarget = targetNodes.find(
    (target) => target.id === (propertyAction ?? invokeAction)?.args.targetId,
  );
  const targetProperties =
    selectedTarget === undefined || propertyAction === null
      ? []
      : getTargetProperties(
          selectedTarget,
          setPropsAction === null
            ? "toggleComponentState"
            : "setComponentProps",
        );
  const selectedProperty = targetProperties.find((property) => {
    if (setPropsAction !== null) {
      return (
        property.source === "props" &&
        property.config.propName === Object.keys(setPropsAction.args.props)[0]
      );
    }
    return (
      toggleStateAction !== null &&
      property.source === toggleStateAction.args.source &&
      property.config.propName === toggleStateAction.args.property
    );
  });

  const selectMode = (nextMode: EventMode): void => {
    if (nextMode === "navigatePage") {
      const route = routes[0];
      if (route !== undefined) onChange({ kind: "action", action: "navigatePage", args: { pageId: route.pageId, replace: false } });
      return;
    }
    if (nextMode === "alert") {
      onChange({ kind: "action", action: "alert", args: { message: "" } });
      return;
    }

    if (
      nextMode === "setComponentProps" ||
      nextMode === "toggleComponentState"
    ) {
      const firstTarget = targetNodes[0];
      const firstProperty =
        firstTarget === undefined
          ? undefined
          : getTargetProperties(firstTarget, nextMode)[0];
      if (firstTarget !== undefined && firstProperty !== undefined) {
        onChange(createTargetAction(nextMode, firstTarget, firstProperty));
      }
      return;
    }

    if (nextMode === "invokeComponentMethod") {
      const target = targetNodes.find((candidate) => candidate.methods.length > 0);
      const method = target?.methods[0];
      if (target !== undefined && method !== undefined) {
        onChange({
          kind: "action",
          action: "invokeComponentMethod",
          args: { targetId: target.id, method: method.name, arguments: [] },
        });
      }
      return;
    }

    if (nextMode === "sequence" && allowSequence) {
      onChange({
        kind: "sequence",
        actions: [{ kind: "action", action: "alert", args: { message: "" } }],
      });
      return;
    }

    if (nextMode === "customCode") {
      onChange({ kind: "customCode", source: "() => {}" });
      return;
    }

    onChange(undefined);
  };

  return (
    <Space direction="vertical" size={8} style={{ display: "flex" }}>
      <Select<EventMode>
        {...(disabled === undefined ? {} : { disabled })}
        aria-label="事件类型"
        options={[
          { label: "未绑定", value: "none" },
          { label: "弹窗提示", value: "alert" },
          { label: "页面跳转", value: "navigatePage", disabled: routes.length === 0 },
          {
            disabled: targetNodes.length === 0,
            label: "设置组件属性",
            value: "setComponentProps",
          },
          {
            disabled: targetNodes.length === 0,
            label: "切换组件状态",
            value: "toggleComponentState",
          },
          {
            disabled: !targetNodes.some((target) => target.methods.length > 0),
            label: "调用组件方法",
            value: "invokeComponentMethod",
          },
          ...(allowSequence
            ? [{ label: "动作序列", value: "sequence" as const }]
            : []),
          { label: "自定义函数", value: "customCode" },
        ]}
        value={mode}
        onChange={selectMode}
      />

      {isNavigatePageAction(value) ? (
        <Space direction="vertical" style={{ display: "flex" }}>
          <Select
            aria-label="目标页面"
            disabled={disabled ?? false}
            value={value.args.pageId}
            options={routes.map((route) => ({ value: route.pageId, label: `${route.title || "未命名页面"}（${route.path}）` }))}
            onChange={(pageId: string) => onChange({ ...value, args: { ...value.args, pageId } })}
          />
          <Select
            aria-label="跳转方式"
            disabled={disabled ?? false}
            value={value.args.replace === true ? "replace" : "push"}
            options={[{ value: "push", label: "打开页面（可后退）" }, { value: "replace", label: "替换当前历史记录" }]}
            onChange={(mode: string) => onChange({ ...value, args: { ...value.args, replace: mode === "replace" } })}
          />
          {routes.some((route) => route.pageId === value.args.pageId) ? null : <Alert type="error" message="目标页面不存在，请重新选择" />}
        </Space>
      ) : null}

      {isAlertAction(value) ? (
        <Input
          {...(disabled === undefined ? {} : { disabled })}
          placeholder="请输入提示内容"
          value={value.args.message}
          onChange={(event) =>
            onChange({
              kind: "action",
              action: "alert",
              args: { message: event.target.value },
            })
          }
        />
      ) : null}

      {propertyAction !== null ? (
        selectedTarget === undefined ? (
          <Alert message="联动目标不存在，请重新选择事件类型" showIcon type="error" />
        ) : (
          <Space direction="vertical" size={6} style={{ display: "flex" }}>
            <Typography.Text type="secondary">目标组件</Typography.Text>
            <Select<string>
              {...(disabled === undefined ? {} : { disabled })}
              aria-label="联动目标组件"
              options={targetNodes.map((target) => ({
                label: `${target.displayName} · ${target.id}`,
                value: target.id,
              }))}
              value={selectedTarget.id}
              onChange={(targetId) => {
                const target = targetNodes.find((item) => item.id === targetId);
                const property =
                  target === undefined || propertyMode === null
                    ? undefined
                    : getTargetProperties(target, propertyMode)[0];
                if (
                  target !== undefined &&
                  property !== undefined &&
                  propertyMode !== null
                ) {
                  onChange(createTargetAction(propertyMode, target, property));
                }
              }}
            />

            <Typography.Text type="secondary">目标属性</Typography.Text>
            <Select<string>
              {...(disabled === undefined ? {} : { disabled })}
              aria-label="联动目标属性"
              options={targetProperties.map((property) => ({
                label:
                  property.source === "layout"
                    ? `布局 · ${property.config.label}`
                    : property.config.label,
                value: getPropertyKey(property),
              }))}
              value={
                selectedProperty === undefined
                  ? null
                  : getPropertyKey(selectedProperty)
              }
              onChange={(propertyKey) => {
                const property = targetProperties.find(
                  (candidate) => getPropertyKey(candidate) === propertyKey,
                );
                if (property !== undefined && propertyMode !== null) {
                  onChange(
                    createTargetAction(propertyMode, selectedTarget, property),
                  );
                }
              }}
            />

            {selectedProperty === undefined || renderPropSetter === undefined ? (
              <Alert message="目标属性设置器不可用" showIcon type="warning" />
            ) : (
              <>
                <Typography.Text type="secondary">
                  {toggleStateAction === null ? "目标值" : "切换值"}
                </Typography.Text>
                {renderPropSetter({
                  config: selectedProperty.config,
                  value:
                    setPropsAction === null
                      ? toggleStateAction?.args.value
                      : readJsonValue(
                          setPropsAction.args.props[
                            selectedProperty.config.propName
                          ],
                        ),
                  onChange: (nextValue) => {
                    if (nextValue === undefined) {
                      return;
                    }
                    if (setPropsAction !== null) {
                      onChange({
                        kind: "action",
                        action: "setComponentProps",
                        args: {
                          targetId: selectedTarget.id,
                          props: {
                            [selectedProperty.config.propName]: nextValue,
                          },
                        },
                      });
                      return;
                    }

                    const primitiveValue = readJsonPrimitive(nextValue);
                    if (primitiveValue === undefined) {
                      return;
                    }
                    onChange(
                      selectedProperty.source === "layout"
                        ? {
                            kind: "action",
                            action: "toggleComponentState",
                            args: {
                              targetId: selectedTarget.id,
                              source: "layout",
                              property: "zIndex",
                              value:
                                typeof primitiveValue === "number"
                                  ? primitiveValue
                                  : selectedTarget.layoutZIndex,
                            },
                          }
                        : {
                            kind: "action",
                            action: "toggleComponentState",
                            args: {
                              targetId: selectedTarget.id,
                              source: "props",
                              property: selectedProperty.config.propName,
                              value: primitiveValue,
                            },
                          },
                    );
                  },
                  ...(disabled === undefined ? {} : { disabled }),
                })}
                {toggleStateAction === null ? null : (
                  <Typography.Text type="secondary">
                    再次点击按钮会恢复该组件的设计值
                  </Typography.Text>
                )}
              </>
            )}
          </Space>
        )
      ) : null}

      {invokeAction !== null ? (
        selectedTarget === undefined ? (
          <Alert message="方法目标不存在，请重新选择事件类型" showIcon type="error" />
        ) : (
          <Space direction="vertical" size={6} style={{ display: "flex" }}>
            <Typography.Text type="secondary">目标组件</Typography.Text>
            <Select<string>
              aria-label="方法目标组件"
              {...(disabled === undefined ? {} : { disabled })}
              options={targetNodes
                .filter((target) => target.methods.length > 0)
                .map((target) => ({
                  label: `${target.displayName} · ${target.id}`,
                  value: target.id,
                }))}
              value={selectedTarget.id}
              onChange={(targetId) => {
                const target = targetNodes.find(
                  (candidate) => candidate.id === targetId,
                );
                const method = target?.methods[0];
                if (target !== undefined && method !== undefined) {
                  onChange({
                    kind: "action",
                    action: "invokeComponentMethod",
                    args: {
                      targetId: target.id,
                      method: method.name,
                      arguments: [],
                    },
                  });
                }
              }}
            />
            <Typography.Text type="secondary">组件方法</Typography.Text>
            <Select<string>
              aria-label="组件方法"
              {...(disabled === undefined ? {} : { disabled })}
              options={selectedTarget.methods.map((method) => ({
                label: method.label,
                value: method.name,
              }))}
              value={invokeAction.args.method}
              onChange={(methodName) => {
                const method = selectedTarget.methods.find(
                  (candidate) => candidate.name === methodName,
                );
                if (method !== undefined) {
                  onChange({
                    ...invokeAction,
                    args: {
                      ...invokeAction.args,
                      method: method.name,
                      arguments: [],
                    },
                  });
                }
              }}
            />
            {(() => {
              const method = selectedTarget.methods.find(
                (candidate) => candidate.name === invokeAction.args.method,
              );
              return method === undefined ? (
                <Alert message="目标方法未在物料 Meta 中声明" showIcon type="error" />
              ) : (
                <>
                  <Typography.Text type="secondary">
                    {method.description}
                  </Typography.Text>
                  <MethodArgumentsSetter
                    key={`${selectedTarget.id}:${method.name}`}
                    action={invokeAction}
                    {...(disabled === undefined ? {} : { disabled })}
                    method={method}
                    onChange={onChange}
                  />
                </>
              );
            })()}
          </Space>
        )
      ) : null}

      {sequence !== null ? (
        <Space direction="vertical" size={10} style={{ display: "flex" }}>
          {sequence.actions.map((step, index) => (
            <div
              key={`${index}-${step.kind}-${step.kind === "action" ? step.action : "code"}`}
              style={{ border: "1px solid #E5E7EB", borderRadius: 6, padding: 8 }}
            >
              <Space style={{ marginBottom: 6 }}>
                <Typography.Text strong>动作 {index + 1}</Typography.Text>
                <Button
                  aria-label={`动作 ${index + 1} 上移`}
                  disabled={disabled || index === 0}
                  icon={<ArrowUpOutlined />}
                  size="small"
                  type="text"
                  onClick={() => {
                    const actions = [...sequence.actions];
                    const previous = actions[index - 1];
                    if (previous === undefined) {
                      return;
                    }
                    actions[index - 1] = step;
                    actions[index] = previous;
                    onChange({ kind: "sequence", actions });
                  }}
                />
                <Button
                  aria-label={`动作 ${index + 1} 下移`}
                  disabled={disabled || index === sequence.actions.length - 1}
                  icon={<ArrowDownOutlined />}
                  size="small"
                  type="text"
                  onClick={() => {
                    const actions = [...sequence.actions];
                    const next = actions[index + 1];
                    if (next === undefined) {
                      return;
                    }
                    actions[index] = next;
                    actions[index + 1] = step;
                    onChange({ kind: "sequence", actions });
                  }}
                />
              </Space>
              <EventSetter
                allowSequence={false}
                config={config}
                value={step}
                {...(disabled === undefined ? {} : { disabled })}
                {...(renderPropSetter === undefined
                  ? {}
                  : { renderPropSetter })}
                onChange={(nextValue) => {
                  const nextStep = readEventStep(nextValue);
                  const actions = sequence.actions.flatMap((item, itemIndex) =>
                    itemIndex !== index
                      ? [item]
                      : nextStep === undefined
                        ? []
                        : [nextStep],
                  );
                  onChange(
                    actions.length === 0
                      ? undefined
                      : { kind: "sequence", actions },
                  );
                }}
              />
            </div>
          ))}
          <Button
            block
            {...(disabled === undefined ? {} : { disabled })}
            icon={<PlusOutlined />}
            onClick={() =>
              onChange({
                kind: "sequence",
                actions: [
                  ...sequence.actions,
                  { kind: "action", action: "alert", args: { message: "" } },
                ],
              })
            }
          >
            增加动作
          </Button>
        </Space>
      ) : null}

      {isCustomCodeAction(value) ? (
        renderFunctionEditor?.({ source: value.source, disabled, onChange: (source: string): void => onChange({ kind: "customCode", source }) }) ?? <Input.TextArea
          aria-label="自定义函数源码"
          autoSize={{ minRows: 3, maxRows: 8 }}
          {...(disabled === undefined ? {} : { disabled })}
          placeholder="(event, ctx) => ctx.components.setProps('text-1', { text: 'Hello' })"
          value={value.source}
          onChange={(event) =>
            onChange({ kind: "customCode", source: event.target.value })
          }
        />
      ) : null}

      {mode !== "none" ? (
        <Button
          danger
          {...(disabled === undefined ? {} : { disabled })}
          icon={<DeleteOutlined />}
          size="small"
          type="text"
          onClick={() => onChange(undefined)}
        >
          移除事件
        </Button>
      ) : null}
    </Space>
  );
}
