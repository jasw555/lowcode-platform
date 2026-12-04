import type {
  ComponentLayout,
  EventBinding,
  PageCanvas,
  PageSchema,
} from "@low-code/core";

/** 虚拟页面根节点，仅用于编辑器寻址；业务组件不得占用此 ID，也不会将根节点导出到 DSL。 */
export const EDITOR_ROOT_NODE_ID = "ROOT";

/** 连续编辑的历史合并选项，不会延迟文档写入或订阅通知。 */
export interface MutationOptions {
  /** 与前一次同节点、同字段操作的最大间隔；省略或不大于零时各次操作独立撤销。 */
  readonly throttleMs?: number;
  /** 同节点内区分不同属性或轴，例如 layout:x；切换选择、离散操作和历史跳转会切断合并。 */
  readonly historyKey?: string;
}

/** 新建叶子节点的输入。Props 与物料默认值合并，布局默认值仍须满足目标父级范围。 */
export interface AddNodeOptions {
  readonly componentName: string;
  readonly parentId: string;
  readonly props?: Readonly<Record<string, unknown>>;
  readonly layout?: ComponentLayout;
  readonly select?: boolean;
}

/** 节点只读视图；props、events、layout 来自冻结文档，dom 是不进入历史的实时实例。 */
export interface NodeModel {
  readonly id: string;
  readonly componentName: string;
  readonly displayName: string;
  readonly parentId: string | null;
  readonly childIds: readonly string[];
  readonly props: Readonly<Record<string, unknown>>;
  readonly events: Readonly<Record<string, EventBinding>>;
  readonly layout: ComponentLayout | null;
  readonly dom: HTMLElement | null;
  readonly isDeletable: boolean;
}

/** 最近一次完整提交的稳定快照；事务执行中读取不会暴露尚未校验的中间状态。 */
export interface EditorSnapshot {
  readonly page: PageSchema;
  readonly nodes: ReadonlyMap<string, NodeModel>;
  readonly selectedNodeId: string | null;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

/** 同步单页编辑 API。节点操作支持撤销，选择、DOM、页面标题及画布尺寸由会话独立管理。 */
export interface EditorStore {
  /** 返回共享只读快照；需要可修改的页面副本时使用 exportPage。 */
  readonly getSnapshot: () => EditorSnapshot;
  /** 订阅提交通知，返回幂等取消函数；通知中新增的订阅从下一次提交开始接收通知。 */
  readonly subscribe: (listener: () => void) => () => void;
  /** 返回独立的可序列化深拷贝；修改返回值不会影响当前文档及历史。 */
  readonly exportPage: () => PageSchema;
  readonly addNode: (options: AddNodeOptions) => string;
  /** 同时删除后代并清理指向被删节点的结构化事件步骤。 */
  readonly deleteNode: (id: string) => void;
  /** updater 仅修改传入草稿；提交时重新复制并校验，外部对象不能污染未来的历史快照。 */
  readonly setProps: (
    id: string,
    updater: (draft: Record<string, unknown>) => void,
    options?: MutationOptions,
  ) => void;
  /** 替换完整布局而非合并补丁；坐标相对于直属父容器，调用方应保留未修改字段。 */
  readonly setLayout: (id: string, layout: ComponentLayout, options?: MutationOptions) => void;
  /** 替换该节点全部事件绑定，写入前检查声明的事件、目标和参数。 */
  readonly setEvents: (
    id: string,
    events: Readonly<Record<string, EventBinding>>,
    options?: MutationOptions,
  ) => void;
  /** 选择业务节点或虚拟根；省略 ID 清空选择，不进入节点撤销历史。 */
  readonly selectNode: (id?: string) => void;
  /** ref 挂载时注册，卸载时传 null；不会提交文档、通知订阅或产生历史记录。 */
  readonly registerDom: (id: string, element: HTMLElement | null) => void;
  readonly setPageTitle: (title: string) => void;
  /** 设置画布尺寸但不加入节点历史；应先确保当前节点仍在新边界内。 */
  readonly setCanvasSize: (canvas: PageCanvas) => void;
  /** 按当前画布校验并恢复上一份节点树；若新画布容不下旧布局则抛错且保留历史位置。 */
  readonly undo: () => void;
  readonly redo: () => void;
  /**
   * 同步执行多个修改，最外层结束时一次校验、一次通知并生成一条节点历史。
   * 回调不得使用 async/await；异步准备工作应先完成，再把最终修改放入事务。
   */
  readonly transaction: (callback: () => void) => void;
}
