import { materialMetaRegistry, prodRegistry } from "@low-code/materials";
import { createElement, isValidElement } from "react";
import { describe, expect, it } from "vitest";

import {
  devResolver,
  materialDefinitions,
  setterRegistry,
} from "../index";

const materialNames = [
  "Button", "Container", "Image", "Text", "Input", "TextArea", "NumberInput", "Select", "Checkbox", "Switch", "DatePicker", "Card", "Divider", "Tag", "Alert", "Progress", "Statistic", "Table", "BarChart", "LineChart", "PieChart"
] as const;

describe("editor material registries", () => {
  it("keeps editor, production and metadata registries aligned", () => {
    expect(Object.keys(devResolver)).toEqual(materialNames);
    expect(Object.keys(prodRegistry)).toEqual(materialNames);
    expect(Object.keys(materialMetaRegistry)).toEqual(materialNames);
    expect(materialDefinitions.map(({ meta }) => meta.componentName)).toEqual(
      materialNames,
    );
  });

  it("registers every setter referenced by metadata", () => {
    for (const { meta } of materialDefinitions) {
      for (const config of meta.propsConfig) {
        expect(setterRegistry).toHaveProperty(config.setter);
      }
      for (const config of meta.eventsConfig) {
        expect(setterRegistry).toHaveProperty(config.setter);
      }
    }
  });

  it("根据物料 schema 创建编辑态组件并保留容器子节点", () => {
    const child = createElement("span", null, "子节点");
    for (const definition of materialDefinitions) {
      const element = definition.renderEditor(definition.meta.defaultProps, child);
      expect(isValidElement(element)).toBe(true);
      expect(element.type).toBe(definition.dev);
      expect(element.props).toEqual({
        ...definition.meta.propsSchema.parse(definition.meta.defaultProps),
        ...(definition.meta.nestingRules.canHaveChildren ? { children: child } : {}),
      });
    }
  });

  it("拒绝绕过 DSL 校验进入编辑态的无效物料属性", () => {
    const button = materialDefinitions.find(({ meta }) => meta.componentName === "Button");
    expect(() => button?.renderEditor({ text: 42 }, null)).toThrow();
  });

});
