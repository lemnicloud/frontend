import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { pb, type Service } from "@/lib/pb";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Value = string | number | boolean | string[] | null;
type Field = { type: "text" | "textarea" | "password" | "email" | "url" | "integer" | "number" | "boolean" | "select" | "multiselect"; label: string; description?: string; required?: boolean; default?: Value; min_length?: number; max_length?: number; minimum?: number; maximum?: number; options?: Record<string, string> };
type Operation = { title: string; description?: string; post_install?: boolean; read?: boolean; fields: Record<string, Field>; field_order?: string[]; submit_label?: string };
type Descriptor = { descriptor: { protocol: number; operations: Record<string, Operation>; operation_order?: string[] }; descriptor_hash: string; runtime_version: string };
type Event = { type: "progress" | "result" | "error"; success?: boolean; message?: string; fields?: Record<string, string> };
type Run = { id: string; operation: string; status: "queued" | "running" | "succeeded" | "failed" | "unknown"; events?: Event[]; created: string };
type Inspection = { status: string; operations: Record<string, { available?: boolean; reason?: string }> };
const active = (run?: Run) => run?.status === "queued" || run?.status === "running";
const message = (error: unknown) => error instanceof Error ? error.message : "The request failed.";
export const postInstallKey = (id: string) => `service-post-install:${id}`;
const ordered = (items: Record<string, unknown>, order?: string[]) => order ?? Object.keys(items).sort();
export function operationDefaults(operation: Operation) { return Object.fromEntries(Object.entries(operation.fields).filter(([, f]) => f.type !== "password" && (f.default !== undefined || f.type === "boolean")).map(([key, f]) => [key, f.default ?? false])) as Record<string, Value>; }

export function ServiceOperations({ service, postInstall = false }: { service: Service; postInstall?: boolean }) {
  const descriptor = useQuery({ queryKey: ["service-operations", service.id], queryFn: () => pb.send<Descriptor>(`/api/services/${service.id}/operations`, {}), retry: false, refetchInterval: postInstall ? 5000 : false, refetchOnWindowFocus: false });
  const inspection = useQuery({ queryKey: ["service-operation-inspection", service.id, descriptor.data?.descriptor_hash], enabled: !!descriptor.data, queryFn: () => pb.send<Inspection>(`/api/services/${service.id}/operations/inspect`, { method: "POST", body: {} }), retry: false, refetchInterval: 5000 });
  const history = useQuery({ queryKey: ["service-operation-runs", service.id], enabled: !postInstall, queryFn: () => pb.send<{ items: Run[] }>(`/api/services/${service.id}/operation-runs`, {}), refetchInterval: 3000 });
  if (!descriptor.data) return <div className="grid gap-3 border p-4" role="status"><p className="text-sm">{descriptor.isError ? message(descriptor.error) : "Loading management operations…"}</p><Button variant="outline" size="sm" onClick={() => void descriptor.refetch()}>Retry</Button></div>;
  const data = descriptor.data;
  const keys = ordered(data.descriptor.operations, data.descriptor.operation_order).filter((key) => !postInstall || data.descriptor.operations[key].post_install);
  return <div className="grid min-w-0 gap-4">
    {!keys.length && <p className="text-sm text-muted-foreground">{postInstall ? "This runtime has no post-install operations. All available operations are in Manage." : "This runtime has no management operations."}</p>}
    {inspection.isError && <div role="alert" className="border p-4 text-sm">Application state could not be read. <Button size="sm" variant="outline" onClick={() => void inspection.refetch()}>Retry</Button></div>}
    {keys.map((key) => { const available = inspection.data?.operations[key]; return <OperationForm key={`${key}:${data.runtime_version}:${data.descriptor_hash}`} serviceId={service.id} operationKey={key} operation={data.descriptor.operations[key]} digest={data.descriptor_hash} version={data.runtime_version} available={available?.available === true && inspection.data?.status === "ready"} reason={available?.reason || (inspection.isFetching && !inspection.data ? "Checking application state…" : "This operation is not available yet.")} />; })}
    {!postInstall && !!history.data?.items.length && <Card><CardHeader><CardTitle>Recent operations</CardTitle><CardDescription>Execution results are kept for seven days.</CardDescription></CardHeader><CardContent className="grid gap-3">{history.data.items.map((run) => <div key={run.id} className="border-t pt-3 text-sm"><div className="flex flex-wrap justify-between gap-2"><span>{data.descriptor.operations[run.operation]?.title ?? run.operation}</span><span className="capitalize">{run.status}</span></div><p className="text-xs text-muted-foreground">{new Date(run.created).toLocaleString()}</p>{(run.events ?? []).slice(-1).map((event, i) => <p key={i} className="mt-1 text-sm">{event.message}</p>)}{run.status === "unknown" && <p className="mt-1 text-sm text-warning">The outcome could not be established. Check application state before retrying.</p>}</div>)}</CardContent></Card>}
  </div>;
}

