import type { PageSchema } from "./pageSchema";

/** 页面与其静态路由的绑定；path 在当前项目内唯一，且不包含 Hash 前缀。 */
export interface ProjectPageSchema {
  readonly path: string;
  readonly page: PageSchema;
}

/** 多页交换协议；至少保留一页，每页独立管理节点 ID、事件引用和编辑历史。 */
export interface ProjectSchema {
  readonly schemaVersion: 1;
  readonly id: string;
  readonly title: string;
  readonly pages: readonly ProjectPageSchema[];
}
