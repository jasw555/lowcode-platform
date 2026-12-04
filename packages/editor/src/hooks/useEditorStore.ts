import {
  getProjectRoutePath,
  getPageNavigationReferences,
  validateProjectPath,
  type PageSchema,
  type ProjectSchema,
} from "@low-code/core";
import { createEditorStore, type EditorStore } from "@low-code/editor-engine";
import { materialMetaRegistry } from "@low-code/materials";
import { create, type StoreApi, type UseBoundStore } from "zustand";

import { createEmptyPageSchema } from "../persistence/localPageRepository";
import { MAX_CANVAS_ZOOM, MIN_CANVAS_ZOOM } from "../utils/canvasViewport";
import {
  loadLocalProject,
  parseProjectInput,
  saveLocalProject,
  scheduleLocalProjectSave,
} from "../persistence/localProjectRepository";

export type SaveStatus = "idle" | "saving" | "saved" | "error";

/**
 * 平台状态：管理路由、每页编辑会话及 UI 状态，不直接修改组件树。
 * 每个 EditorStore 才是该页文档与历史的唯一写入源；project/pageSchema 是展示与保存快照。
 */
export interface EditorStoreState {
  canvasZoom: number;
  canvasFitRequest: number;
  error: string | null;
  pageSchema: PageSchema;
  project: ProjectSchema;
  // 每页保留独立的编辑文档和历史，切换页面不会丢失撤销记录。
  editorSessions: ReadonlyMap<string, EditorStore>;
  saveStatus: SaveStatus;
  sessionKey: number;
  setCanvasZoom: (zoom: number) => void;
  requestCanvasFit: () => void;
  /** 仅接受当前会话 getSnapshot().page 的不可变引用，拒绝已淘汰会话的迟到通知。 */
  setDerivedPage: (page: PageSchema) => void;
  setError: (message: string | null) => void;
  activatePage: (pageId: string) => void;
  addPage: (title: string, path: string) => void;
  updateCurrentPage: (title: string, path: string) => void;
  deleteCurrentPage: () => void;
  replaceProject: (input: unknown) => void;
  openProject: (project: ProjectSchema) => void;
  getProjectSnapshot: () => ProjectSchema;
  saveChanges: () => void;
}

/** pushState/replaceState 不触发 hashchange；调用方必须同步更新当前页面状态。 */
function writeRoute(path: string, replace: boolean): void {
  if (typeof window !== "undefined") {
    window.history[replace ? "replaceState" : "pushState"](null, "", `#${path}`);
  }
}

function persistProject(
  project: ProjectSchema,
  set: (partial: Partial<EditorStoreState>) => void,
): void {
  set({ saveStatus: "saving" });
  scheduleLocalProjectSave(
    project,
    () => set({ saveStatus: "saved" }),
    (message) => set({ error: message, saveStatus: "error" }),
  );
}

function validatePageDetails(project: ProjectSchema, title: string, path: string, pageId?: string): void {
  if (title.trim().length === 0) {
    throw new Error("请输入页面名称");
  }
  validateProjectPath(path);
  if (project.pages.some((entry) => entry.path === path && entry.page.id !== pageId)) {
    throw new Error(`路由 ${path} 已被其他页面使用`);
  }
}

/**
 * 先完整校验并规范项目，再建立互相独立的页面会话。
 * 页面切换保留会话和撤销栈；项目导入则替换全部会话，并递增 sessionKey 让旧 UI 卸载。
 */
