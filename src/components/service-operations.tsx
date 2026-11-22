import { useCallback, useEffect, useId, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { pb, type Service } from "@/lib/pb";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, ArrowRight, Check, Copy, Loader2, RefreshCw, Rocket } from "lucide-react";
import { PageHeader } from "@/components/console";
import { cn } from "@/lib/utils";
import { generatePassword, hasOperationURL, isPasswordField, resolveOperationValue, resolveOperationValues, valuesWithDefaults, type OperationField, type OperationValue } from "@/lib/operation-fields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OperationBusyProvider, useOperationBusy } from "@/components/operation-busy";
import { OperationTables, type OperationTable, type TableContext } from "@/components/operation-tables";
import { OperationMessage } from "@/components/operation-message";
import { ServiceSelector } from "@/components/service-selector";
import { Textarea } from "@/components/ui/textarea";
import { useOperationURL } from "@/hooks/use-operation-url";

type Value = OperationValue;
type Field = OperationField;
export type Operation = { type?: "form" | "message"; link?: { label: string; path: string }; hidden?: boolean; destructive?: boolean; title: string; description?: string; post_install?: boolean; read?: boolean; fields: Record<string, Field>; field_order?: string[]; submit_label?: string };
export type Descriptor = { descriptor: { tables?: Record<string, OperationTable>; table_order?: string[]; protocol: number; operations: Record<string, Operation>; operation_order?: string[] }; descriptor_hash: string; runtime_version: string };
type Event = { type: "progress" | "result" | "error"; success?: boolean; message?: string; fields?: Record<string, string> };
type Run = { id: string; operation: string; status: "queued" | "running" | "succeeded" | "failed" | "unknown"; events?: Event[]; created: string };
export type Inspection = { tables?: Record<string, {available?: boolean; reason?: string}>; status: string; operations: Record<string, { available?: boolean; reason?: string }> };
const active = (run?: Run) => run?.status === "queued" || run?.status === "running";
const message = (error: unknown) => error instanceof Error ? error.message : "The request failed.";
export const postInstallKey = (id: string) => `service-post-install:${id}`;
const ordered = (items: Record<string, unknown>, order?: string[]) => order ?? Object.keys(items).sort();
export function operationDefaults(operation: Operation) { return Object.fromEntries(Object.entries(operation.fields).filter(([, f]) => !isPasswordField(f) && (f.default !== undefined || f.type === "boolean")).map(([key, f]) => [key, f.default ?? false])) as Record<string, Value>; }

export function inspectionInterval(inspection?: Inspection) { return inspection?.status === "ready" ? false : 5000; }

function useServiceOperations(service: Service) {
  const descriptor = useQuery({ queryKey: ["service-operations", service.id, service.release], queryFn: () => pb.send<Descriptor>(`/api/services/${service.id}/operations`, {}), retry: false, refetchInterval: (query) => query.state.data ? false : 5000, refetchOnWindowFocus: false });
  const inspection = useQuery({ queryKey: ["service-operation-inspection", service.id, service.release, descriptor.data?.runtime_version, descriptor.data?.descriptor_hash], enabled: !!descriptor.data, queryFn: () => pb.send<Inspection>(`/api/services/${service.id}/operations/inspect`, { method: "POST", body: {} }), retry: false, refetchInterval: (query) => inspectionInterval(query.state.data) });
  return { descriptor, inspection };
}

