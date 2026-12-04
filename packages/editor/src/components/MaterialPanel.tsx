import {
  AppstoreOutlined,
  ApartmentOutlined,
  CodeOutlined,
  HolderOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import type { ComponentSchema } from "@low-code/core";
import {
  materialDefinitions,
  writeMaterialDragData,
} from "@low-code/editor-materials";
import {
  Input,
  Select,
  Tabs,
  Tree,
} from "antd";
import type { TabsProps, TreeDataNode } from "antd";
import {
  useMemo,
  useState,
  type DragEvent,
  type ReactNode,
} from "react";

import { EDITOR_ROOT_NODE_ID, useEditorSnapshot, useEditorStoreApi } from "@low-code/editor-engine";
import { useEditorEngine } from "../engine/editorEngine";
import { useEditorStore } from "../hooks/useEditorStore";
import { SchemaSource } from "./SchemaSource";

export interface MaterialCardProps {
  readonly title: string;
  readonly componentName: string;
  readonly onAdd: (componentName: string) => void;
}

function MaterialCard({
  componentName,
  title,
  onAdd,
}: MaterialCardProps): ReactNode {
  const handleDragStart = (event: DragEvent<HTMLButtonElement>): void => {
    writeMaterialDragData(event.dataTransfer, componentName);
  };

  return (
    <button
      className="material-card"
      data-material={componentName}
      data-testid={`material-${componentName}`}
      draggable
      onDragStart={handleDragStart}
      type="button"
      onClick={() => onAdd(componentName)}
      title={`添加${title}，或拖到画布中定位`}
    >
      <span className="material-card__title">
        <HolderOutlined aria-hidden="true" className="material-card__drag-icon" />
        {title}
      </span>
    </button>
  );
}

const CATEGORY_ORDER = ["基础组件", "布局组件", "表单组件", "数据展示", "图表", "反馈组件", "媒体组件"];

export function MaterialLibrary(): ReactNode {
  const store = useEditorStoreApi();
  const setError = useEditorStore((state) => state.setError);
  const addMaterial = (componentName: string): void => {
    try {
      store.addNode({ componentName, parentId: EDITOR_ROOT_NODE_ID });
      setError(null);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "无法添加组件");
    }
  };
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const categories = [...new Set(materialDefinitions.map(({ meta }) => meta.category))]
    .sort((left, right) => CATEGORY_ORDER.indexOf(left) - CATEGORY_ORDER.indexOf(right));
  const keyword = query.trim().toLocaleLowerCase();
  const visibleMaterials = materialDefinitions.filter(({ meta }) =>
    (category === "all" || meta.category === category) &&
    `${meta.title} ${meta.componentName} ${meta.description}`.toLocaleLowerCase().includes(keyword),
  );

  return (
    <div className="material-library">
      <div className="material-library__tools">
        <Input
          allowClear
          aria-label="搜索物料"
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索名称或组件名"
          prefix={<SearchOutlined />}
          value={query}
        />
        <Select
          aria-label="物料分类"
          onChange={setCategory}
          options={[
            { label: `全部物料（${materialDefinitions.length}）`, value: "all" },
            ...categories.map((value) => ({ label: value, value })),
          ]}
          value={category}
        />
      </div>
      <div className="material-library__list" data-testid="material-library-list">
        {categories.map((group) => {
          const materials = visibleMaterials.filter(({ meta }) => meta.category === group);
          return materials.length === 0 ? null : (
            <section className="material-library__group" key={group} aria-label={group}>
              <h3>{group}<span>{materials.length}</span></h3>
              {materials.map(({ meta }) => (
                <MaterialCard
                  key={meta.componentName}
                  componentName={meta.componentName}
                  title={meta.title}
                  onAdd={addMaterial}
                />
              ))}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function createOutlineNode(component: ComponentSchema): TreeDataNode {
  const materialTitle =
    materialDefinitions.find(
      ({ meta }) => meta.componentName === component.componentName,
    )?.meta.title ?? component.componentName;

  return {
    children: component.children.map(createOutlineNode),
    key: component.id,
    title: (
      <span
        className="outline-node__title"
        data-outline-node-id={component.id}
      >
        <span className="outline-node__name">{materialTitle}</span>
        <span className="outline-node__type">{component.componentName}</span>
      </span>
    ),
  };
}

function OutlineTree(): ReactNode {
  const { document } = useEditorEngine();
  const { page, selectedNodeId } = useEditorSnapshot();
  const components = page.components;
  const treeData = useMemo(
    () => components.map(createOutlineNode),
    [components],
  );

  if (treeData.length === 0) {
    return null;
  }

  return (
    <div className="outline-panel__body" data-testid="outline-tree">
      <Tree
        blockNode
        defaultExpandAll
        selectedKeys={selectedNodeId === null ? [] : [selectedNodeId]}
        showLine={{ showLeafIcon: false }}
        treeData={treeData}
        onSelect={(selectedKeys) => {
          const selectedKey = selectedKeys[0];
          document.selectNode(
            typeof selectedKey === "string" ? selectedKey : undefined,
          );
        }}
      />
    </div>
  );
}

export function MaterialPanel(): ReactNode {
  const items: TabsProps["items"] = [
    {
      children: <MaterialLibrary />,
      icon: <AppstoreOutlined />,
      key: "materials",
      label: "物料库",
    },
    {
      children: <OutlineTree />,
      icon: <ApartmentOutlined />,
      key: "outline",
      label: "大纲树",
    },
    {
      children: <SchemaSource />,
      icon: <CodeOutlined />,
      key: "source",
      label: "源码",
    },
  ];

  return (
    <section className="material-panel" data-testid="material-panel">
      <Tabs
        className="left-panel__tabs"
        defaultActiveKey="materials"
        destroyOnHidden
        items={items}
        size="small"
        tabBarGutter={0}
      />
    </section>
  );
}
