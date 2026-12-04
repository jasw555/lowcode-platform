import { cleanup, render } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Card } from "../basic/Card/prod";
import { cardDefaultProps, cardMeta } from "../basic/Card/meta";
import { Divider } from "../basic/Divider/prod";
import { dividerDefaultProps, dividerMeta } from "../basic/Divider/meta";
import { Tag } from "../basic/Tag/prod";
import { tagDefaultProps, tagMeta } from "../basic/Tag/meta";
import { Alert, type AlertType } from "../basic/Alert/prod";
import { alertDefaultProps, alertMeta } from "../basic/Alert/meta";
import { Progress } from "../basic/Progress/prod";
import { progressDefaultProps, progressMeta } from "../basic/Progress/meta";
import { Statistic } from "../basic/Statistic/prod";
import { statisticDefaultProps, statisticMeta } from "../basic/Statistic/meta";
import { Table } from "../basic/Table/prod";
import { tableDefaultProps, tableMeta } from "../basic/Table/meta";

afterEach(cleanup);

describe("展示物料的数据契约", () => {
  const metas = [cardMeta, dividerMeta, tagMeta, alertMeta, progressMeta, statisticMeta, tableMeta];

  it.each(metas)("$componentName 的默认属性合法且可序列化", (meta): void => {
    expect(meta.propsSchema.safeParse(meta.defaultProps).success).toBe(true);
    expect(JSON.parse(JSON.stringify(meta.defaultProps))).toEqual(meta.defaultProps);
    expect(meta.propsSchema.safeParse({ ...meta.defaultProps, unsupported: true }).success).toBe(false);
    expect(meta.exportConfig.dependencies).toEqual({});
    expect(meta.exportConfig.source).not.toMatch(/from ["'](?:@low-code|antd|\.\/)/);
  });

  it.each([
    { meta: cardMeta, patch: { borderRadius: -1 } },
    { meta: dividerMeta, patch: { lineStyle: "double" } },
    { meta: tagMeta, patch: { fontSize: 0 } },
    { meta: alertMeta, patch: { type: "danger" } },
    { meta: progressMeta, patch: { percent: -1 } },
    { meta: progressMeta, patch: { percent: 101 } },
    { meta: progressMeta, patch: { percent: Number.NaN } },
    { meta: statisticMeta, patch: { precision: 1.5 } },
    { meta: statisticMeta, patch: { precision: 7 } },
    { meta: statisticMeta, patch: { value: Number.POSITIVE_INFINITY } },
    { meta: tableMeta, patch: { columns: [] } },
    { meta: tableMeta, patch: { columns: [{ key: "name", title: "名称" }, { key: "name", title: "重名" }] } },
    { meta: tableMeta, patch: { columns: [{ key: "", title: "名称" }] } },
    { meta: tableMeta, patch: { columns: [{ key: " name", title: "名称" }] } },
    { meta: tableMeta, patch: { columns: [{ key: "constructor", title: "名称" }] } },
    { meta: tableMeta, patch: { columns: [{ key: "name", title: "名称", hidden: true }] } },
    { meta: tableMeta, patch: { dataSource: [{ name: { nested: true } }] } },
    { meta: tableMeta, patch: { dataSource: [{ count: Number.POSITIVE_INFINITY }] } },
  ])("拒绝 $meta.componentName 的非法属性 $patch", ({ meta, patch }): void => {
    expect(meta.propsSchema.safeParse({ ...meta.defaultProps, ...patch }).success).toBe(false);
  });
});

describe("展示物料的生产渲染", () => {
  it("卡片以同一根节点承接 ref 和绝对定位子节点", () => {
    const rootRef = createRef<HTMLDivElement>();
    const { getByText, getByRole, rerender } = render(
      <Card {...cardDefaultProps} ref={rootRef}>
        <span style={{ position: "absolute", left: 24, top: 72 }}>卡片内容</span>
      </Card>,
    );
    const child = getByText("卡片内容");
    expect(child.parentElement).toBe(rootRef.current);
    expect(rootRef.current?.style.position).toBe("relative");
    expect(rootRef.current?.style.isolation).toBe("isolate");
    expect(getByRole("heading", { name: "卡片标题" }).style.pointerEvents).toBe("none");
    rerender(<Card {...cardDefaultProps} showTitle={false} ref={rootRef}>保留内容</Card>);
    expect(rootRef.current?.querySelector("h3")).toBeNull();
    expect(getByText("保留内容")).toBe(rootRef.current);
  });

  it("分割线展示文字并应用虚线、颜色和粗细", () => {
    const { getByRole, getByText, rerender } = render(
      <Divider {...dividerDefaultProps} text="详细信息" lineStyle="dashed" color="#1677ff" thickness={2} />,
    );
    const divider = getByRole("separator");
    expect(divider.getAttribute("aria-orientation")).toBe("horizontal");
    expect(getByText("详细信息")).toBeTruthy();
    expect(divider.firstElementChild?.getAttribute("style")).toContain("2px dashed");
    rerender(<Divider {...dividerDefaultProps} />);
    expect(divider.childElementCount).toBe(1);
  });

  it("标签展示文案并应用指定主题色", () => {
    const { getByText } = render(<Tag {...tagDefaultProps} text="已完成" textColor="#389e0d" />);
    expect(getByText("已完成").style.color).toBe("rgb(56, 158, 13)");
  });

  it.each<AlertType>(["success", "info", "warning", "error"])("%s 提示有正确语义和描述", (type): void => {
    const { getByRole, getByText } = render(<Alert {...alertDefaultProps} type={type} description="审批结果将通过邮件发送" />);
    expect(getByRole(type === "error" || type === "warning" ? "alert" : "status")).toBeTruthy();
    expect(getByText(alertDefaultProps.title)).toBeTruthy();
    expect(getByText("审批结果将通过邮件发送")).toBeTruthy();
  });

  it("进度条同步可见值、填充宽度和无障碍数值", () => {
    const { getByRole, getByText, queryByText, rerender } = render(<Progress {...progressDefaultProps} percent={75} />);
    const progress = getByRole("progressbar", { name: "完成进度" });
    expect(progress.getAttribute("aria-valuenow")).toBe("75");
    expect(progress.getAttribute("aria-valuemin")).toBe("0");
    expect(progress.getAttribute("aria-valuemax")).toBe("100");
    expect(progress.querySelector(":scope > div > div")?.getAttribute("style")).toContain("width: 75%");
    expect(getByText("75%")).toBeTruthy();
    rerender(<Progress {...progressDefaultProps} percent={0} showInfo={false} />);
    expect(queryByText("0%")).toBeNull();
    expect(progress.getAttribute("aria-valuenow")).toBe("0");
  });

  it("统计数值应用小数位、千分位和前后缀", () => {
    const { getByText, rerender } = render(<Statistic {...statisticDefaultProps} value={12345.6} precision={2} prefix="¥" suffix="元" />);
    expect(getByText("12,345.60")).toBeTruthy();
    expect(getByText("¥")).toBeTruthy();
    expect(getByText("元")).toBeTruthy();
    rerender(<Statistic {...statisticDefaultProps} value={-12345.6} precision={1} useGrouping={false} />);
    expect(getByText("-12345.6")).toBeTruthy();
  });

  it("表格按列展示示例行并提供滚动容器", () => {
    const { getByRole, getAllByRole, getByText } = render(<Table {...tableDefaultProps} />);
    const table = getByRole("table", { name: "数据表格" });
    expect(getAllByRole("columnheader").map((cell: HTMLElement): string | null => cell.textContent)).toEqual(["名称", "状态", "数量"]);
    expect(getAllByRole("row")).toHaveLength(4);
    expect(getByText("设备巡检")).toBeTruthy();
    expect(table.parentElement?.style.overflow).toBe("auto");
  });

  it("表格将空值和缺失字段显示为占位符并保留零值、布尔值", () => {
    const { getAllByRole } = render(<Table {...tableDefaultProps}
      columns={[{ key: "missing", title: "缺失" }, { key: "toString", title: "未配置" }, { key: "count", title: "数量" }, { key: "active", title: "状态" }, { key: "note", title: "备注" }]}
      dataSource={[{ count: 0, active: false, note: null }]} />);
    expect(getAllByRole("cell").map((cell: HTMLElement): string | null => cell.textContent)).toEqual(["—", "—", "0", "false", "—"]);
  });

  it("表格空数据态保留列跨度，支持隐藏表头", () => {
    const { getByRole, queryByRole } = render(<Table {...tableDefaultProps} dataSource={[]} showHeader={false} emptyText="还没有记录" />);
    expect(getByRole("cell", { name: "还没有记录" }).getAttribute("colspan")).toBe("3");
    expect(queryByRole("columnheader")).toBeNull();
  });
});
