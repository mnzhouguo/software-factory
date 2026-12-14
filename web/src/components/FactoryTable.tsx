import { Table, type TableProps } from "antd";
import { useMemo } from "react";
import { FactoryEmpty } from "./FactoryEmpty";
import "./FactoryTable.css";

export type FactoryTableProps<RecordType extends object = Record<string, unknown>> =
  Omit<TableProps<RecordType>, "scroll"> & {
    /** 仅允许纵向滚动高度；禁止横向 scroll.x */
    scrollY?: number | string;
  };

function normalizeColumns<RecordType extends object>(
  columns: TableProps<RecordType>["columns"],
): TableProps<RecordType>["columns"] {
  if (!columns) return columns;
  return columns.map((col) => {
    if (!col || !("dataIndex" in col || "title" in col || "key" in col)) {
      return col;
    }
    const next = { ...col } as NonNullable<TableProps<RecordType>["columns"]>[number];
    if (
      next &&
      typeof next === "object" &&
      "ellipsis" in next === false &&
      !("children" in next)
    ) {
      (next as { ellipsis?: boolean }).ellipsis = true;
    }
    return next;
  });
}

/**
 * 控制台标准表格：固定布局、列省略、禁止横向滚动条。
 * 所有一级页列表请使用本组件，不要直接使用 antd Table / 原生 <table>。
 */
export function FactoryTable<RecordType extends object = Record<string, unknown>>({
  className,
  columns,
  scrollY,
  tableLayout = "fixed",
  pagination,
  size = "middle",
  locale,
  ...rest
}: FactoryTableProps<RecordType>) {
  const normalized = useMemo(
    () => normalizeColumns(columns),
    [columns],
  );

  const scroll = scrollY != null ? { y: scrollY } : undefined;

  return (
    <Table<RecordType>
      {...rest}
      size={size}
      tableLayout={tableLayout}
      columns={normalized}
      scroll={scroll}
      locale={{
        emptyText: <FactoryEmpty />,
        ...locale,
      }}
      pagination={
        pagination === false
          ? false
          : {
              size: "small",
              showSizeChanger: false,
              ...(typeof pagination === "object" ? pagination : {}),
            }
      }
      className={["factory-table", className].filter(Boolean).join(" ")}
    />
  );
}
