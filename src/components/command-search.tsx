import { useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import type { LucideIcon } from "lucide-react";
import { Activity, BookOpen, Boxes, CalendarClock, Clock3, Code2, Globe, HardDrive, KeyRound, Layers, LayoutDashboard, Link2, LogOut, Monitor, Moon, Network, Plug, Plus, Rocket, Search, Settings, Settings2, SlidersHorizontal, Sun, UserRound, Users } from "lucide-react";
import { useTheme } from "next-themes";
import { pb, type CustomDomain, type Namespace, type Network as NetworkRecord, type Page, type Service, type Volume } from "@/lib/pb";
import type { ScheduledJob } from "@/lib/scheduled-jobs";
import { Button } from "@/components/ui/button";
import { Command as CommandPrimitive, defaultFilter } from "cmdk";
import { useIsMobile } from "@/hooks/use-mobile";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "@/components/ui/command";

type Go = { to: string; params?: Record<string, string>; search?: Record<string, string> };
type Entry = { key: string; label: string; icon: LucideIcon; hint?: string; keywords?: string[]; go?: Go; run?: () => void; href?: string; mono?: boolean };

const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

/** Lists one collection across every namespace the account can read; a refusal just leaves it out. */
function list<T>(collection: string, fields: string, sort = "name") {
  return pb.collection(collection).getFullList<T>({ fields, sort }).catch(() => [] as T[]);
}

/** Everything the search can open, fetched only while it is open. */
function useSearchIndex(open: boolean) {
  return useQuery({
    queryKey: ["search-index"],
    enabled: open,
    staleTime: 30_000,
    queryFn: async () => {
      const [namespaces, services, pages, volumes, networks, jobs, domains] = await Promise.all([
        list<Namespace>("namespaces", "id,slug,kind", "kind,slug"),
        list<Service>("services", "id,name,namespace,type"),
        list<Page>("pages", "id,name,namespace"),
        list<Volume>("volumes", "id,name,namespace"),
        list<NetworkRecord>("networks", "id,name,namespace,ip_range"),
        list<ScheduledJob & { namespace: string }>("scheduled_jobs", "id,name,namespace"),
        list<CustomDomain>("custom_domains", "id,hostname,namespace,service,page", "hostname"),
      ]);
      return { namespaces, services, pages, volumes, networks, jobs, domains };
    },
  });
}

/** The header's search bar. ⌘K or Ctrl+K, or / outside a text field, focuses it anywhere in the console.
 *  Results open under the bar without covering the page. On a phone it is an icon with the field in the panel. */
export function CommandSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const mobile = useIsMobile();
  const bar = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const close = () => { setOpen(false); setQuery(""); input.current?.blur(); };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing = event.target instanceof HTMLElement && (event.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName) || !!event.target.closest(".cm-editor, .xterm"));
      if ((event.key === "k" && (event.metaKey || event.ctrlKey)) || (event.key === "/" && !typing && !event.metaKey && !event.ctrlKey && !event.altKey)) {
        event.preventDefault();
        setOpen(true);
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // Match on what people see and the listed keywords, not on the record ids that keep each value unique.
  const filter = (_value: string, search: string, keywords?: string[]) => defaultFilter(keywords?.[0] ?? "", search, keywords?.slice(1));
  return <Popover open={open} onOpenChange={(next) => next ? setOpen(true) : close()}>
    <CommandPrimitive filter={filter} label="Search" className="w-full max-w-xl" onKeyDown={(event) => { if (event.key === "Escape") close(); }}>
      {mobile ? <div className="flex justify-end"><PopoverAnchor asChild><Button variant="ghost" size="icon" aria-label="Search" onClick={() => setOpen(!open)}><Search /></Button></PopoverAnchor></div>
        : <PopoverAnchor asChild>
          <div ref={bar} className="flex h-9 w-full items-center gap-2 border bg-muted/40 px-3 transition-colors focus-within:border-ring focus-within:bg-background hover:bg-muted/60 focus-within:hover:bg-background" onClick={() => input.current?.focus()}>
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <CommandPrimitive.Input ref={input} value={query} onValueChange={(value) => { setQuery(value); setOpen(true); }} onFocus={() => setOpen(true)} placeholder="Search services, pages, volumes, settings…" className="h-full min-w-0 flex-1 bg-transparent text-sm outline-hidden placeholder:text-muted-foreground" />
            <kbd className="pointer-events-none hidden border bg-background px-1.5 font-mono text-[10px] leading-4 text-muted-foreground lg:block">{mac ? "⌘" : "Ctrl "}K</kbd>
          </div>
        </PopoverAnchor>}
      <PopoverContent align={mobile ? "end" : "start"} sideOffset={6} className={mobile ? "w-[calc(100vw-1rem)] gap-0 p-1" : "w-(--radix-popover-trigger-width) gap-0 p-1"} onOpenAutoFocus={(event) => { if (!mobile) event.preventDefault(); }} onInteractOutside={(event) => { if (bar.current?.contains(event.target as Node)) event.preventDefault(); }}>
        {mobile && <CommandInput value={query} onValueChange={setQuery} placeholder="Search…" autoFocus />}
        <CommandList className="max-h-[min(28rem,65vh)]">
          {open && <SearchPalette query={query} close={close} />}
        </CommandList>
      </PopoverContent>
    </CommandPrimitive>
  </Popover>;
}

