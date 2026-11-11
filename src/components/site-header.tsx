import { Fragment } from "react";
import { Link, useNavigate, useParams, useRouterState } from "@tanstack/react-router";
import { LogOut, Monitor, Moon, Sun, User, UserRound } from "lucide-react";
import { useTheme } from "next-themes";
import { pb } from "@/lib/pb";
import { fileURL, Mark, useAccount } from "@/components/mark";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { CreditBalance } from "@/components/credits";

export function SiteHeader() {
  const { ns, service, volume } = useParams({ strict: false }) as { ns?: string; service?: string; volume?: string };
  const path = useRouterState({ select: (s) => s.location.pathname });
  const user = useAccount();
  const creditNs = ns || user?.handle;
  const crumbs: { label: string; to?: string; params?: Record<string, string> }[] = [];
  if (ns) crumbs.push({ label: ns, to: "/ns/$ns", params: { ns } });
  if (service) crumbs.push({ label: service });
  else if (volume && ns) { crumbs.push({ label: "Storage", to: "/ns/$ns/storage", params: { ns } }); crumbs.push({ label: volume }); }
  else if (path.endsWith("/new")) crumbs.push({ label: "New service" });
  else if (path.endsWith("/storage") || path.endsWith("/repositories") || path.endsWith("/volumes")) crumbs.push({ label: "Storage" });
  else if (path.endsWith("/networks")) crumbs.push({ label: "Networks" });
  else if (path.endsWith("/secrets")) crumbs.push({ label: "Secrets" });
  else if (path.endsWith("/activity")) crumbs.push({ label: "Activity" });
  else if (path.endsWith("/members")) crumbs.push({ label: "Members" });
  else if (path.endsWith("/settings")) crumbs.push({ label: "Settings" });
  else if (path === "/account" || path === "/app/account") crumbs.push({ label: "Account" });

  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mr-2 data-[orientation=vertical]:h-4" />
      <Breadcrumb>
        <BreadcrumbList>
          {crumbs.map((c, i) => (
            <Fragment key={i}>
              {i > 0 && <BreadcrumbSeparator />}
              <BreadcrumbItem>
                {c.to && i < crumbs.length - 1 ? (
                  <BreadcrumbLink asChild>
                    <Link to={c.to} params={c.params} className="font-mono">
                      {c.label}
                    </Link>
                  </BreadcrumbLink>
                ) : (
                  <BreadcrumbPage className="font-mono">{c.label}</BreadcrumbPage>
                )}
              </BreadcrumbItem>
            </Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>
      <div className="ml-auto flex items-center gap-2">
        {creditNs && <CreditBalance ns={creditNs} />}
        <AccountMenu />
      </div>
    </header>
  );
}

function AccountMenu() {
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const user = useAccount();
  const handle: string = user?.handle ?? "";
  const name = user?.name?.trim() ?? "";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-9 gap-2 px-1.5" aria-label="Account">
          <Mark src={fileURL(user, user?.avatar)} label={name || handle} letters={2} className="size-7 text-xs" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col gap-0.5">
            <span className="truncate text-sm font-semibold">{name || `@${handle}`}</span>
            {name && <span className="truncate font-mono text-xs text-muted-foreground">@{handle}</span>}
            <span className="truncate text-xs text-muted-foreground">{user?.email}</span>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => navigate({ to: "/account" })}>
            <UserRound /> Profile
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => navigate({ to: "/ns/$ns", params: { ns: handle } })}>
            <User /> Personal namespace
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Sun className="dark:hidden" />
              <Moon className="hidden dark:block" /> Theme
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
                <DropdownMenuRadioItem value="light">
                  <Sun /> Light
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="dark">
                  <Moon /> Dark
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="system">
                  <Monitor /> System
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onClick={() => {
            pb.authStore.clear();
            navigate({ to: "/login" });
          }}
        >
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
