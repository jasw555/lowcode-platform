import { z } from "zod";

import type { MaterialValidationRegistry } from "../schema/materialMeta";
import { findJsonValueIssue } from "../schema/jsonValue";
import { pageSchemaSchema, type PageSchema } from "../schema/pageSchema";
import type { ProjectSchema } from "../schema/projectSchema";
import { formatSchemaPath, validatePageSchema } from "./validatePageSchema";
import { getPageNavigationReferences } from "./getPageNavigationReferences";

const projectStructureSchema = z.strictObject({
  schemaVersion: z.literal(1),
  id: z.string().min(1, "项目 ID 不能为空"),
  title: z.string(),
  pages: z.array(z.strictObject({
    path: z.string(),
    page: pageSchemaSchema,
  })).min(1, "项目至少需要一个页面"),
});

/** 校验静态路由并原样返回；不自动修剪或解码，避免不同输入被悄悄合并为同一路由。 */
export function validateProjectPath(path: string): string {
  if (path !== path.trim() || !/^\/(?:[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*)?$/.test(path)) {
    throw new Error(
      "页面路由须为 / 或以 / 开头的静态路径，每段仅允许英文字母、数字、下划线和连字符，不能包含末尾斜杠、查询参数或锚点。",
    );
  }
  return path;
}

/**
 * 校验完整项目，再逐页检查物料、嵌套、布局及事件引用。
 * 路由和页面 ID 在项目内唯一，组件 ID 与事件目标仅在各自页面内解析。
 * 原始输入必须先通过严格 JSON 检查，避免递归解析循环结构或读取访问器。
 */
export function validateProjectSchema(
  input: unknown,
  registry: MaterialValidationRegistry,
): ProjectSchema {
  const jsonIssue = findJsonValueIssue(input);
  if (jsonIssue !== null) {
    throw new Error(`项目 DSL 无效：${formatSchemaPath(jsonIssue.path)}: ${jsonIssue.message}`);
  }
  const result = projectStructureSchema.safeParse(input);
  if (!result.success) {
    throw new Error(`项目 DSL 无效：${result.error.message}`);
  }

  const pageIds = new Set<string>();
  const paths = new Set<string>();
  const pages = result.data.pages.map(({ path, page }, index) => {
    validateProjectPath(path);
    if (paths.has(path)) {
      throw new Error(`页面路由重复：${path}`);
    }
    if (pageIds.has(page.id)) {
      throw new Error(`页面 ID 重复：${page.id}`);
    }
    paths.add(path);
    pageIds.add(page.id);
    try {
      return { path, page: validatePageSchema(page, registry) };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "页面校验失败";
      throw new Error(`项目第 ${index + 1} 个页面（${path}）无效：${message}`, {
        cause: error,
      });
    }
  });
  const project = { ...result.data, pages };
  for (const reference of getPageNavigationReferences(project)) {
    if (!pageIds.has(reference.targetPageId)) {
      throw new Error(`页面 ${reference.sourcePageId} 的组件 ${reference.nodeId} · ${reference.eventName} 引用了不存在的目标页面 ${reference.targetPageId}`);
    }
  }
  return project;
}

/** 将已校验的旧单页包装为根路由项目；复用传入页面，不额外校验或复制其内容。 */
export function createProjectFromPage(page: PageSchema): ProjectSchema {
  return {
    schemaVersion: 1,
    id: `project-${page.id}`,
    title: page.title,
    pages: [{ path: "/", page }],
  };
}