function SearchPalette({ query, close }: { query: string; close: () => void }) {
  const navigate = useNavigate();
  const { setTheme } = useTheme();
  const { ns, service: serviceName } = useParams({ strict: false }) as { ns?: string; service?: string };
  const index = useSearchIndex(true);
  const data = index.data;
  const slug = new Map((data?.namespaces ?? []).map((n) => [n.id, n.slug]));
  const current = data?.namespaces.find((n) => n.slug === ns);
  const where = (namespace: string) => slug.get(namespace) ?? "";
  // The open namespace's resources first, then the rest; other namespaces say which one they're in.
  const byNamespace = <T extends { namespace: string }>(items: T[]) => [...items].sort((a, b) => Number(where(b.namespace) === ns) - Number(where(a.namespace) === ns));
  const hint = (namespace: string) => where(namespace) === ns ? undefined : where(namespace);

  const nav: Entry[] = ns ? [
    { key: "overview", label: "Overview", icon: LayoutDashboard, go: { to: "/ns/$ns", params: { ns } }, keywords: ["home", "usage", "dashboard"] },
    { key: "services", label: "Services", icon: Boxes, go: { to: "/ns/$ns/services", params: { ns } }, keywords: ["apps"] },
    { key: "pages", label: "Pages", icon: Globe, go: { to: "/ns/$ns/pages", params: { ns } }, keywords: ["static", "sites"] },
    { key: "storage", label: "Storage", icon: HardDrive, go: { to: "/ns/$ns/storage", params: { ns } }, keywords: ["volumes", "repositories", "disk"] },
    { key: "cron", label: "Scheduled jobs", icon: Clock3, go: { to: "/ns/$ns/cron", params: { ns } }, keywords: ["cron", "backups", "snapshots", "schedules"] },
    { key: "networks", label: "Networks", icon: Network, go: { to: "/ns/$ns/networks", params: { ns } }, keywords: ["private"] },
    { key: "secrets", label: "Secrets", icon: KeyRound, go: { to: "/ns/$ns/secrets", params: { ns } }, keywords: ["credentials", "git", "ssh", "s3", "keys"] },
    { key: "activity", label: "Activity", icon: Activity, go: { to: "/ns/$ns/activity", params: { ns } }, keywords: ["audit", "log", "history"] },
    ...(current && current.kind !== "personal" ? [{ key: "members", label: "Members", icon: Users, go: { to: "/ns/$ns/members", params: { ns } }, keywords: ["team", "invite", "people"] }] : []),
    { key: "settings", label: "Namespace settings", icon: Settings, go: { to: "/ns/$ns/settings", params: { ns } }, keywords: ["limits", "billing", "credits", "api keys", "picture"] },
    { key: "integrations", label: "Integrations", icon: Plug, go: { to: "/ns/$ns/settings/integrations", params: { ns } }, keywords: ["github", "google drive", "connect"] },
  ] : [];
  nav.push({ key: "account", label: "Profile", icon: UserRound, go: { to: "/account" }, keywords: ["account", "password", "email", "avatar"] });

  // The open service's tabs, so "env" or "logs" lands there directly.
  const openService = serviceName ? data?.services.find((s) => s.name === serviceName && where(s.namespace) === ns) : undefined;
  const serviceTabs: Entry[] = ns && serviceName ? ([
    ["overview", "Overview", LayoutDashboard, []],
    ["monitoring", "Logs & Monitoring", Activity, ["logs", "metrics"]],
    ["deployments", "Deployments", Rocket, ["deploy", "releases", "builds"]],
    ["environment", "Environment", SlidersHorizontal, ["env", "variables", "config"]],
    ...(openService?.type !== "web" ? [] : [["domains", "Custom Domains", Globe, ["dns", "https", "certificate"]], ["traffic", "Traffic", Network, ["routes", "ports", "paths"]]] as const),
    ["settings", "Settings", Settings2, ["scale", "tier", "region", "delete"]],
  ] as const).map(([tab, label, icon, keywords]): Entry => ({ key: `tab-${tab}`, label: `${serviceName}: ${label}`, icon, keywords: [...keywords], go: tab === "overview" ? { to: "/ns/$ns/services/$service", params: { ns, service: serviceName } } : { to: "/ns/$ns/services/$service/$tab", params: { ns, service: serviceName, tab } } })) : [];

  const create: Entry[] = ns ? [
    { key: "new-service", label: "New service", icon: Plus, go: { to: "/ns/$ns/new", params: { ns } }, keywords: ["create", "deploy", "add"] },
    { key: "use-template", label: "Use template", icon: Layers, go: { to: "/ns/$ns/new/template", params: { ns } }, keywords: ["create", "deploy", "application", "wordpress"] },
    { key: "new-page", label: "New page", icon: Plus, go: { to: "/ns/$ns/pages/new", params: { ns } }, keywords: ["create", "static site", "add"] },
    { key: "new-schedule", label: "New schedule", icon: Plus, go: { to: "/ns/$ns/cron/new", params: { ns } }, keywords: ["create", "cron", "backup", "snapshot"] },
  ] : [];

  const resources: [string, Entry[]][] = data ? [
    ["Services", byNamespace(data.services).map((s) => ({ key: `service-${s.id}`, label: s.name, icon: Boxes, hint: hint(s.namespace), mono: true, keywords: [where(s.namespace), "service", s.type], go: { to: "/ns/$ns/services/$service", params: { ns: where(s.namespace), service: s.name } } }))],
    ["Pages", byNamespace(data.pages).map((p) => ({ key: `page-${p.id}`, label: p.name, icon: Globe, hint: hint(p.namespace), mono: true, keywords: [where(p.namespace), "page", "site"], go: { to: "/ns/$ns/pages/$page", params: { ns: where(p.namespace), page: p.name } } }))],
    ["Volumes", byNamespace(data.volumes).map((v) => ({ key: `volume-${v.id}`, label: v.name, icon: HardDrive, hint: hint(v.namespace), mono: true, keywords: [where(v.namespace), "volume", "files", "storage"], go: { to: "/ns/$ns/storage/$volume/files", params: { ns: where(v.namespace), volume: v.name }, search: { path: "" } } }))],
    ["Domains", byNamespace(data.domains).map((d) => {
      const owner = d.service ? data.services.find((s) => s.id === d.service) : undefined;
      const page = d.page ? data.pages.find((p) => p.id === d.page) : undefined;
      const go: Go | undefined = owner ? { to: "/ns/$ns/services/$service/$tab", params: { ns: where(d.namespace), service: owner.name, tab: "domains" } } : page ? { to: "/ns/$ns/pages/$page/$tab", params: { ns: where(d.namespace), page: page.name, tab: "domains" } } : undefined;
      return { key: `domain-${d.id}`, label: d.hostname, icon: Link2, hint: owner?.name ?? page?.name, mono: true, keywords: [where(d.namespace), "domain"], go };
    }).filter((entry) => entry.go)],
    ["Scheduled jobs", byNamespace(data.jobs).map((j) => ({ key: `job-${j.id}`, label: j.name, icon: CalendarClock, hint: hint(j.namespace), keywords: [where(j.namespace), "schedule", "cron"], go: { to: "/ns/$ns/cron/$job", params: { ns: where(j.namespace), job: j.id } } }))],
    ["Networks", byNamespace(data.networks).map((n) => ({ key: `network-${n.id}`, label: n.name, icon: Network, hint: hint(n.namespace), mono: true, keywords: [where(n.namespace), "network", n.ip_range], go: { to: "/ns/$ns/networks", params: { ns: where(n.namespace) } } }))],
  ] : [];

  const namespaces: Entry[] = (data?.namespaces ?? []).filter((n) => n.slug !== ns).map((n) => ({ key: `ns-${n.id}`, label: n.slug, icon: Boxes, mono: true, hint: n.kind === "personal" ? "Personal" : n.kind === "shared" ? "Shared" : "System", keywords: ["namespace", "switch"], go: { to: "/ns/$ns", params: { ns: n.slug } } }));

  const actions: Entry[] = [
    { key: "theme-light", label: "Light theme", icon: Sun, keywords: ["appearance", "mode"], run: () => setTheme("light") },
    { key: "theme-dark", label: "Dark theme", icon: Moon, keywords: ["appearance", "mode"], run: () => setTheme("dark") },
    { key: "theme-system", label: "System theme", icon: Monitor, keywords: ["appearance", "mode", "auto"], run: () => setTheme("system") },
    { key: "docs", label: "Documentation", icon: BookOpen, keywords: ["help", "guide", "docs"], href: "/docs/" },
    { key: "api", label: "API reference", icon: Code2, keywords: ["rest", "endpoints", "openapi"], href: "/api/" },
    { key: "sign-out", label: "Sign out", icon: LogOut, keywords: ["log out", "logout"], run: () => { pb.authStore.clear(); navigate({ to: "/login" }); } },
  ];

  const choose = (entry: Entry) => {
    close();
    if (entry.href) window.open(entry.href, "_blank", "noopener,noreferrer");
    else if (entry.go) navigate(entry.go as never);
    else entry.run?.();
  };
  const typed = query.trim() !== "";
  const group = (heading: string, entries: Entry[], always = false): ReactNode => (always || typed) && entries.length > 0 && <CommandGroup key={heading} heading={heading}>
    {entries.map((entry) => <CommandItem key={entry.key} value={entry.key} keywords={[entry.label, ...(entry.hint ? [entry.hint] : []), ...(entry.keywords ?? [])]} onSelect={() => choose(entry)}>
      <entry.icon className="text-muted-foreground" />
      <span className={entry.mono ? "truncate font-mono" : "truncate"}>{entry.label}</span>
      {entry.hint && <CommandShortcut className="max-w-40 truncate font-mono tracking-normal">{entry.hint}</CommandShortcut>}
    </CommandItem>)}
  </CommandGroup>;

  return <>
      <CommandEmpty>{index.isLoading ? "Loading…" : "No results."}</CommandEmpty>
      {serviceName && group(serviceName, serviceTabs, true)}
      {group("Go to", nav, true)}
      {group("Create", create, true)}
      {resources.map(([heading, entries]) => group(heading, entries))}
      {group("Namespaces", namespaces)}
      {group("Preferences", actions)}
  </>;
}
