// @vitest-environment node

import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

import { build, type Rolldown } from "vite";
import { describe, expect, it } from "vitest";

const editorRoot = fileURLToPath(new URL("../..", import.meta.url));
// 三种图表的元数据和加载包装约增加 4 KiB；ECharts 本体仍须动态加载。
const PREVIEW_GZIP_BUDGET = 130 * 1024;

function isOutputChunk(
  item: Rolldown.OutputAsset | Rolldown.OutputChunk,
): item is Rolldown.OutputChunk {
  return item.type === "chunk";
}

function packageNameFromModuleId(moduleId: string): string | null {
  const normalized = moduleId.replaceAll("\\", "/");
  const marker = "/node_modules/";
  const markerIndex = normalized.lastIndexOf(marker);
  if (markerIndex < 0) {
    return null;
  }
  const [first, second] = normalized.slice(markerIndex + marker.length).split("/");
  if (first === undefined) {
    return null;
  }
  return first.startsWith("@") && second !== undefined
    ? `${first}/${second}`
    : first;
}

function isAllowedPreviewModule(moduleId: string): boolean {
  const packageName = packageNameFromModuleId(moduleId);
  if (packageName !== null) {
    return (
      packageName === "react" ||
      packageName === "react-dom" ||
      packageName === "scheduler" ||
      packageName === "zod" ||
      packageName === "stylis" ||
      packageName === "echarts" ||
      packageName === "zrender" ||
      packageName === "tslib" ||
      packageName === "@babel/runtime" ||
      packageName.startsWith("@emotion/")
    );
  }

  const normalized = moduleId.replaceAll("\\", "/");
  if (!normalized.includes("/packages/")) {
    return true;
  }
  return (
    normalized.endsWith("/packages/editor/preview.html") ||
    normalized.includes("/packages/editor/src/preview/") ||
    normalized.includes("/packages/renderer/src/") ||
    normalized.includes("/packages/core/src/") ||
    normalized.endsWith("/packages/materials/runtime.ts") ||
    normalized.endsWith("/packages/materials/metaDefaults.ts") ||
    /\/packages\/materials\/basic\/[^/]+\/(?:meta\.ts|prod\.tsx)(?:\?.*)?$/.test(
      normalized,
    )
  );
}

function collectChunkClosure(
  entry: Rolldown.OutputChunk,
  chunksByFileName: ReadonlyMap<string, Rolldown.OutputChunk>,
  includeDynamicImports: boolean,
): readonly Rolldown.OutputChunk[] {
  const collected = new Map<string, Rolldown.OutputChunk>();
  const pending = [entry.fileName];

  while (pending.length > 0) {
    const fileName = pending.pop();
    if (fileName === undefined || collected.has(fileName)) {
      continue;
    }
    const chunk = chunksByFileName.get(fileName);
    if (chunk === undefined) {
      throw new Error(`构建产物缺少依赖 chunk：${fileName}`);
    }
    collected.set(fileName, chunk);
    pending.push(...chunk.imports);
    if (includeDynamicImports) {
      pending.push(...chunk.dynamicImports);
    }
  }

  return [...collected.values()];
}

describe("preview production bundle", () => {
  it("keeps the preview entry independent from editor-only code", async () => {
    const previousNodeEnvironment = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    const result = await build({
      root: editorRoot,
      configFile: fileURLToPath(new URL("../../vite.config.ts", import.meta.url)),
      logLevel: "silent",
      build: {
        minify: true,
        sourcemap: false,
        write: false,
      },
    }).finally(() => {
      if (previousNodeEnvironment === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = previousNodeEnvironment;
      }
    });
    if (!("output" in result)) {
      throw new Error("预览构建意外进入 watch 模式");
    }

    const chunks = result.output.filter(isOutputChunk);
    const previewEntry = chunks.find(
      (chunk) => chunk.isEntry && chunk.name === "preview",
    );
    if (previewEntry === undefined) {
      throw new Error("构建产物中缺少 preview 入口");
    }

    const chunksByFileName = new Map(
      chunks.map((chunk) => [chunk.fileName, chunk]),
    );
    const editorEntry = chunks.find(
      (chunk) => chunk.isEntry && chunk.name === "editor",
    );
    if (editorEntry === undefined) {
      throw new Error("构建产物中缺少 editor 入口");
    }
    const editorStaticClosure = collectChunkClosure(
      editorEntry,
      chunksByFileName,
      false,
    );
    expect(
      editorStaticClosure.flatMap((chunk) => Object.keys(chunk.modules)).filter(
        (id) => packageNameFromModuleId(id) === "monaco-editor",
      ),
    ).toEqual([]);

    const staticClosure = collectChunkClosure(
      previewEntry,
      chunksByFileName,
      false,
    );
    const completeClosure = collectChunkClosure(
      previewEntry,
      chunksByFileName,
      true,
    );
    const moduleIds = completeClosure.flatMap((chunk) =>
      Object.keys(chunk.modules),
    );

    expect(moduleIds.some((id) => id.endsWith("renderer/src/PageRenderer.tsx"))).toBe(
      true,
    );
    expect(moduleIds.some((id) => id.endsWith("materials/basic/Button/prod.tsx"))).toBe(
      true,
    );
    expect(moduleIds.filter((id) => !isAllowedPreviewModule(id))).toEqual([]);
    expect(moduleIds.filter((id) => id.includes("/packages/core/") && id.includes("?raw"))).toEqual([]);

    const gzipSize = staticClosure.reduce(
      (total, chunk) => total + gzipSync(chunk.code).byteLength,
      0,
    );
    expect(gzipSize).toBeLessThanOrEqual(PREVIEW_GZIP_BUDGET);
    expect(staticClosure.flatMap((chunk) => Object.keys(chunk.modules)).filter(
      (id) => ["echarts", "zrender"].includes(packageNameFromModuleId(id) ?? ""),
    )).toEqual([]);

    const largestChunkSize = Math.max(
      ...chunks.map((chunk) => Buffer.byteLength(chunk.code)),
    );
    expect(largestChunkSize).toBeLessThanOrEqual(500_000);
  }, 30_000);
});