export function ServiceOperations({ service, postInstall = false }: { service: Service; postInstall?: boolean }) {
  const { descriptor, inspection } = useServiceOperations(service);
  if (!descriptor.data) return <div className="grid gap-3 border p-4" role="status"><p className="text-sm">{descriptor.isError ? message(descriptor.error) : "Loading actions…"}</p><Button variant="outline" size="sm" onClick={() => void descriptor.refetch()}>Retry</Button></div>;
  const data = descriptor.data;
  const keys = ordered(data.descriptor.operations, data.descriptor.operation_order).filter((key) => !data.descriptor.operations[key].hidden && (!postInstall || data.descriptor.operations[key].post_install));
  return <OperationBusyProvider><div className="grid min-w-0 gap-4">
    {!keys.length && !Object.keys(data.descriptor.tables ?? {}).length && <p className="text-sm text-muted-foreground">{postInstall ? "This runtime has no post-install operations. All available operations are in Actions." : "This runtime has no actions."}</p>}
    <Button variant="outline" size="sm" className="justify-self-start" disabled={descriptor.isFetching || inspection.isFetching} onClick={() => { void descriptor.refetch(); void inspection.refetch(); }}>Refresh actions</Button>
    {inspection.isError && <div role="alert" className="border p-4 text-sm">Application state could not be read. <Button size="sm" variant="outline" onClick={() => void inspection.refetch()}>Retry</Button></div>}
    {keys.map((key) => { const available = inspection.data?.operations[key]; return <OperationContent service={service} key={`${key}:${service.release}:${data.runtime_version}:${data.descriptor_hash}`} serviceId={service.id} operationKey={key} operation={data.descriptor.operations[key]} digest={data.descriptor_hash} version={data.runtime_version} available={available?.available === true && inspection.data?.status === "ready"} reason={available?.reason || (inspection.isFetching && !inspection.data ? "Checking application state…" : "This operation is not available yet.")} />; })}
    {!postInstall && <OperationTables serviceId={service.id} data={data} inspection={inspection.data} />}
  </div></OperationBusyProvider>;
}

export function OperationContent({ service, onAcknowledge, ...props }: {service: Service; onAcknowledge?: () => void} & ComponentProps<typeof OperationForm>) {
  return props.operation.type === "message" ? <OperationMessage service={service} operation={props.operation} available={props.available} reason={props.reason} renderFooter={props.renderFooter} onContinue={onAcknowledge}/> : <OperationForm service={service} {...props}/>;
}

export function editableOperationValues(operation: Operation, values: Record<string, Value>, bound: Record<string, Value>, url?: string) { return Object.fromEntries(Object.entries(valuesWithDefaults(operation.fields, values, url)).filter(([key]) => !Object.hasOwn(bound, key))); }

export function prefillOperationValues(operation: Operation, fetched: Record<string, Value>) { return { ...operationDefaults(operation), ...Object.fromEntries(Object.entries(fetched).filter(([key]) => operation.fields[key] && !isPasswordField(operation.fields[key]))) }; }

