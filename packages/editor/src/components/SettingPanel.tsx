/**
 * 把选中节点的物料能力、文档布局和真实定位区汇总为属性面板。
 * 面板显示及写入均使用未缩放逻辑像素；宽高与坐标遵循同一父边界，连续输入按字段合并历史。
 */
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  ControlOutlined,
  DeleteOutlined,
  VerticalAlignBottomOutlined,
  VerticalAlignTopOutlined,
} from "@ant-design/icons";
import type { ComponentLayout } from "@low-code/core";
import { EDITOR_ROOT_NODE_ID, EditorNodeProvider } from "@low-code/editor-engine";
import { DynamicMaterialSettings } from "@low-code/editor-materials";
import { getMaterialMeta } from "@low-code/materials";
import {
  Button,
  Divider,
  InputNumber,
  Slider,
  Space,
  Tooltip,
  Typography,
} from "antd";
import type { ReactNode } from "react";

import {
  useEditorEngine,
  type DocumentModel,
} from "../engine/editorEngine";

interface SelectedNodeView {
  readonly canLayer: boolean;
  readonly canMove: boolean;
  readonly canResize: boolean;
  readonly componentName: string;
  readonly displayName: string;
  readonly height: number;
  readonly id: string;
  readonly isDeletable: boolean;
  readonly layout: ComponentLayout | null;
  readonly maximumHeight: number;
  readonly maximumWidth: number;
  readonly maximumX: number;
  readonly maximumY: number;
  readonly minimumHeight: number;
  readonly minimumWidth: number;
  readonly siblingZIndexes: readonly number[];
  readonly width: number;
}

const MIN_Z_INDEX = -9_999;
const MAX_Z_INDEX = 9_999;
const MIN_COMPONENT_SIZE = 24;
const MAX_COMPONENT_SIZE = 100_000;

function clampZIndex(value: number): number {
  return Math.min(MAX_Z_INDEX, Math.max(MIN_Z_INDEX, Math.round(value)));
}

/** DOM 可能尚未挂载，也可能被 minHeight 撑大；有效边界不能超过文档声明的父尺寸。 */
function getMaximumCoordinate(
  parentSize: number,
  measuredParentSize: number | undefined,
  componentSize: number,
): number {
  const availableSize =
    measuredParentSize !== undefined && measuredParentSize > 0
      ? Math.min(parentSize, measuredParentSize)
      : parentSize;
  return Math.max(0, Math.floor(availableSize - componentSize));
}

