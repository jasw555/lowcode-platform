import {
  eventBindingSchema,
  getEventSteps,
  jsonValueSchema,
  type JsonValue,
  type PageSchema,
} from "@low-code/core";
import { useEditorNode, useEditorStoreApi } from "@low-code/editor-engine";
import { getMaterialMeta } from "@low-code/materials";
import { Alert, Form, Typography } from "antd";
import { Fragment, useCallback, useState, type ReactNode } from "react";
import { setterRegistry } from "./registry";
import { useEventEditorHost } from "./eventEditorContext";
import type {
  NestedPropSetterProps,
  RenderPropSetter,
  SetterValue,
} from "./types";

interface FieldDraft {
  readonly value: SetterValue;
  readonly error: string;
}

interface SettingsDraft {
  readonly nodeId: string;
  readonly page: PageSchema;
  readonly fields: Readonly<Record<string, FieldDraft>>;
}

function readJsonValue(value: unknown): JsonValue | undefined {
  const result = jsonValueSchema.safeParse(value);
  return result.success ? result.data : undefined;
}

/**
 * 按物料 Meta 渲染属性/事件 Setter，并把修改交给内核统一校验和记录历史。
 * 非法输入只留在 fields 草稿中，不能污染可保存的 PageSchema。
 * 草稿绑定节点 ID 和不可变页面引用：切换节点、撤销或重做后自动失效。
 */
export function DynamicMaterialSettings(): React.JSX.Element {
  const store = useEditorStoreApi();
  const { validateFunction } = useEventEditorHost();
  const { id, componentName, props, events } = useEditorNode();
  const page = store.getSnapshot().page;
  const [draft, setDraft] = useState<SettingsDraft>({ nodeId: id, page, fields: {} });
  const draftFields = draft.nodeId === id && draft.page === page ? draft.fields : {};

  const meta = getMaterialMeta(componentName);
  // 与生产渲染使用相同的规范化结果，旧物料属性也能直接在新面板编辑。
  const parsedProps = meta?.propsSchema.safeParse(props);
  const settingsProps = parsedProps?.success ? parsedProps.data : props;

  const applyChange = useCallback(
    (field: string, value: SetterValue, change: () => void): void => {
      const previousPage = store.getSnapshot().page;
      // 内核命令同步成功后才能清除对应字段错误；失败则保留用户输入方便修正。
      try {
        change();
        setDraft((current) => {
          const fields = { ...(current.nodeId === id && current.page === previousPage ? current.fields : {}) };
          delete fields[field];
          return { nodeId: id, page: store.getSnapshot().page, fields };
        });
      } catch (cause: unknown) {
        const error = cause instanceof Error ? cause.message : "设置保存失败";
        setDraft((current) => ({
          nodeId: id,
          page: store.getSnapshot().page,
          fields: {
            ...(current.nodeId === id && current.page === previousPage ? current.fields : {}),
            [field]: { value, error },
          },
        }));
      }
    },
    [id, store],
  );

  const renderPropSetter = useCallback<RenderPropSetter>(
    ({ config, value, onChange, disabled }: NestedPropSetterProps): ReactNode => {
      const registration = setterRegistry[config.setter];
      const Setter = registration.component;

      return (
        <Setter
          config={config}
          value={value}
          onChange={(nextValue) => {
            onChange(readJsonValue(nextValue));
          }}
          {...(disabled === undefined ? {} : { disabled })}
        />
      );
    },
    [],
  );

  const updateProperty = useCallback(
    (propName: string, value: SetterValue, throttleRate?: number): void => {
      const update = (draft: Record<string, unknown>): void => {
        if (value === undefined) {
          delete draft[propName];
          return;
        }

        draft[propName] = value;
      };

      // 合并键包含节点和属性，防止快速切换目标时把两个组件的输入合成一次撤销。
      applyChange(`props:${propName}`, value, () => {
        store.setProps(id, update, {
          historyKey: `props:${id}:${propName}`,
          ...(throttleRate === undefined ? {} : { throttleMs: throttleRate }),
        });
      });
    },
    [applyChange, id, store],
  );

  const updateEvent = useCallback(
    (eventName: string, value: SetterValue, throttleRate?: number): void => {
      applyChange(`events:${eventName}`, value, () => {
        const nextEvents = { ...store.getSnapshot().nodes.get(id)?.events };
        if (value === undefined) {
          delete nextEvents[eventName];
        } else {
          nextEvents[eventName] = eventBindingSchema.parse(value);
          for (const step of getEventSteps(nextEvents[eventName])) {
            if (step.kind === "customCode") validateFunction?.(step.source);
          }
        }

        store.setEvents(id, nextEvents, {
          historyKey: `events:${id}:${eventName}`,
          ...(throttleRate === undefined ? {} : { throttleMs: throttleRate }),
        });
      });
    },
    [applyChange, id, store, validateFunction],
  );

  if (!meta) {
    return <Alert message={`未注册物料：${componentName}`} showIcon type="warning" />;
  }

  return (
    <Form layout="vertical" requiredMark={false}>
      {Object.entries(draftFields).map(([field, fieldDraft]) => (
        <Alert
          key={field}
          message="当前输入尚未保存"
          description={fieldDraft.error}
          showIcon
          type="error"
        />
      ))}
      {meta.propsConfig.map((config) => {
        const registration = setterRegistry[config.setter];
        const Setter = registration.component;
        const throttleRate =
          "historyThrottleRate" in registration
            ? registration.historyThrottleRate
            : undefined;

        return (
          <Form.Item key={config.propName} label={config.label}>
            <Setter
              config={config}
              renderPropSetter={renderPropSetter}
              value={draftFields[`props:${config.propName}`] === undefined
                ? readJsonValue(settingsProps[config.propName])
                : draftFields[`props:${config.propName}`]?.value}
              onChange={(value) =>
                updateProperty(config.propName, value, throttleRate)
              }
            />
          </Form.Item>
        );
      })}

      {meta.eventsConfig.length > 0 ? (
        <Fragment>
          <Typography.Title level={5}>事件</Typography.Title>
          {meta.eventsConfig.map((config) => {
            const registration = setterRegistry[config.setter];
            const Setter = registration.component;
            const throttleRate =
              "historyThrottleRate" in registration
                ? registration.historyThrottleRate
                : undefined;

            return (
              <Form.Item key={config.eventName} label={config.label}>
                <Setter
                  config={config}
                  renderPropSetter={renderPropSetter}
                  value={draftFields[`events:${config.eventName}`] === undefined
                    ? events[config.eventName]
                    : draftFields[`events:${config.eventName}`]?.value}
                  onChange={(value) =>
                    updateEvent(config.eventName, value, throttleRate)
                  }
                />
              </Form.Item>
            );
          })}
        </Fragment>
      ) : null}
    </Form>
  );
}
