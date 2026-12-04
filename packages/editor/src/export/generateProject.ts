import { createProjectFromPage, validatePageSchema, validateProjectSchema, type MaterialMeta, type PageSchema, type ProjectSchema } from "@low-code/core";

import { collectExportAssets, collectExportAssetsForPages } from "./collectExportAssets";
import { generateAppSource } from "./generateAppAst";
import { generateMultiPageAppSource } from "./generateMultiPageAppSource";
import { GENERATED_LOW_CODE_RUNTIME_SOURCE } from "./generatedRuntimeTemplate";
import {
  createPackageJson,
  GLOBAL_STYLES,
  INDEX_HTML,
  MAIN_SOURCE,
  MULTI_PAGE_README,
  MULTI_PAGE_STYLES,
  README,
  TSCONFIG,
  VITE_CONFIG
} from "./projectTemplates";

/** 全部文件先在内存中生成成功，再交给压缩与下载；路径相对于工程根目录。 */
export interface GeneratedProject {
  readonly directoryName: string;
  readonly files: ReadonlyMap<string, string>;
  readonly zipFileName: string;
}

function slugify(value: string): string {
  const slug = value
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9\u4E00-\u9FFF]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
  return slug.length > 0 ? slug : "low-code-page";
}

export function generateProject(
  pageInput: PageSchema,
  registry: Readonly<Record<string, MaterialMeta>>
): GeneratedProject {
  const page = validatePageSchema(pageInput, registry);
  validateProjectSchema(createProjectFromPage(page), registry);
  const assets = collectExportAssets(page, registry);
  const directoryName = slugify(page.title);
  const files = new Map<string, string>();

  files.set("package.json", createPackageJson(directoryName, assets.dependencies));
  files.set("index.html", INDEX_HTML);
  files.set("vite.config.ts", VITE_CONFIG);
  files.set("tsconfig.json", TSCONFIG);
  files.set("README.md", README);
  files.set("src/main.tsx", MAIN_SOURCE);
  files.set("src/App.tsx", generateAppSource(page, registry));
  files.set("src/lowCodeRuntime.ts", GENERATED_LOW_CODE_RUNTIME_SOURCE);
  files.set("src/styles.css", GLOBAL_STYLES);

  for (const material of assets.materials) {
    files.set(
      `src/components/${material.exportConfig.fileName}`,
      material.exportConfig.source
    );
  }

  return {
    directoryName,
    files,
    zipFileName: `${directoryName}-${page.id.slice(0, 8)}.zip`
  };
}

/**
 * 完整项目校验 → 全页资源去重 → 各页 TSX → 导航入口与独立运行时。
 * 路由唯一性必须在项目级校验，单独校验每一页无法发现重复路由与页面 ID。
 */
export function generateMultiPageProject(
  projectInput: ProjectSchema,
  registry: Readonly<Record<string, MaterialMeta>>
): GeneratedProject {
  const project = validateProjectSchema(projectInput, registry);
  const assets = collectExportAssetsForPages(
    project.pages.map(({ page }) => page),
    registry
  );
  const directoryName = slugify(project.title);
  const files = new Map<string, string>();

  files.set("package.json", createPackageJson(directoryName, assets.dependencies));
  files.set("index.html", INDEX_HTML);
  files.set("vite.config.ts", VITE_CONFIG);
  files.set("tsconfig.json", TSCONFIG);
  files.set("README.md", MULTI_PAGE_README);
  files.set("src/main.tsx", MAIN_SOURCE);
  files.set("src/App.tsx", generateMultiPageAppSource(project));
  files.set("src/lowCodeRuntime.ts", GENERATED_LOW_CODE_RUNTIME_SOURCE);
  files.set("src/styles.css", `${GLOBAL_STYLES}\n${MULTI_PAGE_STYLES}`);

  project.pages.forEach(({ page }, index) => {
    files.set(`src/Page${index + 1}.tsx`, generateAppSource(page, registry,
      project.pages.map((entry) => ({ pageId: entry.page.id, path: entry.path, title: entry.page.title })),
    ));
  });
  for (const material of assets.materials) {
    files.set(
      `src/components/${material.exportConfig.fileName}`,
      material.exportConfig.source
    );
  }

  return {
    directoryName,
    files,
    zipFileName: `${directoryName}-${project.id.slice(0, 8)}.zip`
  };
}

/** 按需加载压缩器；异步压缩仅消费已生成文件，不再读取会变化的编辑器状态。 */
export async function createProjectArchive(
  project: GeneratedProject
): Promise<Blob> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  const root = zip.folder(project.directoryName);

  if (root === null) {
    throw new Error("无法创建源码压缩包目录");
  }

  for (const [path, source] of project.files) {
    root.file(path, source);
  }

  return zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    compressionOptions: { level: 6 }
  });
}