export function prefillOperationValues(operation: Operation, fetched: Record<string, Value>) { return { ...operationDefaults(operation), ...fetched }; }

function OperationForm({ serviceId, operationKey, operation, digest, version, available, reason }: { serviceId: string; operationKey: string; operation: Operation; digest: string; version: string; available: boolean; reason: string }) {
  const qc = useQueryClient(); const prefix = useId();
  const [values, setValues] = useState<Record<string, Value>>(() => operationDefaults(operation));
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [dirty, setDirty] = useState(false); const [runId, setRunId] = useState<string>();
  const requestKey = useRef<string | undefined>(undefined);
  const appliedRun = useRef<string | undefined>(undefined);
  const read = useQuery({ queryKey: ["service-operation-values", serviceId, operationKey, version, digest], enabled: !!operation.read && available, queryFn: () => pb.send<{ values: Record<string, Value>; fields?: Record<string, { is_set: boolean }> }>(`/api/services/${serviceId}/operations/${operationKey}/read`, { method: "POST", body: {} }), retry: false, refetchOnWindowFocus: false, staleTime: Infinity, gcTime: 0 });
  useEffect(() => { if (read.data && !dirty) setValues(prefillOperationValues(operation, read.data.values)); }, [read.data, dirty, operation]);
  const run = useQuery({ queryKey: ["service-operation-run", serviceId, runId], enabled: !!runId, queryFn: () => pb.send<Run>(`/api/services/${serviceId}/operation-runs/${runId}`, {}), refetchInterval: (query) => active(query.state.data) || !query.state.data ? 1000 : false });
  useEffect(() => {
    if (!run.data || active(run.data) || appliedRun.current === run.data.id) return;
    appliedRun.current = run.data.id;
    setRevealed({});
    setValues((old) => Object.fromEntries(Object.entries(old).filter(([key]) => operation.fields[key].type !== "password")));
    requestKey.current = undefined;
    if (run.data.status === "succeeded") { setDirty(false); if (operation.read) void read.refetch(); }
    void qc.invalidateQueries({ queryKey: ["service-operation-inspection", serviceId] });
    void qc.invalidateQueries({ queryKey: ["service-operation-runs", serviceId] });
  }, [run.data, operation, serviceId, qc]);
  const invoke = useMutation({ mutationFn: () => pb.send<Run>(`/api/services/${serviceId}/operations/${operationKey}/invoke`, { method: "POST", body: { values, runtime_version: version, descriptor_hash: digest, request_key: requestKey.current } }), onSuccess: (result) => { setRunId(result.id); }, onError: (error: any) => { if (error?.status === 409) void qc.invalidateQueries({ queryKey: ["service-operations", serviceId] }); } });
  const change = (key: string, value: Value) => { setDirty(true); requestKey.current = undefined; setValues((old) => { const next = { ...old, [key]: value }; if (operation.fields[key].type === "password" && !operation.fields[key].required && value === "") delete next[key]; return next; }); };
  const submit = (event: FormEvent) => { event.preventDefault(); requestKey.current ??= `r${crypto.randomUUID()}`; invoke.mutate(); };
  const busy = invoke.isPending || active(run.data) || (!!runId && !run.data);
  const readBlocked = operation.read && (!read.data || read.isError);
  const fieldErrors = [...(run.data?.events ?? [])].reverse().find((event) => event.type === "error")?.fields;
  return <Card className="min-w-0"><CardHeader><CardTitle>{operation.title}</CardTitle>{operation.description && <CardDescription>{operation.description}</CardDescription>}</CardHeader><CardContent>
    <form onSubmit={submit} className="grid gap-4">
      <fieldset disabled={!available || busy || !!readBlocked} className="grid min-w-0 gap-4">
        {ordered(operation.fields, operation.field_order).map((key) => { const field = operation.fields[key]; const value = values[key]; const id = `${prefix}-${key}`; return <div key={key} className="grid min-w-0 gap-1.5"><Label htmlFor={id}>{field.label}{field.required && " *"}</Label>
          {field.type === "boolean" ? <input id={id} type="checkbox" checked={value === true} onChange={(e) => change(key, e.target.checked)} />
          : field.type === "textarea" ? <Textarea id={id} value={typeof value === "string" ? value : ""} required={field.required} minLength={field.min_length} maxLength={field.max_length} onChange={(e) => change(key, e.target.value)} />
          : field.type === "select" || field.type === "multiselect" ? <select id={id} className="min-h-9 w-full border bg-background px-3 py-2 text-sm" multiple={field.type === "multiselect"} value={field.type === "multiselect" ? Array.isArray(value) ? value : [] : typeof value === "string" ? value : ""} required={field.required} onChange={(e) => change(key, field.type === "multiselect" ? Array.from(e.target.selectedOptions, (option) => option.value) : e.target.value)}>{field.type === "select" && <option value="" disabled>Choose…</option>}{Object.entries(field.options ?? {}).map(([choice, label]) => <option key={choice} value={choice}>{label}</option>)}</select>
          : <div className="flex gap-2"><Input id={id} type={field.type === "password" && revealed[key] ? "text" : field.type === "integer" || field.type === "number" ? "number" : field.type} step={field.type === "integer" ? 1 : field.type === "number" ? "any" : undefined} value={typeof value === "string" || typeof value === "number" ? value : ""} required={field.required} minLength={field.min_length} maxLength={field.max_length} min={field.minimum} max={field.maximum} autoComplete={field.type === "password" ? "new-password" : "off"} onChange={(e) => change(key, field.type === "number" || field.type === "integer" ? e.target.value === "" ? null : Number(e.target.value) : e.target.value)} />{field.type === "password" && <Button type="button" variant="outline" aria-label={`${revealed[key] ? "Hide" : "Show"} ${field.label}`} onClick={() => setRevealed((old) => ({ ...old, [key]: !old[key] }))}>{revealed[key] ? "Hide" : "Show"}</Button>}</div>}
          {field.description && <p className="text-xs text-muted-foreground">{field.description}</p>}{read.data?.fields?.[key]?.is_set && <p className="text-xs text-muted-foreground">Already set. Leave blank to keep it.</p>}{fieldErrors?.[key] && <p role="alert" className="text-sm text-destructive">{fieldErrors[key]}</p>}
        </div>; })}
      </fieldset>
      {!available && <p className="text-sm text-muted-foreground">{reason}</p>}
      {operation.read && !read.data && <div className="text-sm">{read.isError ? "Current values could not be loaded." : "Loading current values…"}{read.isError && <Button type="button" size="sm" variant="outline" onClick={() => void read.refetch()}>Retry</Button>}</div>}
      {invoke.isError && <p role="alert" className="text-sm text-destructive">{message(invoke.error)}</p>}
      {run.isError && <p role="alert" className="text-sm text-destructive">Execution status could not be loaded. Do not resubmit until its outcome is known.</p>}
      {run.data && <div aria-live="polite" className="grid gap-1 border p-3 text-sm"><p className="font-medium capitalize">{run.data.status}</p>{(run.data.events ?? []).map((event, i) => <p key={i}>{event.message}</p>)}{run.data.status === "unknown" && <p>Check the application before retrying; it may have completed.</p>}</div>}
      <Button className="justify-self-start" type="submit" disabled={!available || busy || !!readBlocked}>{busy ? "Running…" : operation.submit_label || "Run operation"}</Button>
    </form>
  </CardContent></Card>;
}

export function ServicePostInstall({ service }: { service: Service }) {
  const [open, setOpen] = useState(() => { try { return sessionStorage.getItem(postInstallKey(service.id)) === "pending"; } catch { return false; } });
  const descriptor = useQuery({ queryKey: ["service-operations", service.id], enabled: open, queryFn: () => pb.send<Descriptor>(`/api/services/${service.id}/operations`, {}), retry: false, refetchInterval: open ? 5000 : false });
  const close = () => { setOpen(false); try { sessionStorage.removeItem(postInstallKey(service.id)); } catch { /* Storage can be disabled. */ } };
  useEffect(() => { if (descriptor.data && !Object.values(descriptor.data.descriptor.operations).some((operation) => operation.post_install)) close(); }, [descriptor.data]);
  if (!open) return null;
  return <Dialog open onOpenChange={(value) => { if (!value) close(); }}><DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle>Set up {service.name}</DialogTitle><DialogDescription>These operations are also available in Manage. You can finish setup later.</DialogDescription></DialogHeader>{descriptor.data ? <ServiceOperations service={service} postInstall /> : <p className="text-sm">Waiting for a running service and its management operations…</p>}<Button variant="outline" onClick={close}>Done</Button></DialogContent></Dialog>;
}