export function OperationForm({ service, serviceId, operationKey, operation, digest, version, available, reason, onResult, onBusyChange, locked = false, renderFooter, context, boundValues = {}, presentation = "card", onCancel }: { service?: Service; serviceId: string; operationKey: string; operation: Operation; digest: string; version: string; available: boolean; reason: string; onResult?: (status: Run["status"]) => void; onBusyChange?: (busy: boolean) => void; locked?: boolean; renderFooter?: (submitButton: ReactNode) => ReactNode; context?: TableContext; boundValues?: Record<string, Value>; presentation?: "card" | "dialog"; onCancel?: () => void }) {
  const qc = useQueryClient(); const prefix = useId();
  const sharedBusy=useOperationBusy();
  const formId = `${prefix}-operation`;
  const [inputValues, setValues] = useState<Record<string, Value>>(() => {
    const cached = operation.read ? qc.getQueryData<{ values: Record<string, Value> }>(["service-operation-values", serviceId, operationKey, version, digest]) : undefined;
    return prefillOperationValues(operation, cached?.values ?? {});
  });
  const editedFields = useRef(new Set<string>());
  const needsURL = Object.entries(operation.fields).some(([key, field]) => hasOperationURL(field, field.default) || (!editedFields.current.has(key) && hasOperationURL(field, inputValues[key])));
  const publicAddress = useOperationURL(serviceId, service, needsURL);
  const values = resolveOperationValues(operation.fields, inputValues, publicAddress.url, editedFields.current);
  const valuesRef=useRef(values); valuesRef.current=values;
  useEffect(()=>()=>{valuesRef.current={};},[]);
  const [fieldNotice, setFieldNotice] = useState<Record<string, string>>({});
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
    setFieldNotice({});
    valuesRef.current=Object.fromEntries(Object.entries(valuesRef.current).filter(([key])=>!isPasswordField(operation.fields[key])));
    onResult?.(run.data.status);
    setValues((old) => Object.fromEntries(Object.entries(old).filter(([key]) => !isPasswordField(operation.fields[key]))));
    requestKey.current = undefined;
    if (run.data.status === "succeeded") { setDirty(false); editedFields.current.clear(); if (operation.read) void read.refetch(); }
    void qc.invalidateQueries({ queryKey: ["service-operation-inspection", serviceId] });
  }, [run.data, operation, serviceId, qc, onResult]);
  const invoke = useMutation({ gcTime:0, mutationFn: () => pb.send<Run>(`/api/services/${serviceId}/operations/${operationKey}/invoke`, { method: "POST", body: { context, values: editableOperationValues(operation, valuesRef.current, boundValues, publicAddress.url), runtime_version: version, descriptor_hash: digest, request_key: requestKey.current } }), onSuccess: (result) => { setRunId(result.id); }, onError: (error: any) => { if (error?.status === 409) void qc.invalidateQueries({ queryKey: ["service-operations", serviceId] }); } });
  const change = (key: string, value: Value) => { editedFields.current.add(key); setDirty(true); requestKey.current = undefined; setValues((old) => { const next = { ...old, [key]: value }; if (isPasswordField(operation.fields[key]) && !operation.fields[key].required && value === "") delete next[key]; return next; }); };
  const submit = (event: FormEvent) => { event.preventDefault(); requestKey.current ??= `r${crypto.randomUUID()}`; invoke.mutate(); };
  const busy = invoke.isPending || active(run.data) || (!!runId && !run.data);
  useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);
  useEffect(()=>{sharedBusy.setBusy(prefix,busy);return ()=>sharedBusy.setBusy(prefix,false);},[busy,prefix,sharedBusy.setBusy]);
  const randomize = (key: string, field: Field) => { try { change(key, generatePassword(field)); setFieldNotice((old) => ({ ...old, [key]: "Save this password before running the action. It won’t be shown afterward." })); } catch { setFieldNotice((old) => ({ ...old, [key]: "Could not generate a password securely. You can enter one yourself." })); } };
  const copy = async (key: string) => { try { await navigator.clipboard.writeText(String(values[key] ?? "")); setFieldNotice((old) => ({ ...old, [key]: "Password copied. Store it somewhere safe before continuing." })); } catch { setFieldNotice((old) => ({ ...old, [key]: "Copy is unavailable. Use Show to copy the password yourself." })); } };
  const readBlocked = operation.read && (!read.data || read.isError);
  if (locked && !run.data) return <><Card><CardHeader><CardTitle>{operation.title}</CardTitle></CardHeader><CardContent><p className="flex items-center gap-2 text-sm"><Check className="size-4 text-primary" />This action is complete. Continue when you’re ready.</p></CardContent></Card>{renderFooter?.(null)}</>;
  const fieldErrors = [...(run.data?.events ?? [])].reverse().find((event) => event.type === "error")?.fields;
  const submitButton = <Button variant={operation.destructive ? "destructive" : "default"} className="justify-self-start" form={formId} type="submit" disabled={!available || busy || sharedBusy.busy || !!readBlocked || locked}>{busy ? "Running…" : operation.submit_label || "Run operation"}{renderFooter && <ArrowRight className="size-4" />}</Button>;
  const Container = presentation === "dialog" ? "div" : Card;
  const Content = presentation === "dialog" ? "div" : CardContent;
  return <><Container className="min-w-0">{presentation === "card" && <CardHeader><CardTitle>{operation.title}</CardTitle>{operation.description && <CardDescription>{operation.description}</CardDescription>}</CardHeader>}<Content>
    <form id={formId} onSubmit={submit} className="grid gap-4">
      <fieldset disabled={!available || busy || sharedBusy.busy || !!readBlocked || locked} className="grid min-w-0 gap-4">
        {ordered(operation.fields, operation.field_order).map((key) => { const field = operation.fields[key]; const value = values[key]; const id = `${prefix}-${key}`; const hasDefault = resolveOperationValue(field, field.default, publicAddress.url) !== undefined; return <div key={key} className="grid min-w-0 gap-1.5">{!Object.hasOwn(boundValues, key) && field.type !== "boolean" && <Label htmlFor={id}>{field.label}{field.required && " *"}</Label>}
          {Object.hasOwn(boundValues, key) ? <div className="flex items-center gap-3 border bg-muted/30 px-4 py-3"><span className="text-sm text-muted-foreground">{field.label}</span><span className="ml-auto break-all font-mono text-sm">{String(boundValues[key] ?? "—")}</span></div> : field.type === "boolean" ? <Label htmlFor={id} className="flex w-fit items-center gap-2 font-normal"><input id={id} type="checkbox" className="size-4 shrink-0 accent-primary" checked={value === true} onChange={(e) => change(key, e.target.checked)} /><span>{field.label}{field.required && " *"}</span></Label>
          : field.type === "service" ? <ServiceSelector id={id} serviceId={serviceId} runtime={field.runtime} label={field.label} required={field.required} value={typeof value === "string" ? value : ""} onChange={(next) => change(key, next)} />
          : field.type === "textarea" ? <Textarea id={id} placeholder={field.placeholder} value={typeof value === "string" ? value : ""} required={field.required && !hasDefault} minLength={field.min_length} maxLength={field.max_length} onChange={(e) => change(key, e.target.value)} />
          : field.type === "select" || field.type === "multiselect" ? <select id={id} className="min-h-9 w-full border bg-background px-3 py-2 text-sm" multiple={field.type === "multiselect"} value={field.type === "multiselect" ? Array.isArray(value) ? value : [] : typeof value === "string" ? value : ""} required={field.required && !hasDefault} onChange={(e) => change(key, field.type === "multiselect" ? Array.from(e.target.selectedOptions, (option) => option.value) : e.target.value)}>{field.type === "select" && <option value="" disabled>Choose…</option>}{Object.entries(field.options ?? {}).map(([choice, label]) => <option key={choice} value={choice}>{label}</option>)}</select>
          : <div className="flex gap-2"><Input id={id} placeholder={field.placeholder} type={isPasswordField(field) ? revealed[key] ? "text" : "password" : field.type === "integer" || field.type === "number" ? "number" : field.type} step={field.type === "integer" ? 1 : field.type === "number" ? "any" : undefined} value={typeof value === "string" || typeof value === "number" ? value : ""} required={field.required && !hasDefault} minLength={field.min_length} maxLength={field.max_length} min={field.minimum} max={field.maximum} autoComplete={isPasswordField(field) ? "new-password" : "off"} onChange={(e) => change(key, field.type === "number" || field.type === "integer" ? e.target.value === "" ? null : Number(e.target.value) : e.target.value)} />{isPasswordField(field) && <Button type="button" variant="outline" aria-label={`${revealed[key] ? "Hide" : "Show"} ${field.label}`} onClick={() => setRevealed((old) => ({ ...old, [key]: !old[key] }))}>{revealed[key] ? "Hide" : "Show"}</Button>}</div>}
          {field.type === "password_random" && <div className="flex flex-wrap items-center gap-2"><Button type="button" size="sm" variant="outline" onClick={() => randomize(key, field)}><RefreshCw className="size-3.5" />Generate password</Button><Button type="button" size="sm" variant="ghost" aria-label={`Copy ${field.label}`} disabled={!values[key]} onClick={() => void copy(key)}><Copy className="size-3.5" />Copy</Button></div>}
          {fieldNotice[key] && <p aria-live="polite" className="text-xs text-muted-foreground">{fieldNotice[key]}</p>}
          {field.description && <p className="text-xs text-muted-foreground">{field.description}</p>}{read.data?.fields?.[key]?.is_set && <p className="text-xs text-muted-foreground">Already set. Leave blank to keep it.</p>}{fieldErrors?.[key] && <p role="alert" className="text-sm text-destructive">{fieldErrors[key]}</p>}
        </div>; })}
      </fieldset>
      {needsURL && !publicAddress.url && <p role="status" className="text-xs text-muted-foreground">{publicAddress.loading ? "Loading the service address…" : "The public service address is unavailable. You can enter an address manually."}{publicAddress.error && <Button type="button" size="sm" variant="ghost" onClick={publicAddress.retry}>Retry address</Button>}</p>}
      {!available && <p className="text-sm text-muted-foreground">{reason}</p>}
      {operation.read && !read.data && <div className="text-sm">{read.isError ? "Current values could not be loaded." : "Loading current values…"}{read.isError && <Button type="button" size="sm" variant="outline" onClick={() => void read.refetch()}>Retry</Button>}</div>}
      {invoke.isError && <p role="alert" className="text-sm text-destructive">{message(invoke.error)}</p>}
      {run.isError && <p role="alert" className="text-sm text-destructive">Execution status could not be loaded. Do not resubmit until its outcome is known.</p>}
      {run.data && <div aria-live="polite" className="grid gap-1 border p-3 text-sm"><p className="font-medium capitalize">{run.data.status}</p>{(run.data.events ?? []).map((event, i) => <p key={i}>{event.message}</p>)}{run.data.status === "unknown" && <p>Check the application before retrying; it may have completed.</p>}</div>}
      {!renderFooter && (presentation === "dialog" ? <div className="flex justify-end gap-2 border-t pt-4">{onCancel && <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>Cancel</Button>}{submitButton}</div> : submitButton)}
    </form>
  </Content></Container>{renderFooter?.(submitButton)}</>;
}


