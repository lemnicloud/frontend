import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useRouterState } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, ArrowLeft, Boxes, Check, ChevronsUpDown, Clock3, Globe, HardDrive, KeyRound, LayoutDashboard, Network, Plus, Settings, UserRound, Users } from "lucide-react";
import { toast } from "sonner";
import { pb, type Namespace } from "@/lib/pb";
import { fileURL, Mark, namespacePicture, useAccount } from "@/components/mark";
import { Logo } from "@/components/logo";
import { NightSky } from "@/components/night-sky";
import { SLUG, toSlug } from "@/lib/format";
import { usePlatformInfo } from "@/components/service-controls";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarSeparator,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function useNamespaces() {
  return useQuery({
    queryKey: ["namespaces"],
    queryFn: () => pb.collection("namespaces").getFullList<Namespace>({ sort: "kind,slug" }),
  });
}

/** The namespace open before Profile, so Back returns there. */
let lastNamespace = "";

/** Pathname with the /app base and a trailing slash stripped, so matches work either way. */
function consolePath(pathname: string) {
  let p = pathname.split("?")[0];
  if (p.startsWith("/app/")) p = p.slice(4);
  else if (p === "/app") p = "/";
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
  return p;
}

function nsRoot(ns: string) {
  return `/ns/${ns}`;
}

