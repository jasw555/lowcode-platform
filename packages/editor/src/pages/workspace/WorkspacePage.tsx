import {
  AppstoreOutlined, ClockCircleOutlined, DeleteOutlined, FileOutlined,
  HddOutlined, LogoutOutlined, PlusOutlined, SearchOutlined, UserOutlined,
} from "@ant-design/icons";
import { Alert, Button, Input, Modal } from "antd";
import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { editorUrl, navigateApp } from "../../app/router";
import { PlatformBrand } from "../../components/PlatformBrand";
import { logoutMockAccount } from "../../features/auth/mockAuth";
import { createWorkspaceProject, deleteWorkspaceProject, loadWorkspaceProjects } from "../../features/workspace/workspaceRepository";
import { getProjectCatalogSnapshot, subscribeProjectCatalog, type ProjectCatalogEntry } from "../../persistence/projectCatalogRepository";

interface WorkspaceData {
  entries: ProjectCatalogEntry[];
  error: string | null;
}

const recentPeriod = 7 * 24 * 60 * 60 * 1000;
const dateFormat = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
});

function loadData(raw?: string): WorkspaceData {
  try {
    return { entries: loadWorkspaceProjects(raw), error: null };
  } catch (cause: unknown) {
    return { entries: [], error: cause instanceof Error ? cause.message : "项目读取失败" };
  }
}

function initializeWorkspace(): { error: string | null } {
  return { error: getProjectCatalogSnapshot() === null ? loadData().error : null };
}

export function WorkspacePage(): ReactNode {
  const [initial, setInitial] = useState(initializeWorkspace);
  const catalog = useSyncExternalStore(subscribeProjectCatalog, getProjectCatalogSnapshot);
  const data = useMemo((): WorkspaceData => {
    if (catalog === undefined) return { entries: [], error: "无法访问浏览器存储" };
    if (catalog === null) return { entries: [], error: initial.error };
    return loadData(catalog);
  }, [catalog, initial]);
  const [search, setSearch] = useState("");
  const [recentOnly, setRecentOnly] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProjectCatalogEntry | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [openedAt] = useState(Date.now);
  const entries = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase();
    return data.entries.filter(({ project, updatedAt }) =>
      project.title.toLocaleLowerCase().includes(keyword) &&
      (!recentOnly || Date.parse(updatedAt) >= openedAt - recentPeriod));
  }, [data.entries, openedAt, recentOnly, search]);

  const createProject = (): void => {
    try {
      const project = createWorkspaceProject(title);
      navigateApp(editorUrl(project.id));
    } catch (cause: unknown) {
      setCreateError(cause instanceof Error ? cause.message : "创建项目失败");
    }
  };

  const deleteProject = (): void => {
    if (deleteTarget === null) return;
    try {
      deleteWorkspaceProject(deleteTarget.project.id);
      setDeleteTarget(null);
    } catch (cause: unknown) {
      setDeleteError(cause instanceof Error ? cause.message : "删除项目失败，请重试");
    }
  };

  return (
    <div className="workspace-page" data-testid="workspace-page">
      <aside className="workspace-sidebar">
        <PlatformBrand />
        <nav aria-label="工作空间">
          <button type="button" aria-pressed={!recentOnly} onClick={() => setRecentOnly(false)}>
            <AppstoreOutlined aria-hidden="true" />全部项目
          </button>
          <button type="button" aria-pressed={recentOnly} onClick={() => setRecentOnly(true)}>
            <ClockCircleOutlined aria-hidden="true" />最近编辑
          </button>
        </nav>
        <div className="workspace-account">
          <UserOutlined aria-hidden="true" /><span>管理员</span>
          <Button type="text" aria-label="退出登录" title="退出登录" icon={<LogoutOutlined />}
            onClick={() => { logoutMockAccount(); navigateApp("/login", true); }} />
        </div>
      </aside>
      <main className="workspace-main">
        <div className="workspace-content">
          <header className="workspace-heading">
            <div>
              <span className="workspace-location"><HddOutlined aria-hidden="true" />本机工作区</span>
              <h1>{recentOnly ? "最近编辑" : "全部项目"}</h1>
            </div>
            <Button icon={<PlusOutlined aria-hidden="true" />} type="primary" disabled={data.error !== null}
              onClick={() => { setTitle(""); setCreateError(null); setCreateOpen(true); }}>新建项目</Button>
          </header>
          {data.error !== null && (
            <Alert type="error" showIcon message="项目目录读取失败" description={data.error} action={<Button onClick={() => setInitial(initializeWorkspace())}>重试</Button>} />
          )}
          <div className="workspace-project-tools">
            <Input aria-label="搜索项目" allowClear placeholder="搜索项目" prefix={<SearchOutlined aria-hidden="true" />}
              value={search} onChange={(event) => setSearch(event.target.value)} />
            <span aria-live="polite">{recentOnly && "近 7 天 · "}{entries.length} 个项目</span>
          </div>
          <table className="project-list" aria-label="项目列表">
            <thead>
              <tr><th scope="col">项目名称</th><th scope="col">首页尺寸</th><th scope="col">页数</th>
                <th scope="col">最近编辑</th><th scope="col" aria-label="操作" /></tr>
            </thead>
            <tbody>
              {entries.map((entry) => {
                const { project, updatedAt } = entry;
                const canvas = project.pages[0]?.page.canvas;
                const dimensions = canvas && `${canvas.width} × ${canvas.height}`;
                return (
                  <tr key={project.id} data-testid="project-row">
                    <th scope="row">
                      <button type="button" className="project-name" aria-label={`编辑项目：${project.title}`}
                        title={project.title} onClick={() => navigateApp(editorUrl(project.id))}>
                        <span className="project-name__icon"><FileOutlined aria-hidden="true" /></span>
                        <span className="project-name__text">{project.title}</span>
                      </button>
                    </th>
                    <td className="project-size">{dimensions}</td>
                    <td className="project-pages">{project.pages.length}</td>
                    <td className="project-modified"><time dateTime={updatedAt}>{dateFormat.format(Date.parse(updatedAt))}</time></td>
                    <td className="project-actions">
                      <Button type="text" icon={<DeleteOutlined />} aria-label={`删除项目：${project.title}`} title="删除项目"
                        onClick={() => { setDeleteError(null); setDeleteTarget(entry); }} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </main>
      <Modal open={createOpen} title="新建项目" okText="创建并编辑" cancelText="取消"
        onCancel={() => setCreateOpen(false)} onOk={createProject} destroyOnHidden>
        <div className="page-dialog__fields">
          <label className="setting-field">
            <span className="setting-field__label">项目名称</span>
            <Input autoFocus value={title} maxLength={80} onChange={(event) => setTitle(event.target.value)} onPressEnter={createProject} />
          </label>
          {createError && <Alert type="error" message={createError} />}
        </div>
      </Modal>
      <Modal open={deleteTarget !== null} title="删除项目" okText="确认删除" cancelText="取消"
        okButtonProps={{ danger: true }} cancelButtonProps={{ "aria-label": "取消" }} onCancel={() => setDeleteTarget(null)} onOk={deleteProject} destroyOnHidden>
        <p>确定删除“{deleteTarget?.project.title}”及其全部 {deleteTarget?.project.pages.length} 个页面吗？删除后无法恢复。</p>
        {deleteError && <Alert type="error" showIcon message={deleteError} />}
      </Modal>
    </div>
  );
}