export function PostInstallProgress({ step, steps, skippedSteps = [], completedSteps, loading = false }: { step: number; steps: string[]; skippedSteps?: number[]; completedSteps?: number[]; loading?: boolean }) {
  return <div className="w-full overflow-x-auto py-2"><ol aria-label="Service setup progress" className="flex min-w-full">
    {steps.map((label, index) => {
      const placeholder = loading && index === steps.length - 1;
      const state = placeholder ? "loading" : index === step ? "current" : skippedSteps.includes(index) ? "skipped" : (completedSteps ? completedSteps.includes(index) : index < step) ? "complete" : "upcoming";
      return <li key={`${index}:${label}`} aria-current={state === "current" ? "step" : undefined} data-state={state} className={cn("flex flex-1 flex-col items-center gap-2 text-center", steps.length <= 3 ? "min-w-0" : "min-w-32")}>
        <div className="relative flex w-full justify-center">
          {index > 0 && <span aria-hidden className={cn("absolute right-1/2 top-4 h-px w-1/2", index <= step ? "bg-primary" : "bg-border")} />}
          {index < steps.length - 1 && <span aria-hidden className={cn("absolute left-1/2 top-4 h-px w-1/2", index < step ? "bg-primary" : "bg-border")} />}
          <span className={cn("relative z-10 grid size-8 place-items-center rounded-full border font-mono text-xs transition-colors", state === "complete" ? "border-primary bg-primary text-primary-foreground" : state === "current" ? "border-primary bg-background text-primary ring-4 ring-primary/10" : "border-border bg-background text-muted-foreground")}>{placeholder ? <Loader2 aria-hidden className="size-3.5 animate-spin" /> : state === "complete" ? <Check aria-hidden className="size-4" /> : state === "skipped" ? <span aria-hidden>–</span> : index + 1}</span>
        </div>
        <span className={cn("max-w-40 px-2 text-xs sm:text-sm", state === "current" ? "font-medium text-foreground" : "text-muted-foreground")}>{placeholder ? "Loading setup steps…" : label}</span>
        <span className="sr-only">{placeholder ? "Your setup steps will appear once the service is running." : `Step ${index + 1}${state === "complete" ? ", complete" : state === "skipped" ? ", skipped" : ""}`}</span>
      </li>;
    })}
  </ol></div>;
}

