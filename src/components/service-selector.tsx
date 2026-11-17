import { useDeferredValue, useEffect, useRef, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { pb, type Service } from "@/lib/pb";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Choice = { id: string; name: string; runtime: string; runtime_label: string; endpoint: string; state: string };
type Page = { items: Choice[]; page: number; has_more: boolean; selected?: Choice | null };
export type ServiceSelectorScope = { namespace?: string; network?: string; serviceId?: string };

const CUSTOM_ENDPOINT = "__custom_endpoint__";
export function customEndpointValid(value: string): boolean {
  const match = value.match(/^(?:\[([0-9a-fA-F:.]+)\]|([a-zA-Z0-9.-]+)):([1-9][0-9]{0,4})$/);
  if (!match || match[0] !== value || Number(match[3]) > 65535) return false;
  if (match[1]) { try { return new URL(`http://[${match[1]}]/`).hostname.startsWith("["); } catch { return false; } }
  return match[2].length <= 253 && match[2].replace(/\.$/, "").split(".").every(label => /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/.test(label));
}

/** Both modes return the same endpoint string, without credentials or binding. */
export function ServiceSelector({ namespace, network, serviceId, runtime, id, label = "Service", value, onChange, required, disabled }: ServiceSelectorScope & { runtime?: string; id?: string; label?: string; value: string; onChange: (value: string) => void; required?: boolean; disabled?: boolean }) {
  const [custom, setCustom] = useState(() => !!value && !/^[a-z0-9-]+\.[a-z0-9-]+\.internal:[0-9]+$/.test(value));
  useEffect(() => {
    if (value && !/^[a-z0-9-]+\.[a-z0-9-]+\.internal:[0-9]+$/.test(value)) setCustom(true);
  }, [value]);
  const customInput = useRef<HTMLInputElement>(null);
  const previousChoice = useRef("");
  const needsSource = !namespace && !!serviceId;
  const source = useQuery({ queryKey: ["service-selector-source", serviceId], enabled: needsSource, queryFn: () => pb.collection("services").getOne<Service>(serviceId!), staleTime: 10000 });
  const sourceFailed = needsSource && source.isError;
  const ns = namespace ?? source.data?.namespace;
  const net = network ?? source.data?.network;
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const select = useRef<HTMLSelectElement>(null);
  const choices = useInfiniteQuery({
    queryKey: ["service-options", ns, net, serviceId, runtime, deferredSearch, value],
    enabled: !custom && !!ns && !!net,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => pb.send<Page>(`/api/namespaces/${ns}/service-options`, { query: { network: net, runtime: runtime ?? "", exclude: serviceId ?? "", search: deferredSearch, selected: value, page: pageParam } }),
    getNextPageParam: (last) => last.has_more ? last.page + 1 : undefined,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const pages = choices.data?.pages;
  const items = pages?.flatMap((page) => page.items) ?? [];
  const selected = pages?.[0]?.selected;
  const stale = !!value && !!pages && !selected;
  const problem = custom ? (value && !customEndpointValid(value) ? "Enter a hostname or IP address and port, for example db.example.com:3306 or [::1]:3306." : "") : sourceFailed ? "The service configuration could not be loaded." : !ns && source.isPending && serviceId ? "Loading service configuration…" : !net ? "Choose a private network to select a service." : choices.isError ? "Service choices could not be loaded." : stale ? "This selection is unavailable. Choose a service on the same private network." : "";
  useEffect(() => {
    (custom ? customInput.current : select.current)?.setCustomValidity(required || value ? problem : "");
  }, [problem, required, value, custom]);
  return <div className="grid min-w-0 gap-2">
    {!custom && (search || items.length > 10 || choices.hasNextPage) && <Input aria-label={`Search ${label}`} placeholder="Search services…" value={search} onChange={(event) => setSearch(event.target.value)} disabled={disabled} />}
    {custom ? <>
      <Input ref={customInput} id={id} aria-label={label} aria-invalid={!!problem || undefined} value={value} required={required} disabled={disabled} placeholder="db.example.com:3306" autoCapitalize="none" spellCheck={false} onChange={event => onChange(event.target.value)} />
      <Button type="button" variant="outline" size="sm" className="justify-self-start" disabled={disabled} onClick={() => { setCustom(false); onChange(previousChoice.current); }}>Choose a service instead</Button>
    </> : <select ref={select} id={id} aria-label={label} aria-invalid={stale || undefined} className="min-h-9 w-full border bg-background px-3 py-2 text-sm disabled:opacity-50" value={value} required={required} disabled={disabled} onChange={(event) => {
      if (event.target.value === CUSTOM_ENDPOINT) { previousChoice.current = value; setCustom(true); }
      else onChange(event.target.value);
    }}>
      <option value="">{choices.isFetching && !pages ? "Loading services…" : "Choose a service…"}</option>
      {value && !items.some((item) => item.endpoint === value) && <option value={value} disabled={stale}>{selected ? `${selected.name} · ${selected.endpoint}` : `${value} · unavailable`}</option>}
      {items.map((item) => <option key={item.id} value={item.endpoint}>{item.name} · {item.endpoint}{item.state === "stopped" ? " · stopped" : ""}</option>)}
      <option value={CUSTOM_ENDPOINT}>Advanced - Use custom endpoint</option>
    </select>}
    {problem && <p role={stale || choices.isError || sourceFailed ? "alert" : "status"} className="text-xs text-muted-foreground">{problem}</p>}
    {!custom && pages && !items.length && !problem && <p className="text-xs text-muted-foreground">No matching {runtime ?? ""} services on this private network.</p>}
    {!custom && <div className="flex gap-2">{choices.hasNextPage && <Button type="button" variant="outline" size="sm" disabled={disabled || choices.isFetchingNextPage} onClick={() => void choices.fetchNextPage()}>Load more</Button>}{(choices.isError || sourceFailed || pages) && <Button type="button" variant="ghost" size="sm" disabled={disabled || choices.isFetching || (needsSource && source.isFetching)} onClick={() => { if (sourceFailed) void source.refetch(); else void choices.refetch(); }}>Refresh</Button>}</div>}
  </div>;
}
