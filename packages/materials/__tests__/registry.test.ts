import { describe, expect, it } from "vitest";
import { componentLayoutSchema } from "@low-code/core";
import packageJson from "../package.json";
import {
  materialMetaRegistry,
  prodRegistry,
} from "../index";

const materialNames = [
  "Button", "Container", "Image", "Text", "Input", "TextArea", "NumberInput", "Select", "Checkbox", "Switch", "DatePicker", "Card", "Divider", "Tag", "Alert", "Progress", "Statistic", "Table", "BarChart", "LineChart", "PieChart"
] as const;

describe("material registries", () => {
  it("keeps the runtime package free of Craft and Ant Design dependencies", () => {
    expect(packageJson.dependencies).not.toHaveProperty("@craftjs/core");
    expect(packageJson.dependencies).not.toHaveProperty("antd");
    expect(packageJson.dependencies).not.toHaveProperty("@ant-design/icons");
  });

  it("keeps production and meta registries aligned", () => {
    expect(Object.keys(prodRegistry)).toEqual(materialNames);
    expect(Object.keys(materialMetaRegistry)).toEqual(materialNames);
  });

  it("validates every default prop set with its material schema", () => {
    for (const meta of Object.values(materialMetaRegistry)) {
      expect(meta.propsSchema.safeParse(meta.defaultProps).success).toBe(
        true,
      );
    }
  });

  it("provides a valid JSON-safe default layout for every material", () => {
    for (const meta of Object.values(materialMetaRegistry)) {
      expect(
        componentLayoutSchema.safeParse({
          mode: "absolute",
          x: 0,
          y: 0,
          ...meta.defaultLayout,
        }).success,
      ).toBe(true);
      expect(() => JSON.stringify(meta.defaultLayout)).not.toThrow();
    }
  });

  it("enforces stable machine-readable material contracts", () => {
    const componentNames = new Set<string>();

    for (const meta of Object.values(materialMetaRegistry)) {
      expect(meta.metaVersion).toBe(2);
      expect(meta.componentName).toMatch(/^[A-Z][A-Za-z0-9_$]*$/);
      expect(componentNames.has(meta.componentName)).toBe(false);
      componentNames.add(meta.componentName);

      expect(meta.title.trim()).not.toBe("");
      expect(meta.category.trim()).not.toBe("");
      expect(typeof meta.nestingRules.canHaveChildren).toBe("boolean");
      expect(typeof meta.capabilities.resizable).toBe("boolean");
      expect(Array.isArray(meta.editorBehaviors.resizeHandles)).toBe(true);

      const propNames = new Set<string>();
      for (const config of meta.propsConfig) {
        expect(Object.hasOwn(meta.defaultProps, config.propName)).toBe(true);
        expect(propNames.has(config.propName)).toBe(false);
        propNames.add(config.propName);
      }

      const eventNames = new Set<string>();
      const eventPropNames = new Set<string>();
      for (const config of meta.eventsConfig) {
        expect(config.eventName).toMatch(/^[a-z][A-Za-z0-9]*$/);
        expect(config.propName).toMatch(/^on[A-Z][A-Za-z0-9]*$/);
        expect(eventNames.has(config.eventName)).toBe(false);
        expect(eventPropNames.has(config.propName)).toBe(false);
        eventNames.add(config.eventName);
        eventPropNames.add(config.propName);
      }

      expect(meta.exportConfig.exportName).toMatch(/^[A-Z][A-Za-z0-9_$]*$/);
      expect(meta.exportConfig.fileName).toMatch(/^[A-Za-z0-9]+\.tsx$/);
      expect(meta.exportConfig.source.trim()).not.toBe("");

      for (const [dependencyName, dependencyVersion] of Object.entries(
        meta.exportConfig.dependencies,
      )) {
        expect(dependencyName.trim()).not.toBe("");
        expect(dependencyVersion.trim()).not.toBe("");
      }
    }
  });

  it("validates container background image fill modes", () => {
    const containerProps = materialMetaRegistry.Container.defaultProps;

    expect(
      materialMetaRegistry.Container.propsSchema.safeParse({
        ...containerProps,
        backgroundImage: "https://example.com/background.png",
        backgroundSize: "stretch",
      }).success,
    ).toBe(true);
    expect(
      materialMetaRegistry.Container.propsSchema.safeParse({
        ...containerProps,
        backgroundSize: "invalid",
      }).success,
    ).toBe(false);
  });

  it("registers image props and rejects unsupported object-fit values", () => {
    const imageProps = materialMetaRegistry.Image.defaultProps;

    expect(materialMetaRegistry.Image.propsSchema.safeParse(imageProps).success).toBe(
      true,
    );
    expect(
      materialMetaRegistry.Image.propsSchema.safeParse({
        ...imageProps,
        objectFit: "repeat",
      }).success,
    ).toBe(false);
  });
});

describe("production material sources", () => {
  it("are standalone and do not import editor-only libraries", () => {
    const forbiddenTokens = ["@craftjs/core", "zustand", "antd", "useNode"];

    for (const meta of Object.values(materialMetaRegistry)) {
      expect(meta.exportConfig.source).toContain("forwardRef");
      expect(meta.exportConfig.dependencies).toEqual(meta.exportConfig.source.includes("@emotion/styled") ? {
        "@emotion/react": "11.14.0",
        "@emotion/styled": "11.14.1",
      } : meta.exportConfig.source.includes("echarts/core") ? { echarts: "6.1.0" } : {});

      for (const token of forbiddenTokens) {
        expect(meta.exportConfig.source).not.toContain(token);
      }
    }
  });

  it("keeps media styling in exportable production sources", () => {
    expect(materialMetaRegistry.Container.exportConfig.source).toContain(
      "backgroundImage",
    );
    expect(materialMetaRegistry.Container.exportConfig.source).toContain(
      'backgroundSize: $backgroundSize === "stretch" ? "100% 100%"',
    );
    expect(materialMetaRegistry.Image.exportConfig.source).toContain("objectFit");
    expect(materialMetaRegistry.Image.exportConfig.source).toContain(
      "borderRadius",
    );
  });
});
