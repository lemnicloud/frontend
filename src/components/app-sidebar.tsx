import { useState } from "react";
import { Link, useNavigate, useParams, useRouterState } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, Boxes, Check, ChevronsUpDown, HardDrive, Network, Plus, Settings, Shield, User, Users } from "lucide-react";
import { toast } from "sonner";
import { pb, type Namespace } from "@/lib/pb";
import { SLUG, slugMax, toServiceName } from "@/lib/format";
import { usePlatformInfo } from "@/components/service-controls";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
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

export function useNamespaces() {
  return useQuery({
    queryKey: ["namespaces"],
    queryFn: () => pb.collection("namespaces").getFullList<Namespace>({ sort: "kind,slug" }),
  });
}

export function AppSidebar() {
  const { ns } = useParams({ strict: false }) as { ns?: string };
  const path = useRouterState({ select: (s) => s.location.pathname });
  const namespaces = useNamespaces();
  const current = namespaces.data?.find((n) => n.slug === ns);

  const nav = ns
    ? [
        { label: "Services", icon: Boxes, to: "/ns/$ns", match: (p: string) => p === `/app/ns/${ns}` || p.includes("/services/") || p.endsWith("/new") },
        { label: "Volumes", icon: HardDrive, to: "/ns/$ns/volumes", match: (p: string) => p.endsWith("/volumes") },
        { label: "Networks", icon: Network, to: "/ns/$ns/networks", match: (p: string) => p.endsWith("/networks") },
        { label: "Activity", icon: Activity, to: "/ns/$ns/activity", match: (p: string) => p.endsWith("/activity") },
        { label: "Members", icon: Users, to: "/ns/$ns/members", match: (p: string) => p.endsWith("/members") },
        { label: "Settings", icon: Settings, to: "/ns/$ns/settings", match: (p: string) => p.endsWith("/settings") },
      ]
    : [];

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <NamespaceSwitcher namespaces={namespaces.data ?? []} current={current} />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Namespace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {nav.map((item) => (
                <SidebarMenuItem key={item.label}>
                  <SidebarMenuButton asChild isActive={item.match(path)} tooltip={item.label}>
                    <Link to={item.to} params={{ ns: ns! }}>
                      <item.icon />
                      <span>{item.label}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="Operator dashboard">
              <a href="/_/" target="_blank" rel="noreferrer">
                <Shield />
                <span>Operator dashboard</span>
              </a>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

function NamespaceSwitcher({ namespaces, current }: { namespaces: Namespace[]; current?: Namespace }) {
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const info = usePlatformInfo();
  // Namespace creation can be turned off for users; operators create them then.
  const canCreate = info.data?.namespace_creation !== false;
  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent">
                <div className="brand-gradient flex aspect-square size-8 items-center justify-center text-sm font-semibold text-white">
                  {(current?.slug ?? "a").slice(0, 1).toUpperCase()}
                </div>
                <div className="grid flex-1 text-left leading-tight">
                  <span className="truncate font-mono text-sm font-semibold">{current?.slug ?? "angelcloud"}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {current ? (current.kind === "personal" ? "Personal namespace" : "Shared namespace") : "Choose a namespace"}
                  </span>
                </div>
                <ChevronsUpDown className="ml-auto size-4" />
              </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-64" align="start" side="bottom" sideOffset={4}>
              <DropdownMenuLabel className="text-xs text-muted-foreground">Namespaces</DropdownMenuLabel>
              {namespaces.map((n) => (
                <DropdownMenuItem key={n.id} onClick={() => navigate({ to: "/ns/$ns", params: { ns: n.slug } })} className="gap-2">
                  {n.kind === "personal" ? <User className="size-4" /> : <Users className="size-4" />}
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
  const slug = toServiceName(name, slugMax);
  const create = useMutation({
    mutationFn: () => pb.collection("namespaces").create<Namespace>({ slug, display_name: name, kind: "shared" }),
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
          <DialogFooter className="mt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!SLUG.test(slug) || create.isPending}>
              Create
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
