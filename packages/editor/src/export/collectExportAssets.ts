import {
  collectMaterialNames,
  type MaterialMeta,
  type PageSchema
} from "@low-code/core";

export interface ExportAssets {
  dependencies: Readonly<Record<string, string>>;
  materials: readonly MaterialMeta[];
}

export function collectExportAssets(
  page: PageSchema,
  registry: Readonly<Record<string, MaterialMeta>>
): ExportAssets {
  return collectExportAssetsForPages([page], registry);
}

/**
 * 跨页去重实际引用的物料并合并依赖。文件名按大小写不敏感比较，
 * 防止 ZIP 解压到 Windows 时覆盖源码；依赖版本冲突必须在下载前显式失败。
 */
export function collectExportAssetsForPages(
  pages: readonly PageSchema[],
  registry: Readonly<Record<string, MaterialMeta>>
): ExportAssets {
  const materials: MaterialMeta[] = [];
  const fileOwners = new Map<string, string>();
  const dependencies: Record<string, string> = {};
  const names = [...new Set(pages.flatMap((page) => [...collectMaterialNames(page)]))].sort();

  for (const name of names) {
    const material = registry[name];
    if (material === undefined) {
      throw new Error(`源码导出失败：未注册物料 ${name}`);
    }

    if (!/^[A-Za-z][A-Za-z0-9]*\.tsx$/.test(material.exportConfig.fileName)) {
      throw new Error(
        `源码导出失败：物料 ${name} 的文件名不安全：${material.exportConfig.fileName}`
      );
    }

    const fileKey = material.exportConfig.fileName.toLowerCase();
    const existingOwner = fileOwners.get(fileKey);
    if (existingOwner !== undefined) {
      throw new Error(`源码导出失败：物料 ${existingOwner} 与 ${name} 的文件名冲突：${material.exportConfig.fileName}`);
    }
    fileOwners.set(fileKey, name);
    materials.push(material);
    for (const [dependency, version] of Object.entries(
      material.exportConfig.dependencies
    )) {
      const existingVersion = dependencies[dependency];
      if (existingVersion !== undefined && existingVersion !== version) {
        throw new Error(
          `源码导出失败：依赖 ${dependency} 存在版本冲突（${existingVersion} / ${version}）`
        );
      }
      dependencies[dependency] = version;
    }
  }

  return { dependencies, materials };
}