/** 汇总一次渲染所需的选中节点视图，使用实际 offsetParent 扣除物料边框等定位差异。 */
function createSelectedNodeView(
  document: DocumentModel,
): SelectedNodeView | null {
  const selectedId = document.selectedNodeId;
  if (selectedId === null) {
    return null;
  }
  const node = document.getNode(selectedId);
  if (node === undefined) {
    return null;
  }

  const material = getMaterialMeta(node.componentName);
  const layout = node.layout;
  const siblingIds =
    node.parentId === null
      ? []
      : (document.getNode(node.parentId)?.childIds ?? []);
  const childBounds = node.childIds.map((childId) => {
    const child = document.getNode(childId);
    const childLayout = child?.layout ?? null;
    return {
      height:
        childLayout === null
          ? 0
          : childLayout.y +
            (childLayout.height ?? child?.dom?.offsetHeight ?? 0),
      width:
        childLayout === null
          ? 0
          : childLayout.x +
            (childLayout.width ?? child?.dom?.offsetWidth ?? 0),
    };
  });
  const parentNode =
    node.parentId === null
      ? undefined
      : document.getNode(node.parentId);
  const parentDom = parentNode?.dom ?? null;
  const positionParentDom = node.dom?.offsetParent ?? parentDom;
  const parentDefaults = getMaterialMeta(parentNode?.componentName ?? "")?.defaultLayout;
  const parentCanvas = document.getSnapshot().page.canvas;
  const parentWidth = node.parentId === EDITOR_ROOT_NODE_ID
    ? parentCanvas.width
    : (parentNode?.layout?.width ?? parentDefaults?.width ?? MAX_COMPONENT_SIZE);
  const parentHeight = node.parentId === EDITOR_ROOT_NODE_ID
    ? parentCanvas.height
    : (parentNode?.layout?.height ?? parentDefaults?.height ?? MAX_COMPONENT_SIZE);
  const configuredMinimumHeight =
    typeof node.props.minHeight === "number" &&
    Number.isFinite(node.props.minHeight)
      ? node.props.minHeight
      : 0;
  const minimumWidth = Math.max(
    MIN_COMPONENT_SIZE,
    ...childBounds.map((bounds) => bounds.width),
  );
  const minimumHeight = Math.max(
    MIN_COMPONENT_SIZE,
    configuredMinimumHeight,
    ...childBounds.map((bounds) => bounds.height),
  );
  const width = layout?.width ?? (node.dom?.offsetWidth || material?.defaultLayout?.width || minimumWidth);
  const height = layout?.height ?? (node.dom?.offsetHeight || material?.defaultLayout?.height || minimumHeight);

  return {
    canLayer: material?.capabilities.layerable ?? false,
    canMove: material?.capabilities.movable ?? false,
    canResize: material?.capabilities.resizable ?? false,
    componentName: node.componentName,
    displayName: node.displayName,
    height,
    id: selectedId,
    isDeletable:
      node.isDeletable && (material?.editorBehaviors.deletable ?? false),
    layout,
    maximumHeight:
      layout === null
        ? MAX_COMPONENT_SIZE
        : Math.max(minimumHeight, getMaximumCoordinate(parentHeight, positionParentDom?.clientHeight, layout.y)),
    maximumWidth:
      layout === null
        ? MAX_COMPONENT_SIZE
        : Math.max(minimumWidth, getMaximumCoordinate(parentWidth, positionParentDom?.clientWidth, layout.x)),
    maximumX: getMaximumCoordinate(parentWidth, positionParentDom?.clientWidth, width),
    maximumY: getMaximumCoordinate(parentHeight, positionParentDom?.clientHeight, height),
    minimumHeight,
    minimumWidth,
    siblingZIndexes: siblingIds
      .filter((siblingId) => siblingId !== selectedId)
      .map(
        (siblingId) =>
          document.getNode(siblingId)?.layout?.zIndex ?? 0,
      ),
    width,
  };
}

