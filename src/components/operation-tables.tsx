import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useOperationBusy } from "@/components/operation-busy";
import { pb } from "@/lib/pb";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { MoreHorizontal, RefreshCw } from "lucide-react";
import {
  OperationForm,
  type Descriptor,
  type Inspection,
} from "@/components/service-operations";
import type { OperationValue } from "@/lib/operation-fields";

type Availability = { available?: boolean; reason?: string };
type Reference = { label: string; bind?: Record<string, string> };
export type OperationTable = {
  title: string;
  row_key: string;
  columns: Record<string, { label: string; type: string }>;
  column_order?: string[];
  actions?: Record<string, Reference>;
  row_actions?: Record<string, Reference>;
};
export type TableContext = {
  table: string;
  action: string;
  row_key?: string;
  row_revision?: string;
};
export type TableRow = {
  id: string;
  revision: string;
  values: Record<string, OperationValue>;
  actions?: Record<string, Availability>;
};
type Page = { rows: TableRow[]; next_cursor?: string };
export function tableBoundValues(
  table: OperationTable,
  action: string,
  row?: TableRow,
) {
  return Object.fromEntries(
    Object.entries(row ? (table.row_actions?.[action]?.bind ?? {}) : {}).map(
      ([field, col]) => [field, row!.values[col]],
    ),
  );
}

