// @vitest-environment jsdom

import { materialMetaRegistry, textDefaultProps } from "@low-code/materials";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  LOCAL_PAGE_RECOVERY_STORAGE_KEY,
  LOCAL_PAGE_STORAGE_KEY,
  loadLocalPage,
  createEmptyPageSchema,
} from "../persistence/localPageRepository";

describe("本地页面仓库", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("创建带默认逻辑尺寸的空白页面", () => {
    expect(createEmptyPageSchema().canvas).toEqual({
      width: 1024,
      height: 768,
    });
  });

  it("恢复旧草稿时补齐默认画布尺寸", () => {
    window.localStorage.setItem(
      LOCAL_PAGE_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        id: "legacy-page",
        title: "旧草稿",
        components: [],
      }),
    );

    expect(loadLocalPage(materialMetaRegistry).page.canvas).toEqual({
      width: 1024,
      height: 768,
    });
  });

  it("拒绝含编辑器保留节点 ID 的草稿，并保留原始数据", () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      id: "stored-page",
      title: "损坏草稿",
      components: [
        {
          id: "ROOT",
          componentName: "Text",
          props: textDefaultProps,
          children: [],
        },
      ],
    });
    window.localStorage.setItem(LOCAL_PAGE_STORAGE_KEY, raw);

    const result = loadLocalPage(materialMetaRegistry);

    expect(result.error).toMatch(/本地页面恢复失败.*ROOT/);
    expect(result.page.components).toEqual([]);
    expect(window.localStorage.getItem(LOCAL_PAGE_STORAGE_KEY)).toBe(raw);
    expect(window.localStorage.getItem(LOCAL_PAGE_RECOVERY_STORAGE_KEY)).toBe(raw);
  });

  it("存储访问被浏览器禁用时回退为空白页面", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("Access denied", "SecurityError");
    });

    const result = loadLocalPage(materialMetaRegistry);

    expect(result.error).toMatch(/本地页面恢复失败.*Access denied/);
    expect(result.page.components).toEqual([]);
  });
});
