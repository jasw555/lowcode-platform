import { forwardRef } from "react";
import type { CSSProperties, ForwardedRef, ReactElement } from "react";

export type TableCellValue = string | number | boolean | null;

export interface TableColumn {
  readonly [key: string]: string;
  readonly key: string;
  readonly title: string;
}

export interface TableDataRow {
  readonly [key: string]: TableCellValue;
}

export interface TableVisualProps {
  readonly title: string;
  readonly columns: TableColumn[];
  readonly dataSource: TableDataRow[];
  readonly showHeader: boolean;
  readonly striped: boolean;
  readonly bordered: boolean;
  readonly fontSize: number;
  readonly textColor: string;
  readonly headerBackgroundColor: string;
  readonly borderColor: string;
  readonly emptyText: string;
}

export interface TableProps extends TableVisualProps {
  readonly className?: string;
  readonly style?: CSSProperties;
}

function formatCell(value: TableCellValue | undefined): string {
  return value === undefined || value === null ? "—" : String(value);
}

export const Table = forwardRef<HTMLDivElement, TableProps>(function Table(
  { title, columns, dataSource, showHeader, striped, bordered, fontSize, textColor, headerBackgroundColor, borderColor, emptyText, className, style }: TableProps,
  ref: ForwardedRef<HTMLDivElement>,
): ReactElement {
  const cellStyle: CSSProperties = {
    padding: "12px 16px", textAlign: "left", lineHeight: 1.5, whiteSpace: "nowrap",
    borderBottom: `1px solid ${borderColor}`,
    ...(bordered ? { borderInlineEnd: `1px solid ${borderColor}` } : {}),
  };
  return (
    <div ref={ref} className={className} style={{ width: "100%", height: "100%", overflow: "auto", boxSizing: "border-box", backgroundColor: "#ffffff", ...style }}>
      <table aria-label={title} style={{ width: "100%", borderCollapse: "collapse", color: textColor, fontSize, ...(bordered ? { border: `1px solid ${borderColor}` } : {}) }}>
        {showHeader && <thead><tr>{columns.map((column: TableColumn): ReactElement => (
          <th key={column.key} scope="col" style={{ ...cellStyle, fontWeight: 600, backgroundColor: headerBackgroundColor }}>{column.title}</th>
        ))}</tr></thead>}
        <tbody>
          {dataSource.length === 0 && emptyText && (
            <tr><td colSpan={columns.length} style={{ ...cellStyle, textAlign: "center", color: "#6b7280", padding: "32px 16px" }}>{emptyText}</td></tr>
          )}
          {dataSource.map((row: TableDataRow, index: number): ReactElement => (
            <tr key={index} style={{ backgroundColor: striped && index % 2 === 1 ? "#fafafa" : "#ffffff" }}>
              {columns.map((column: TableColumn): ReactElement => <td key={column.key} style={cellStyle}>{formatCell(Object.hasOwn(row, column.key) ? row[column.key] : undefined)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
});

Table.displayName = "Table";