/** A page within the normal console shell, not a modal over the service page. */
export function PostInstallPage({ service, onFinish }: { service: Service; onFinish: () => void }) {
  const { descriptor, inspection } = useServiceOperations(service);
  const data = descriptor.data;
  const keys = data ? ordered(data.descriptor.operations, data.descriptor.operation_order).filter((key) => data.descriptor.operations[key].post_install && !data.descriptor.operations[key].hidden) : [];
  const ready = !!data && inspection.data?.status === "ready";
  const [step, setStep] = useState(() => ready ? keys.length ? 1 : 2 : 0);
  const [index, setIndex] = useState(0);
  const [outcomes, setOutcomes] = useState<Record<string, "succeeded" | "acknowledged" | "skipped">>({});
  const [busy, setBusy] = useState(false);
  const identity = useRef<string | undefined>(undefined);
  const currentKey = keys[index];
  useEffect(() => {
    const nextIdentity = data ? `${data.runtime_version}:${data.descriptor_hash}` : undefined;
    if (identity.current && nextIdentity && identity.current !== nextIdentity) { setStep(0); setIndex(0); setOutcomes({}); setBusy(false); }
    identity.current = nextIdentity;
  }, [data]);
  useEffect(() => { if (step === 0 && ready) setStep(keys.length ? 1 : 2); }, [step, ready, keys.length]);
  const complete = useCallback((outcome: "succeeded" | "acknowledged") => {
    if (!currentKey) return;
    setOutcomes((old) => ({ ...old, [currentKey]: outcome }));
    setBusy(false);
    if (index + 1 < keys.length) setIndex(index + 1); else setStep(2);
  }, [currentKey, index, keys.length]);
  const result = useCallback((status: Run["status"]) => { if (status === "succeeded") complete("succeeded"); }, [complete]);
  const next = (skip: boolean) => {
    if (busy) return;
    if (skip && currentKey && outcomes[currentKey] !== "succeeded") setOutcomes((old) => ({ ...old, [currentKey]: "skipped" }));
    if (index + 1 < keys.length) { setIndex(index + 1); setBusy(false); } else setStep(2);
  };
  const steps = ["Deploy", ...keys.map((key) => data!.descriptor.operations[key].title), "Ready"];
  const currentStep = step === 0 ? 0 : step === 1 ? index + 1 : steps.length - 1;
  const completedSteps = [...(step > 0 ? [0] : []), ...keys.flatMap((key, position) => (outcomes[key] === "succeeded" || outcomes[key] === "acknowledged") ? [position + 1] : [])];
  const skippedSteps = keys.flatMap((key, position) => outcomes[key] === "skipped" ? [position + 1] : []);
  const skipped = Object.values(outcomes).filter((state) => state === "skipped").length;
  return <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6 sm:py-12">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">New service · {service.name}</span>
      {step !== 2 && <Button variant="ghost" size="sm" disabled={busy} onClick={onFinish}><ArrowLeft className="size-3.5" />I’ll do this later</Button>}
    </div>
    <PageHeader title={step === 2 ? "You’re ready to go" : "Configuring application"} description={step === 0 ? "We’re getting your service ready. Your setup actions will appear here as soon as it starts." : step === 1 ? "Set things up now, or come back to these actions whenever you need them." : skipped ? "Your service is ready. The actions you skipped are waiting in Actions." : Object.values(outcomes).includes("acknowledged") ? "You’ve reviewed the setup instructions. You can revisit instructions and actions from Actions." : "Setup is complete. You can run these actions again from the Actions tab."} />
    <PostInstallProgress step={currentStep} steps={steps} completedSteps={completedSteps} skippedSteps={skippedSteps} loading={!data} />
    {step === 0 && <Card><CardContent className="flex flex-col items-center gap-4 py-12 text-center"><div className="grid size-12 place-items-center border bg-muted/30"><Loader2 className="size-5 animate-spin text-primary" /></div><div><h2 className="text-base font-medium">Getting {service.name} ready</h2><p className="mt-1 text-sm text-muted-foreground">Waiting for your service and its setup actions.</p></div>{(descriptor.isError || inspection.isError) && <p role="status" className="max-w-md text-sm text-muted-foreground">{message(descriptor.error ?? inspection.error)}</p>}<Button variant="outline" size="sm" onClick={() => { void descriptor.refetch(); if (data) void inspection.refetch(); }}>Check again</Button></CardContent></Card>}
    {step === 1 && data && currentKey && <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"><span className="font-mono">Step {currentStep + 1} of {steps.length}</span><span>You can skip this and return from Actions.</span></div>
      {inspection.isError && <p role="alert" className="border p-3 text-sm">Application state could not be checked. <Button size="sm" variant="outline" onClick={() => void inspection.refetch()}>Retry</Button></p>}
      <OperationContent service={service} onAcknowledge={() => complete("acknowledged")} key={`${currentKey}:${data.runtime_version}:${data.descriptor_hash}`} serviceId={service.id} operationKey={currentKey} operation={data.descriptor.operations[currentKey]} digest={data.descriptor_hash} version={data.runtime_version} available={inspection.data?.operations[currentKey]?.available === true && inspection.data.status === "ready"} reason={inspection.data?.operations[currentKey]?.reason ?? "This action is not available yet."} onResult={result} onBusyChange={setBusy} locked={outcomes[currentKey] === "succeeded"} renderFooter={(submitButton) => <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <Button variant="ghost" disabled={busy || index === 0} onClick={() => setIndex(index - 1)}><ArrowLeft className="size-4" />Back</Button>
        <div className="flex flex-wrap items-center gap-2"><Button variant="outline" disabled={busy} onClick={() => next(true)}>Skip for now</Button>{outcomes[currentKey] === "succeeded" ? <Button disabled={busy} onClick={() => next(false)}>{index + 1 < keys.length ? "Next action" : "Finish setup"}<ArrowRight className="size-4" /></Button> : submitButton}</div>
      </div>} />
    </div>}
    {step === 2 && <Card><CardContent className="flex flex-col items-center gap-5 py-12 text-center"><div className="grid size-12 place-items-center border border-primary/20 bg-primary/5 text-primary"><Rocket className="size-5" /></div><div><h2 className="text-lg font-medium">Meet {service.name}</h2><p className="mt-1 max-w-md text-sm text-muted-foreground">Your service has a place of its own. Head over to see its status, logs, and actions.</p></div>{keys.length > 0 && <ul className="grid w-full max-w-sm gap-2 text-left text-sm">{keys.map((key) => <li key={key} className="flex items-start gap-2 border-t pt-2">{(outcomes[key] === "succeeded" || outcomes[key] === "acknowledged") ? <Check className="mt-0.5 size-4 shrink-0 text-primary" /> : <ArrowRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}<span className="flex-1">{data?.descriptor.operations[key].title}</span><span className="text-xs text-muted-foreground">{outcomes[key] === "acknowledged" ? "Acknowledged" : outcomes[key] === "succeeded" ? "Done" : "For later"}</span></li>)}</ul>}<Button size="lg" onClick={onFinish}>Go to service<ArrowRight className="size-4" /></Button></CardContent></Card>}
    <p className="text-center text-xs leading-relaxed text-muted-foreground">You can revisit these actions any time from your service.</p>
  </div>;
}

export function ServicePostInstall({ service, children }: { service: Service; children: ReactNode }) {
  const [pending, setPending] = useState(() => { try { return sessionStorage.getItem(postInstallKey(service.id)) === "pending"; } catch { return false; } });
  const finish = () => { setPending(false); try { sessionStorage.removeItem(postInstallKey(service.id)); } catch { /* Storage can be disabled. */ } };
  return pending ? <PostInstallPage service={service} onFinish={finish} /> : <>{children}</>;
}