export function OperationTables({
  serviceId,
  data,
  inspection,
}: {
  serviceId: string;
  data: Descriptor;
  inspection?: Inspection;
}) {
  const tables = data.descriptor.tables ?? {};
  return (
    <>
      {(data.descriptor.table_order ?? Object.keys(tables).sort()).map(
        (key) => (
          <OperationTableCard
            key={`${key}:${data.runtime_version}:${data.descriptor_hash}`}
            serviceId={serviceId}
            tableKey={key}
            table={tables[key]}
            data={data}
            inspection={inspection}
          />
        ),
      )}
    </>
  );
}
function OperationTableCard({
  serviceId,
  tableKey,
  table,
  data,
  inspection,
}: {
  serviceId: string;
  tableKey: string;
  table: OperationTable;
  data: Descriptor;
  inspection?: Inspection;
}) {
  const globalBusy = useOperationBusy().busy;
  const dialogRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const qc = useQueryClient();
  const [cursors, setCursors] = useState<string[]>([""]);
  const cursor = cursors.at(-1)!;
  const [selection, setSelection] = useState<{
    action: string;
    row?: TableRow;
  }>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const ready =
    inspection?.tables?.[tableKey]?.available === true &&
    inspection?.status === "ready";
  const page = useQuery({
    queryKey: [
      "operation-table",
      serviceId,
      tableKey,
      data.runtime_version,
      data.descriptor_hash,
      cursor,
    ],
    enabled: ready,
    queryFn: () =>
      pb.send<Page>(
        `/api/services/${serviceId}/operation-tables/${tableKey}/read`,
        {
          method: "POST",
          body: {
            runtime_version: data.runtime_version,
            descriptor_hash: data.descriptor_hash,
            query: { limit: 50, ...(cursor ? { cursor } : {}) },
          },
        },
      ),
    retry: false,
    refetchOnWindowFocus: false,
  });
  useEffect(() => {
    if (
      page.data &&
      !page.data.rows.length &&
      cursors.length > 1 &&
      !page.isFetching
    )
      setCursors((old) => old.slice(0, -1));
  }, [page.data, page.isFetching, cursors.length]);
  useEffect(() => {
    if (page.isError && (page.error as { status?: number })?.status === 409)
      void qc.invalidateQueries({
        queryKey: ["service-operations", serviceId],
      });
  }, [page.isError, page.error, qc, serviceId]);
  const columns = table.column_order ?? Object.keys(table.columns).sort();
  const close = () => {
    // Release secure-input focus before React removes the password field.
    const dialog = dialogRef.current;
    const focused = dialog?.ownerDocument.activeElement;
    if (focused instanceof HTMLElement && dialog?.contains(focused))
      focused.blur();
    setSelection(undefined);
  };
  const open = (action: string, row?: TableRow, opener?: HTMLElement) => {
    if (opener) openerRef.current = opener;
    setSelection({ action, row });
    setNotice("");
  };
  const refresh = () => {
    void qc.invalidateQueries({
      queryKey: ["operation-table", serviceId, tableKey, data.runtime_version, data.descriptor_hash],
    });
  };
  const complete = (status: string) => {
    if (status !== "succeeded") return;
    setNotice("Changes saved.");
    setBusy(false);
    close();
    // An action can affect multiple tables, such as creating a user and database.
    void qc.invalidateQueries({ queryKey: ["operation-table", serviceId] });
  };
  const selected = selection
    ? data.descriptor.operations[selection.action]
    : undefined;
  const context: TableContext | undefined = selection
    ? {
        table: tableKey,
        action: selection.action,
        ...(selection.row
          ? { row_key: selection.row.id, row_revision: selection.row.revision }
          : {}),
      }
    : undefined;
  return (
    <Card ref={tableRef} tabIndex={-1} className="min-w-0 outline-none">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <CardTitle>{table.title}</CardTitle>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="ghost"
            disabled={!ready || busy || globalBusy || page.isFetching}
            onClick={refresh}
          >
            <RefreshCw className="size-3.5" />
            Refresh
          </Button>
          {Object.entries(table.actions ?? {}).map(([key, ref]) => (
            <Button
              key={key}
              size="sm"
              disabled={
                !ready ||
                busy ||
                globalBusy ||
                inspection?.operations[key]?.available !== true
              }
              onClick={(event) => open(key, undefined, event.currentTarget)}
            >
              {ref.label}
            </Button>
          ))}
        </div>
      </CardHeader>
      <CardContent className="grid gap-4">
        {notice && (
          <p role="status" className="text-sm">
            {notice}
          </p>
        )}
        {!ready ? (
          <p className="text-sm text-muted-foreground">
            {inspection?.tables?.[tableKey]?.reason ||
              "Waiting for the application to be ready."}
          </p>
        ) : page.isError ? (
          <div role="alert" className="text-sm">
            <p>
              {page.error instanceof Error
                ? page.error.message
                : "The table could not be loaded."}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void page.refetch()}
            >
              Retry
            </Button>
          </div>
        ) : !page.data ? (
          <p role="status" className="text-sm text-muted-foreground">
            Loading {table.title.toLowerCase()}…
          </p>
        ) : !page.data.rows.length ? (
          <div className="grid gap-2">
            <p className="text-sm text-muted-foreground">No rows to display.</p>
            {cursors.length > 1 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCursors((old) => old.slice(0, -1))}
              >
                Previous page
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b">
                    {columns.map((key) => (
                      <th
                        key={key}
                        className="px-3 py-2 font-medium text-muted-foreground"
                      >
                        {table.columns[key].label}
                      </th>
                    ))}
                    <th className="w-12">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {page.data.rows.map((row) => (
                    <tr key={row.id} className="border-b last:border-0">
                      {columns.map((key) => (
                        <td
                          key={key}
                          className="max-w-64 break-words px-3 py-3"
                        >
                          {typeof row.values[key] === "boolean" ? (
                            <span className="rounded border px-2 py-0.5 text-xs">
                              {row.values[key] ? "Yes" : "No"}
                            </span>
                          ) : (
                            String(row.values[key] ?? "—")
                          )}
                        </td>
                      ))}
                      <td className="px-2">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              disabled={busy || globalBusy}
                              onPointerDown={(event) => {
                                openerRef.current = event.currentTarget;
                              }}
                              onKeyDown={(event) => {
                                openerRef.current = event.currentTarget;
                              }}
                              aria-label={`Actions for ${String(row.values[columns[0]] ?? row.id)}`}
                            >
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="end"
                            className="w-max min-w-0 max-w-[calc(100vw-2rem)]"
                          >
                            {Object.entries(table.row_actions ?? {}).map(
                              ([key, ref]) => (
                                <DropdownMenuItem
                                  key={key}
                                  className="whitespace-nowrap font-normal"
                                  disabled={
                                    row.actions?.[key]?.available !== true ||
                                    inspection?.operations[key]?.available !==
                                      true
                                  }
                                  onSelect={() => open(key, row)}
                                >
                                  {ref.label}
                                </DropdownMenuItem>
                              ),
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={busy || globalBusy || cursors.length === 1}
                onClick={() => setCursors((old) => old.slice(0, -1))}
              >
                Previous
              </Button>
              <span className="text-xs text-muted-foreground">
                Page {cursors.length}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={busy || globalBusy || !page.data.next_cursor}
                onClick={() =>
                  setCursors((old) => [...old, page.data!.next_cursor!])
                }
              >
                Next
              </Button>
            </div>
          </>
        )}
        <Dialog
          open={!!selection}
          onOpenChange={(open) => {
            if (!open && !busy) close();
          }}
        >
          <DialogContent
            ref={dialogRef}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              const opener = openerRef.current;
              const target =
                opener?.isConnected && !opener.matches(":disabled")
                  ? opener
                  : tableRef.current;
              target?.focus({ preventScroll: true });
            }}
            className="sm:max-w-2xl max-h-[90dvh] gap-6 overflow-y-auto p-6"
            showCloseButton={!busy}
            onInteractOutside={(e) => {
              if (busy) e.preventDefault();
            }}
            onEscapeKeyDown={(e) => {
              if (busy) e.preventDefault();
            }}
          >
            <DialogHeader>
              <DialogTitle className="pr-6 font-normal">
                {selected?.title}
              </DialogTitle>
              <DialogDescription>
                {selected?.description ||
                  (selected?.destructive
                    ? "Confirm the selected row below. This action cannot be undone."
                    : "Changes apply when the operation completes.")}
              </DialogDescription>
            </DialogHeader>
            {selected && selection && context && (
              <OperationForm
                key={`${selection.action}:${selection.row?.id ?? "header"}:${selection.row?.revision ?? ""}`}
                presentation="dialog"
                onCancel={close}
                serviceId={serviceId}
                operationKey={selection.action}
                operation={selected}
                digest={data.descriptor_hash}
                version={data.runtime_version}
                context={context}
                boundValues={tableBoundValues(
                  table,
                  selection.action,
                  selection.row,
                )}
                available={ready}
                reason="Waiting for the application."
                onResult={complete}
                onBusyChange={setBusy}
              />
            )}
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
