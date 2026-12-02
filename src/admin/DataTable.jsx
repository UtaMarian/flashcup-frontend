import React from "react";
import { flexRender, getCoreRowModel, getSortedRowModel, getPaginationRowModel, useReactTable } from "@tanstack/react-table";
import { Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@/components/base/table/table";
import { Pagination } from "@/components/base/pagination/pagination";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { ChevronSortDown } from "@/components/foundations/icons/chevrons";
import { cx } from "@/utils/cx";

/*
  AdminDataTable — TanStack Table for state (sorting, paging), BoardUI's
  React Aria table primitives for markup, keyboard navigation and styling.

  Server mode (`manual`): pass `sorting` + `onSortingChange`, `page`,
  `pageCount`, `onPageChange` and the current page of `data`; the caller
  fetches. Client mode: pass all rows and it sorts/pages locally.

  columns: TanStack column defs, plus `meta: { className, align: "end" }`.
  The first column is the row header (what screen readers announce per row).
*/
function SortChevron({ dir }) {
  return (
    <ChevronSortDown
      aria-hidden
      className={cx(
        "size-5 shrink-0 transition-[transform,color] duration-150",
        dir === "asc" && "rotate-180",
        dir ? "text-text-secondary" : "text-text-tertiary opacity-0 group-hover:opacity-100",
      )}
    />
  );
}

export function AdminDataTable({
  columns, data, getRowId, isLoading = false, emptyText = "Nimic de afișat.", onRowAction, label,
  manual = false, sorting, onSortingChange, page, pageCount, onPageChange,
  pageSize = 25, size = "sm", className, footerStart, initialSorting = [],
}) {
  const [localSorting, setLocalSorting] = React.useState(initialSorting);
  const [localPage, setLocalPage] = React.useState({ pageIndex: 0, pageSize });

  const table = useReactTable({
    data,
    columns,
    getRowId,
    state: {
      sorting: manual ? sorting : localSorting,
      ...(manual ? {} : { pagination: localPage }),
    },
    onSortingChange: manual ? onSortingChange : setLocalSorting,
    onPaginationChange: manual ? undefined : setLocalPage,
    manualSorting: manual,
    manualPagination: manual,
    enableSortingRemoval: false,
    sortDescFirst: true,
    getCoreRowModel: getCoreRowModel(),
    ...(manual ? {} : { getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel() }),
  });

  const headers = table.getHeaderGroups()[0].headers;
  const rows = table.getRowModel().rows;
  const curPage = manual ? page : localPage.pageIndex + 1;
  const totalPages = manual ? pageCount : table.getPageCount();
  const goTo = manual ? onPageChange : (p) => table.setPageIndex(p - 1);
  const alignCls = (col) => (col.columnDef.meta?.align === "end" ? "text-end" : "");

  return (
    <div className={cx("flex min-w-0 flex-col", className)}>
      <Table
        size={size}
        aria-label={label}
        onRowAction={onRowAction ? (key) => onRowAction(String(key)) : undefined}
        containerClassName={cx("transition-opacity duration-200", isLoading && rows.length > 0 && "opacity-60")}
      >
        <TableHeader>
          {headers.map((h, i) => {
            const col = h.column;
            const canSort = col.getCanSort();
            const labelNode = flexRender(col.columnDef.header, h.getContext());
            return (
              <TableColumn key={h.id} id={h.id} isRowHeader={i === 0} className={cx(col.columnDef.meta?.className, alignCls(col))}>
                {canSort ? (
                  <button
                    type="button"
                    onClick={col.getToggleSortingHandler()}
                    aria-label={typeof col.columnDef.header === "string" ? `Sortează după ${col.columnDef.header}` : undefined}
                    className={cx("group inline-flex cursor-pointer items-center gap-0.5", col.columnDef.meta?.align === "end" && "flex-row-reverse")}
                  >
                    {labelNode}
                    <SortChevron dir={col.getIsSorted()} />
                  </button>
                ) : labelNode}
              </TableColumn>
            );
          })}
        </TableHeader>
        <TableBody
          renderEmptyState={() => (
            <div className="flex h-32 items-center justify-center text-body-2-regular text-text-tertiary">{emptyText}</div>
          )}
        >
          {isLoading && rows.length === 0
            ? Array.from({ length: 8 }, (_, r) => (
              <TableRow key={`sk-${r}`} id={`sk-${r}`}>
                {headers.map((h) => (
                  <TableCell key={h.id} className={h.column.columnDef.meta?.className}>
                    <Skeleton shape="text" className="h-3.5 w-3/4" />
                  </TableCell>
                ))}
              </TableRow>
            ))
            : rows.map((row) => (
              <TableRow key={row.id} id={row.id} className={onRowAction ? "cursor-pointer hover:bg-background-secondary-default" : undefined}>
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id} className={cx(cell.column.columnDef.meta?.className, alignCls(cell.column))}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))}
        </TableBody>
      </Table>

      {(totalPages > 1 || footerStart) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-table px-3 pt-3">
          <div className="text-caption-1-regular text-text-tertiary">{footerStart}</div>
          {totalPages > 1 && <Pagination page={curPage} totalPages={totalPages} onChange={goTo} />}
        </div>
      )}
    </div>
  );
}
