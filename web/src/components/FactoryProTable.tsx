import {
  ProTable,
  type ProColumns,
  type ProTableProps,
} from "@ant-design/pro-components";
import { useMemo } from "react";
import { FactoryEmpty } from "./FactoryEmpty";
import "./FactoryTable.css";

export type FactoryProTableProps<
  DataSource extends Record<string, any> = Record<string, any>,
  U extends Record<string, any> = Record<string, any>,
> = Omit<ProTableProps<DataSource, U>, "scroll"> & {
  /** 仅允许纵向滚动；组件内禁止 scroll.x，避免横向滚动条 */
  scrollY?: number | string;
};

function normalizeProColumns<DataSource extends Record<string, any>>(
  columns?: ProColumns<DataSource>[],
): ProColumns<DataSource>[] | undefined {
  if (!columns) return columns;
  return columns.map((col) => {
    if (col.ellipsis != null) return col;
    if (col.valueType === "option") return col;
    return { ...col, ellipsis: true };
  });
}

/**
 * 控制台 ProTable 封装：与 FactoryTable 相同的禁横滚约束。
 * 目标中心等带工具栏列表请用本组件，不要直接使用 ProTable。
 */
export function FactoryProTable<
  DataSource extends Record<string, any> = Record<string, any>,
  U extends Record<string, any> = Record<string, any>,
>({
  className,
  columns,
  scrollY,
  search = false,
  tableLayout = "fixed",
  cardBordered = true,
  pagination,
  options,
  locale,
  ...rest
}: FactoryProTableProps<DataSource, U>) {
  const normalized = useMemo(
    () => normalizeProColumns(columns),
    [columns],
  );

  const scroll = scrollY != null ? { y: scrollY } : undefined;

  return (
    <ProTable<DataSource, U>
      {...rest}
      search={search}
      columns={normalized}
      tableLayout={tableLayout}
      cardBordered={cardBordered}
      scroll={scroll}
      locale={{
        emptyText: <FactoryEmpty />,
        ...locale,
      }}
      options={
        options === false
          ? false
          : {
              density: true,
              setting: true,
              ...(typeof options === "object" ? options : {}),
            }
      }
      pagination={
        pagination === false
          ? false
          : {
              size: "small",
              showSizeChanger: false,
              ...(typeof pagination === "object" ? pagination : {}),
            }
      }
      className={["factory-table", "factory-pro-table", className]
        .filter(Boolean)
        .join(" ")}
    />
  );
}
