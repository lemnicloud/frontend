import { useDeferredValue, useEffect, useRef, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { pb, type Service } from "@/lib/pb";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Choice = { id: string; name: string; runtime: string; runtime_label: string; endpoint: string; state: string };
type Page = { items: Choice[]; page: number; has_more: boolean; selected?: Choice | null };
export type ServiceSelectorScope = { namespace?: string; network?: string; serviceId?: string };

/** The choice value stays a plain private endpoint; no credentials or binding. */
export function ServiceSelector({ namespace, network, serviceId, runtime, id, label = "Service", value, onChange, required, disabled }: ServiceSelectorScope & { runtime?: string; id?: string; label?: string; value: string; onChange: (value: string) => void; required?: boolean; disabled?: boolean }) {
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
    enabled: !!ns && !!net,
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
  const problem = sourceFailed ? "The service configuration could not be loaded." : !ns && source.isPending && serviceId ? "Loading service configuration…" : !net ? "Choose a private network to select a service." : choices.isError ? "Service choices could not be loaded." : stale ? "This selection is unavailable. Choose a service on the same private network." : "";
  useEffect(() => { select.current?.setCustomValidity(required || value ? problem : ""); }, [problem, required, value]);
  return <div className="grid min-w-0 gap-2">
    {(search || items.length > 10 || choices.hasNextPage) && <Input aria-label={`Search ${label}`} placeholder="Search services…" value={search} onChange={(event) => setSearch(event.target.value)} disabled={disabled} />}
    <select ref={select} id={id} aria-label={label} aria-invalid={stale || undefined} className="min-h-9 w-full border bg-background px-3 py-2 text-sm disabled:opacity-50" value={value} required={required} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
      <option value="">{choices.isFetching && !pages ? "Loading services…" : "Choose a service…"}</option>
      {value && !items.some((item) => item.endpoint === value) && <option value={value} disabled={stale}>{selected ? `${selected.name} · ${selected.endpoint}` : `${value} · unavailable`}</option>}
      {items.map((item) => <option key={item.id} value={item.endpoint}>{item.name} · {item.endpoint}{item.state === "stopped" ? " · stopped" : ""}</option>)}
    </select>
    {problem && <p role={stale || choices.isError || sourceFailed ? "alert" : "status"} className="text-xs text-muted-foreground">{problem}</p>}
    {pages && !items.length && !problem && <p className="text-xs text-muted-foreground">No matching {runtime ?? ""} services on this private network.</p>}
    <div className="flex gap-2">{choices.hasNextPage && <Button type="button" variant="outline" size="sm" disabled={disabled || choices.isFetchingNextPage} onClick={() => void choices.fetchNextPage()}>Load more</Button>}{(choices.isError || sourceFailed || pages) && <Button type="button" variant="ghost" size="sm" disabled={disabled || choices.isFetching || (needsSource && source.isFetching)} onClick={() => { if (sourceFailed) void source.refetch(); else void choices.refetch(); }}>Refresh</Button>}</div>
  </div>;
}
