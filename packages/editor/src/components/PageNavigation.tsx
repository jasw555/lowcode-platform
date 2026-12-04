import { DownOutlined, RightOutlined, PlusOutlined, SettingOutlined } from "@ant-design/icons";
import { Alert, Button, Input, Modal, Popconfirm, Space, Tooltip, Typography } from "antd";
import { useState, type ReactNode } from "react";

import { useEditorStore } from "../hooks/useEditorStore";

/** 页面对话框保留独立输入草稿，只有通过项目 Store 的唯一性校验后才提交名称和路由。 */
export function PageNavigation(): ReactNode {
  const project = useEditorStore((state) => state.project);
  const pageId = useEditorStore((state) => state.pageSchema.id);
  const [mode, setMode] = useState<"create" | "edit" | null>(null);
  const [title, setTitle] = useState("");
  const [path, setPath] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const current = project.pages.find((entry) => entry.page.id === pageId);

  const openDialog = (nextMode: "create" | "edit"): void => {
    let index = 1;
    while (project.pages.some((entry) => entry.path === `/page-${index}`)) {
      index += 1;
    }
    setTitle(nextMode === "create" ? `页面 ${index}` : current?.page.title ?? "");
    setPath(nextMode === "create" ? `/page-${index}` : current?.path ?? "/");
    setError(null);
    setMode(nextMode);
  };

  const savePage = (): void => {
    try {
      const state = useEditorStore.getState();
      if (mode === "create") {
        state.addPage(title, path.trim());
      } else {
        state.updateCurrentPage(title, path.trim());
      }
      setMode(null);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "页面保存失败");
    }
  };

  return (
    <section className="editor-page-manager" aria-label="项目页面管理">
      <div className="editor-page-manager__heading">
        <button type="button" className="editor-page-manager__toggle" aria-label={collapsed ? "展开页面列表" : "收起页面列表"} aria-expanded={!collapsed} onClick={(): void => setCollapsed(!collapsed)}>
          {collapsed ? <RightOutlined /> : <DownOutlined />}<strong title={project.title}>页面</strong><span>{project.pages.length}</span>
        </button>
        <Space size={2}>
          <Tooltip title="新建页面"><Button type="text" aria-label="新建页面" icon={<PlusOutlined />} onClick={() => openDialog("create")} size="small" /></Tooltip>
          <Tooltip title="页面设置"><Button type="text" aria-label="页面设置" icon={<SettingOutlined />} onClick={() => openDialog("edit")} size="small" /></Tooltip>
        </Space>
      </div>
      <nav aria-label="页面导航" className="editor-page-list" hidden={collapsed}>
        {project.pages.map(({ page, path }) => <a key={page.id} href={`#${path}`} aria-label={page.title.trim() || "未命名页面"} aria-current={page.id === pageId ? "page" : undefined}><span>{page.title.trim() || "未命名页面"}</span><small>{path}</small></a>)}
      </nav>
      {collapsed ? <div className="editor-page-manager__current" title={current?.page.title}><span>{current?.page.title}</span><small>{current?.path}</small></div> : null}
      <Modal
        destroyOnHidden
        footer={
          <div className="page-dialog__footer">
            {mode === "edit" ? (
              <Popconfirm
                cancelText="取消"
                description="该页面的内容和编辑历史将被删除。"
                okText="删除"
                okButtonProps={{ "aria-label": "确认删除页面" }}
                onConfirm={() => {
                  try {
                    useEditorStore.getState().deleteCurrentPage();
                    setMode(null);
                  } catch (cause: unknown) {
                    setError(cause instanceof Error ? cause.message : "页面删除失败");
                  }
                }}
                title={`删除“${current?.page.title ?? "当前页面"}”？`}
              >
                <Button danger disabled={project.pages.length <= 1}>删除页面</Button>
              </Popconfirm>
            ) : <span />}
            <Space>
              <Button onClick={() => setMode(null)}>取消</Button>
              <Button onClick={savePage} type="primary">{mode === "create" ? "创建页面" : "保存设置"}</Button>
            </Space>
          </div>
        }
        onCancel={() => setMode(null)}
        open={mode !== null}
        title={mode === "create" ? "新建页面" : "页面设置"}
      >
        <div className="page-dialog__fields">
          <label className="setting-field">
            <span className="setting-field__label">页面名称</span>
            <Input onChange={(event) => setTitle(event.target.value)} onPressEnter={savePage} value={title} />
          </label>
          <label className="setting-field">
            <span className="setting-field__label">页面路由</span>
            <Input onChange={(event) => setPath(event.target.value)} onPressEnter={savePage} placeholder="/about" value={path} />
          </label>
          <Typography.Text type="secondary">
            路由以 / 开头，例如 /about 或 /help/start
          </Typography.Text>
          {error === null ? null : <Alert message={error} showIcon type="error" />}
        </div>
      </Modal>
    </section>
  );
}