export function createProjectEditorStore(
  initialProject: ProjectSchema,
  initialError: string | null = null,
): UseBoundStore<StoreApi<EditorStoreState>> {
  const project = parseProjectInput(initialProject, materialMetaRegistry);
  const firstPage = project.pages[0];
  if (firstPage === undefined) {
    throw new Error("项目至少需要一个页面");
  }
  const path = getProjectRoutePath(typeof window === "undefined" ? "" : window.location.hash, project);
  const activePage = project.pages.find((entry) => entry.path === path) ?? firstPage;

  return create<EditorStoreState>((set, get) => ({
    canvasZoom: 1,
    canvasFitRequest: 0,
    error: initialError,
    pageSchema: activePage.page,
    project,
    editorSessions: new Map(project.pages.map((entry) => [entry.page.id, createEditorStore(entry.page, materialMetaRegistry)])),
    saveStatus: "idle",
    sessionKey: 0,
    setCanvasZoom: (zoom) => {
      if (Number.isFinite(zoom)) set({ canvasZoom: Math.min(MAX_CANVAS_ZOOM, Math.max(MIN_CANVAS_ZOOM, zoom)) });
    },
    requestCanvasFit: () => set((state) => ({ canvasFitRequest: state.canvasFitRequest + 1 })),
    setDerivedPage: (pageSchema) => {
      const state = get();
      if (state.editorSessions.get(pageSchema.id)?.getSnapshot().page !== pageSchema) {
        return;
      }
      // 同一页面 ID 也可能属于刚被导入替换的旧会话，不能只按 ID 判定来源。
      // 汇总各页当前不可变文档，避免自动保存落后于导出快照或遗漏非当前页的修改。
      const nextProject = {
        ...state.project,
        pages: state.project.pages.map((entry) => ({
          ...entry,
          page: state.editorSessions.get(entry.page.id)?.getSnapshot().page ?? entry.page,
        })),
      };
      set({ project: nextProject, ...(state.pageSchema.id === pageSchema.id ? { pageSchema } : {}) });
      persistProject(nextProject, set);
    },
    setError: (error) => set({ error }),
    activatePage: (pageId) => {
      const state = get();
      const session = state.editorSessions.get(pageId);
      if (session === undefined || pageId === state.pageSchema.id) {
        return;
      }
      state.editorSessions.get(state.pageSchema.id)?.selectNode();
      set({ pageSchema: session.exportPage(), error: null });
    },
    addPage: (title, pagePath) => {
      const state = get();
      validatePageDetails(state.project, title, pagePath);
      const page = { ...createEmptyPageSchema(), title: title.trim(), canvas: { ...state.pageSchema.canvas } };
      const snapshot = state.getProjectSnapshot();
      const nextProject = { ...snapshot, pages: [...snapshot.pages, { path: pagePath, page }] };
      const sessions = new Map(state.editorSessions);
      sessions.set(page.id, createEditorStore(page, materialMetaRegistry));
      state.editorSessions.get(state.pageSchema.id)?.selectNode();
      writeRoute(pagePath, false);
      set({ project: nextProject, pageSchema: page, editorSessions: sessions, error: null });
      persistProject(nextProject, set);
    },
    updateCurrentPage: (title, pagePath) => {
      const state = get();
      validatePageDetails(state.project, title, pagePath, state.pageSchema.id);
      const session = state.editorSessions.get(state.pageSchema.id);
      if (session === undefined) {
        throw new Error("当前页面的编辑会话不存在");
      }
      session.setPageTitle(title.trim());
      const snapshot = get().getProjectSnapshot();
      const nextProject = {
        ...snapshot,
        pages: snapshot.pages.map((entry) => entry.page.id === state.pageSchema.id ? { path: pagePath, page: session.exportPage() } : entry),
      };
      writeRoute(pagePath, true);
      set({ project: nextProject, pageSchema: session.exportPage(), error: null });
      persistProject(nextProject, set);
    },
    deleteCurrentPage: () => {
      const state = get();
      if (state.project.pages.length <= 1) {
        throw new Error("项目至少需要保留一个页面");
      }
      const reference = getPageNavigationReferences(state.getProjectSnapshot()).find(
        (entry) => entry.targetPageId === state.pageSchema.id && entry.sourcePageId !== state.pageSchema.id,
      );
      if (reference !== undefined) {
        throw new Error(`该页面被组件 ${reference.nodeId} 的 ${reference.eventName} 跳转事件引用，请先修改该事件`);
      }
      const pages = state.getProjectSnapshot().pages.filter((entry) => entry.page.id !== state.pageSchema.id);
      const nextPage = pages[0];
      if (nextPage === undefined) {
        return;
      }
      const sessions = new Map(state.editorSessions);
      sessions.delete(state.pageSchema.id);
      const nextProject = { ...state.project, pages };
      writeRoute(nextPage.path, true);
      set({ project: nextProject, pageSchema: nextPage.page, editorSessions: sessions, error: null });
      persistProject(nextProject, set);
    },
    replaceProject: (input) => {
      // 所有校验和会话创建均在 set 之前完成，任一页面失败都不会破坏现有项目。
      const parsed = parseProjectInput(input, materialMetaRegistry);
      // 平台内的导入替换当前项目内容，保持项目目录中的身份与访问地址稳定。
      const nextProject = typeof window !== "undefined" && window.location.pathname.startsWith("/editor/")
        ? { ...parsed, id: get().project.id } : parsed;
      const nextPage = nextProject.pages[0];
      if (nextPage === undefined) {
        throw new Error("项目至少需要一个页面");
      }
      const editorSessions = new Map(nextProject.pages.map((entry) => [entry.page.id, createEditorStore(entry.page, materialMetaRegistry)]));
      writeRoute(nextPage.path, true);
      set((state) => ({ project: nextProject, pageSchema: nextPage.page, editorSessions, error: null, sessionKey: state.sessionKey + 1, canvasZoom: 1 }));
      persistProject(nextProject, set);
    },
    openProject: (input) => {
      const nextProject = parseProjectInput(input, materialMetaRegistry);
      const route = getProjectRoutePath(window.location.hash, nextProject);
      const nextPage = nextProject.pages.find((entry) => entry.path === route) ?? nextProject.pages[0];
      if (nextPage === undefined) throw new Error("项目至少需要一个页面");
      const editorSessions = new Map(nextProject.pages.map((entry) => [entry.page.id, createEditorStore(entry.page, materialMetaRegistry)]));
      set((state) => ({ project: nextProject, pageSchema: nextPage.page, editorSessions, error: null, saveStatus: "saved", sessionKey: state.sessionKey + 1, canvasZoom: 1 }));
    },
    saveChanges: () => {
      const state = get();
      if (state.saveStatus === "saving" || state.saveStatus === "error") {
        saveLocalProject(state.getProjectSnapshot());
        set({ saveStatus: "saved" });
      }
    },
    getProjectSnapshot: () => {
      // 保存防抖只影响落盘时机；预览、下载和出码必须读取刚刚提交的文档内容。
      const state = get();
      return { ...state.project, pages: state.project.pages.map((entry) => ({ ...entry, page: state.editorSessions.get(entry.page.id)?.exportPage() ?? entry.page })) };
    },
  }));
}

const initialResult = loadLocalProject(materialMetaRegistry);
export const useEditorStore = createProjectEditorStore(initialResult.project, initialResult.error);