/** 仅展示元数据声明的编辑能力，所有写入仍通过文档模型校验并维护撤销历史。 */
export function SettingPanel(): ReactNode {
  const { document } = useEditorEngine();
  const selected = createSelectedNodeView(document);

  const updatePosition = (axis: "x" | "y", value: number): void => {
    if (
      selected === null || selected.layout === null ||
      !selected.canMove || !Number.isFinite(value)
    ) {
      return;
    }

    const maximum = axis === "x" ? selected.maximumX : selected.maximumY;
    const nextValue = Math.min(maximum, Math.max(0, Math.round(value)));
    document.setLayout(selected.id, {
      ...selected.layout,
      [axis]: nextValue,
    }, { throttleMs: 300, historyKey: `layout:${axis}` });
  };

  const updateZIndex = (nextZIndex: number): void => {
    if (selected?.layout === null || selected === null || !selected.canLayer) {
      return;
    }

    document.setLayout(selected.id, {
      ...selected.layout,
      zIndex: clampZIndex(nextZIndex),
    }, { throttleMs: 300, historyKey: "layout:zIndex" });
  };

  const updateDimension = (
    dimension: "width" | "height",
    value: number,
  ): void => {
    if (selected?.layout === null || selected === null || !selected.canResize || !Number.isFinite(value)) {
      return;
    }

    const minimum =
      dimension === "width" ? selected.minimumWidth : selected.minimumHeight;
    const maximum =
      dimension === "width" ? selected.maximumWidth : selected.maximumHeight;
    const nextValue = Math.min(maximum, Math.max(minimum, Math.round(value)));
    document.setLayout(selected.id, {
      ...selected.layout,
      [dimension]: nextValue,
    }, { throttleMs: 300, historyKey: `layout:${dimension}` });
  };

  const deleteSelectedNode = (): void => {
    if (selected === null) {
      return;
    }

    document.deleteNode(selected.id);
  };

  return (
    <section className="setting-panel" data-testid="setting-panel">
      <h2 className="editor-panel__header">
        <ControlOutlined />
        <span>属性</span>
      </h2>
      {selected !== null && (
        <>
          <div className="setting-panel__selection">
            <Typography.Text strong>{selected.displayName}</Typography.Text>
            <Typography.Text className="setting-panel__node-id" ellipsis title={selected.id} copyable={{ text: selected.id }} type="secondary">
              {selected.componentName} · {selected.id}
            </Typography.Text>
          </div>
          <div className="setting-panel__body">
            {selected.layout !== null ? (
              <>
                <Typography.Text strong>不透明度</Typography.Text>
                <div className="setting-panel__opacity">
                  <Slider
                    aria-label="组件不透明度滑块"
                    min={0}
                    max={100}
                    value={Math.round((selected.layout.opacity ?? 1) * 100)}
                    onChange={(value: number): void => {
                      if (selected.layout !== null) document.setLayout(selected.id, {
                        ...selected.layout, opacity: value / 100,
                      }, { throttleMs: 300, historyKey: `layout:opacity:${selected.id}` });
                    }}
                  />
                  <InputNumber
                    aria-label="组件不透明度"
                    min={0}
                    max={100}
                    precision={0}
                    suffix="%"
                    value={Math.round((selected.layout.opacity ?? 1) * 100)}
                    onChange={(value: number | null): void => {
                      if (value !== null && selected.layout !== null) document.setLayout(selected.id, {
                        ...selected.layout, opacity: Math.min(100, Math.max(0, value)) / 100,
                      }, { throttleMs: 300, historyKey: `layout:opacity:${selected.id}` });
                    }}
                  />
                </div>
                <Divider />
              </>
            ) : null}
            {selected.layout !== null && selected.canMove ? (
              <>
                <Space direction="vertical" size={8} className="setting-panel__geometry">
                  <Typography.Text strong>位置（px）</Typography.Text>
                  <Space.Compact block className="setting-panel__dimension">
                    <span aria-hidden="true" className="setting-panel__dimension-label">X</span>
                    <InputNumber
                      aria-label="组件 X 坐标"
                      max={selected.maximumX}
                      min={0}
                      precision={0}
                      style={{ flex: 1, minWidth: 0 }}
                      value={Math.round(selected.layout.x)}
                      onChange={(value) => {
                        if (value !== null) {
                          updatePosition("x", value);
                        }
                      }}
                    />
                    <span aria-hidden="true" className="setting-panel__dimension-label">px</span>
                  </Space.Compact>
                  <Space.Compact block className="setting-panel__dimension">
                    <span aria-hidden="true" className="setting-panel__dimension-label">Y</span>
                    <InputNumber
                      aria-label="组件 Y 坐标"
                      max={selected.maximumY}
                      min={0}
                      precision={0}
                      style={{ flex: 1, minWidth: 0 }}
                      value={Math.round(selected.layout.y)}
                      onChange={(value) => {
                        if (value !== null) {
                          updatePosition("y", value);
                        }
                      }}
                    />
                    <span aria-hidden="true" className="setting-panel__dimension-label">px</span>
                  </Space.Compact>
                </Space>
                <Divider />
              </>
            ) : null}
            {selected.layout !== null && selected.canLayer ? (
              <>
                <Space direction="vertical" size={6} style={{ display: "flex" }}>
                  <Typography.Text strong>图层</Typography.Text>
                  <Space.Compact block>
                    <Tooltip title="置于底层">
                      <Button
                        aria-label="置于底层"
                        icon={<VerticalAlignBottomOutlined />}
                        onClick={() =>
                          updateZIndex(
                            Math.min(
                              selected.layout?.zIndex ?? 0,
                              ...selected.siblingZIndexes,
                            ) - 1,
                          )
                        }
                      />
                    </Tooltip>
                    <Tooltip title="下移一层">
                      <Button
                        aria-label="下移一层"
                        icon={<ArrowDownOutlined />}
                        onClick={() =>
                          updateZIndex((selected.layout?.zIndex ?? 0) - 1)
                        }
                      />
                    </Tooltip>
                    <InputNumber
                      aria-label="图层层级"
                      max={MAX_Z_INDEX}
                      min={MIN_Z_INDEX}
                      precision={0}
                      style={{ width: "100%" }}
                      value={selected.layout.zIndex ?? 0}
                      onChange={(value) => {
                        if (value !== null) {
                          updateZIndex(value);
                        }
                      }}
                    />
                    <Tooltip title="上移一层">
                      <Button
                        aria-label="上移一层"
                        icon={<ArrowUpOutlined />}
                        onClick={() =>
                          updateZIndex((selected.layout?.zIndex ?? 0) + 1)
                        }
                      />
                    </Tooltip>
                    <Tooltip title="置于顶层">
                      <Button
                        aria-label="置于顶层"
                        icon={<VerticalAlignTopOutlined />}
                        onClick={() =>
                          updateZIndex(
                            Math.max(
                              selected.layout?.zIndex ?? 0,
                              ...selected.siblingZIndexes,
                            ) + 1,
                          )
                        }
                      />
                    </Tooltip>
                  </Space.Compact>
                </Space>
                <Divider />
              </>
            ) : null}
            {selected.layout !== null && selected.canResize ? (
              <>
                <Space direction="vertical" size={8} className="setting-panel__geometry">
                  <Typography.Text strong>尺寸（px）</Typography.Text>
                  <Space.Compact block className="setting-panel__dimension">
                    <span aria-hidden="true" className="setting-panel__dimension-label">宽</span>
                    <InputNumber
                      aria-label="组件宽度"
                      max={selected.maximumWidth}
                      min={selected.minimumWidth}
                      precision={0}
                      style={{ flex: 1, minWidth: 0 }}
                      value={Math.round(selected.width)}
                      onChange={(value) => {
                        if (value !== null) {
                          updateDimension("width", value);
                        }
                      }}
                    />
                    <span aria-hidden="true" className="setting-panel__dimension-label">px</span>
                  </Space.Compact>
                  <Space.Compact block className="setting-panel__dimension">
                    <span aria-hidden="true" className="setting-panel__dimension-label">高</span>
                    <InputNumber
                      aria-label="组件高度"
                      max={selected.maximumHeight}
                      min={selected.minimumHeight}
                      precision={0}
                      style={{ flex: 1, minWidth: 0 }}
                      value={Math.round(selected.height)}
                      onChange={(value) => {
                        if (value !== null) {
                          updateDimension("height", value);
                        }
                      }}
                    />
                    <span aria-hidden="true" className="setting-panel__dimension-label">px</span>
                  </Space.Compact>
                </Space>
                <Divider />
              </>
            ) : null}
            <Typography.Title level={5} className="setting-panel__section-title">组件属性</Typography.Title>
            <EditorNodeProvider key={selected.id} id={selected.id}>
              <DynamicMaterialSettings />
            </EditorNodeProvider>
          </div>
          {selected.isDeletable ? (
            <div className="setting-panel__footer">
              <Button
                danger
                block
                icon={<DeleteOutlined />}
                onClick={deleteSelectedNode}
              >
                删除组件
              </Button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