export function AppSidebar() {
  const { ns } = useParams({ strict: false }) as { ns?: string };
  const path = useRouterState({ select: (s) => s.location.pathname });
  const namespaces = useNamespaces();
  const current = namespaces.data?.find((n) => n.slug === ns);
  if (ns) lastNamespace = ns;
  // On a phone the sidebar is a sheet over the page: it closes once something in it is picked,
  // whether a link (even to the page already open) or a namespace from the switcher.
  const { isMobile, setOpenMobile } = useSidebar();
  useEffect(() => {
    if (isMobile) setOpenMobile(false);
  }, [path, isMobile, setOpenMobile]);
  const closeOnLink = (e: React.MouseEvent) => {
    if (isMobile && (e.target as HTMLElement).closest("a")) setOpenMobile(false);
  };

  const root = ns ? nsRoot(ns) : "";
  const here = consolePath(path);
  const nav = [
    { label: "Overview", icon: LayoutDashboard, to: "/ns/$ns" as const, match: () => here === root },
    { label: "Services", icon: Boxes, to: "/ns/$ns/services" as const, match: () => here === `${root}/new` || here === `${root}/new/template` || here === `${root}/services` || here.startsWith(`${root}/services/`) },
    { label: "Pages", icon: Globe, to: "/ns/$ns/pages" as const, match: () => here === `${root}/pages` || here.startsWith(`${root}/pages/`) },
    { label: "Storage", icon: HardDrive, to: "/ns/$ns/storage" as const, match: () => here === `${root}/storage` || here.startsWith(`${root}/storage/`) || here === `${root}/repositories` || here.startsWith(`${root}/repositories/`) || here === `${root}/volumes` || here.startsWith(`${root}/volumes/`) },
    { label: "Scheduled jobs", icon: Clock3, to: "/ns/$ns/cron" as const, match: () => here === `${root}/cron` || here.startsWith(`${root}/cron/`) },
    { label: "Networks", icon: Network, to: "/ns/$ns/networks" as const, match: () => here === `${root}/networks` || here.startsWith(`${root}/networks/`) },
    { label: "Secrets", icon: KeyRound, to: "/ns/$ns/secrets" as const, match: () => here === `${root}/secrets` || here.startsWith(`${root}/secrets/`) },
    { label: "Activity", icon: Activity, to: "/ns/$ns/activity" as const, match: () => here === `${root}/activity` || here.startsWith(`${root}/activity/`) },
    ...(current && current.kind !== "personal" ? [{ label: "Members", icon: Users, to: "/ns/$ns/members" as const, match: () => here === `${root}/members` || here.startsWith(`${root}/members/`) }] : []),
    // Namespace settings only — not a service's Settings tab.
    { label: "Settings", icon: Settings, to: "/ns/$ns/settings" as const, match: () => here === `${root}/settings` || here.startsWith(`${root}/settings/`) },
  ];

  // The pane follows the docs sidebar's measurements (user-docs/src/css/custom.css), as the
  // landing rail and the API reference do: a 56px brand row with 16px sides, the menu padded
  // 4px 8px, 30px rows with 12px sides and 4px between them, and a 34px semibold label. The
  // icons stay, for the collapsed rail. Row hover and the label's look are in theme.css.
  return (
    <Sidebar collapsible="icon">
      <NightSky />
      <SidebarHeader className="gap-0 p-0" onClickCapture={closeOnLink}>
        {/* The mark and name. Collapsed, the mark alone. Opens the personal namespace. */}
        <Link to="/" className="flex h-14 min-w-0 shrink-0 items-center gap-2 px-4 text-[15px] font-semibold tracking-tight text-sidebar-foreground group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0" aria-label="angelbase home">
          <Logo className="h-[18px] w-auto shrink-0" />
          <span className="truncate group-data-[collapsible=icon]:hidden">angelbase</span>
        </Link>
        <div className="px-2 pb-1">
          {ns ? <NamespaceSwitcher namespaces={namespaces.data ?? []} current={current} /> : <ProfileBack namespaces={namespaces.data ?? []} />}
        </div>
      </SidebarHeader>
      <SidebarContent onClickCapture={closeOnLink}>
        <SidebarGroup className="px-2 py-1">
          <SidebarGroupLabel className="h-[34px] px-3">{ns ? "Namespace" : "Account"}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              {ns ? (
                nav.map((item) => (
                  <SidebarMenuItem key={item.label}>
                    <SidebarMenuButton asChild isActive={item.match()} tooltip={item.label} className="h-[30px] px-3">
                      <Link to={item.to} params={{ ns }}>
                        <item.icon />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))
              ) : (
                <SidebarMenuItem>
                  <SidebarMenuButton asChild isActive tooltip="Profile" className="h-[30px] px-3">
                    <Link to="/account">
                      <UserRound />
                      <span>Profile</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {/* The other public sites, as the landing rail and the API reference link them: plain
            semibold rows, no icons. They open in a new tab so the console keeps its place.
            The collapsed rail is icons only, so it leaves them out. */}
        <SidebarSeparator className="mx-2 my-1 data-horizontal:w-auto group-data-[collapsible=icon]:hidden" />
        <SidebarGroup className="px-2 py-1 group-data-[collapsible=icon]:hidden">
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              <SidebarMenuItem>
                <SidebarMenuButton asChild className="sidebar-site-link h-[34px] px-3">
                  <a href="/docs/" target="_blank" rel="noopener noreferrer" aria-label="Docs (opens in a new tab)">Docs</a>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton asChild className="sidebar-site-link h-[34px] px-3">
                  <a href="/api/" target="_blank" rel="noopener noreferrer" aria-label="API (opens in a new tab)">API</a>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  );
}

function ProfileBack({ namespaces }: { namespaces: Namespace[] }) {
  const navigate = useNavigate();
  const user = useAccount();
  const remembered = lastNamespace && (!namespaces.length || namespaces.some((n) => n.slug === lastNamespace)) ? lastNamespace : "";
  const slug = remembered || user?.handle || "";
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton size="lg" tooltip="Back" disabled={!slug} className="group-data-[collapsible=icon]:justify-center" onClick={() => navigate({ to: "/ns/$ns", params: { ns: slug } })}>
          <ArrowLeft />
          {/* Collapsed, the button is just the arrow: its tooltip says Back. */}
          <div className="grid flex-1 text-left leading-tight group-data-[collapsible=icon]:hidden">
            <span className="truncate text-sm font-semibold">Back</span>
            {slug && <span className="truncate font-mono text-xs text-muted-foreground">{slug}</span>}
          </div>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

function NamespaceSwitcher({ namespaces, current }: { namespaces: Namespace[]; current?: Namespace }) {
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const user = useAccount();
  const info = usePlatformInfo();
  const { isMobile } = useSidebar();
  // True for this user. Operators grant it, or leave creation on for everyone.
  const canCreate = info.data?.namespace_creation !== false;
  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground" aria-label="Switch namespace">
                <Mark
                  src={current ? namespacePicture(current, user) : fileURL(user, user?.avatar)}
                  label={current?.slug ?? user?.name ?? user?.handle ?? "a"}
                  letters={current ? 1 : 2}
                  className="size-8 text-sm"
                />
                <div className="grid flex-1 text-left leading-tight">
                  <span className={`truncate text-sm font-semibold ${current ? "font-mono" : ""}`}>{current?.slug ?? user?.name ?? "Account"}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {current ? (current.kind === "personal" ? "Personal namespace" : "Shared namespace") : user?.handle ? `@${user.handle}` : "Account"}
                  </span>
                </div>
                <ChevronsUpDown className="ml-auto size-4" />
              </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-64" align="start" side={isMobile ? "bottom" : "right"} sideOffset={4}>
              <DropdownMenuLabel className="text-xs text-muted-foreground">Namespaces</DropdownMenuLabel>
              {namespaces.map((n) => (
                <DropdownMenuItem key={n.id} onClick={() => navigate({ to: "/ns/$ns", params: { ns: n.slug } })} className="gap-2">
                  <Mark src={namespacePicture(n, user)} label={n.slug} className="pixel-corners-sm size-5 text-[10px]" />
                  <span className="font-mono">{n.slug}</span>
                  {n.id === current?.id && <Check className="ml-auto size-4" />}
                </DropdownMenuItem>
              ))}
              {canCreate && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => setCreating(true)} className="gap-2">
                    <Plus className="size-4" />
                    Create namespace
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>
      <CreateNamespace open={creating} onOpenChange={setCreating} />
    </>
  );
}

function CreateNamespace({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const slug = toSlug(name);
  const create = useMutation({
    mutationFn: () => pb.collection("namespaces").create<Namespace>({ slug, kind: "shared" }),
    onSuccess: (n) => {
      qc.invalidateQueries({ queryKey: ["namespaces"] });
      onOpenChange(false);
      setName("");
      toast.success(`Created ${n.slug}`);
      navigate({ to: "/ns/$ns", params: { ns: n.slug } });
    },
    onError: (e: any) => toast.error(e?.response?.data?.slug?.message ?? e.message),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create a namespace</DialogTitle>
          <DialogDescription>A shared home for services, for a team or a project. You'll be its owner.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <Label htmlFor="ns-name">Name</Label>
          <Input id="ns-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Acme" />
          <p className="text-xs text-muted-foreground">
            Slug: <span className="font-mono">{slug || "—"}</span>
          </p>
          <DialogFooter className="mt-2 flex-col items-stretch sm:flex-col sm:items-end">
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!SLUG.test(slug) || create.isPending}>
                Create
              </Button>
            </div>
            {!SLUG.test(slug) && !create.isPending && <p className="text-xs text-muted-foreground">Enter a name first.</p>}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
