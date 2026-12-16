import { Fragment, useEffect, useState } from "react";
import { Link, useNavigate, useParams, useRouterState } from "@tanstack/react-router";
import { LogOut, Monitor, Moon, Sun, User, UserRound } from "lucide-react";
import { useTheme } from "next-themes";
import { nextTheme, readThemeChoice } from "@/lib/theme-cycle";
import { pb } from "@/lib/pb";
import { fileURL, Mark, useAccount } from "@/components/mark";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { CreditBalance } from "@/components/credits";
import { CommandSearch } from "@/components/command-search";

export function SiteHeader() {
  const { ns, service, volume, job, page } = useParams({ strict: false }) as { ns?: string; service?: string; volume?: string; job?: string; page?: string };
  const path = useRouterState({ select: (s) => s.location.pathname });
  const user = useAccount();
  const creditNs = ns || user?.handle;
  // The overview has its own balance tile, so the header leaves it out there.
  const onOverview = !!ns && /\/ns\/[^/]+\/?$/.test(path);
  const crumbs: { label: string; to?: string; params?: Record<string, string> }[] = [];
  if (ns) crumbs.push({ label: ns, to: "/ns/$ns", params: { ns } });
  if (service && ns) { crumbs.push({ label: "Services", to: "/ns/$ns/services", params: { ns } }); crumbs.push({ label: service }); }
  else if (ns && (path.endsWith("/pages") || path.includes(`/ns/${ns}/pages/`))) {
    crumbs.push({ label: "Pages", to: "/ns/$ns/pages", params: { ns } });
    if (page === "new" || path.endsWith("/pages/new")) crumbs.push({ label: "New page" });
    else if (page) crumbs.push({ label: page });
  }
  else if (volume && ns) { crumbs.push({ label: "Storage", to: "/ns/$ns/storage", params: { ns } }); crumbs.push({ label: volume }); }
  else if (ns && (path.endsWith("/cron") || path.includes(`/ns/${ns}/cron/`))) {
    crumbs.push({ label: "Scheduled jobs", to: "/ns/$ns/cron", params: { ns } });
    if (path.endsWith("/new")) crumbs.push({ label: "Create schedule" });
    else if (job) {
      crumbs.push({ label: "Schedule", to: "/ns/$ns/cron/$job", params: { ns, job } });
      if (path.endsWith("/edit")) crumbs.push({ label: "Edit" });
    }
  }
  else if (path.endsWith("/new/template") && ns) { crumbs.push({ label: "Services", to: "/ns/$ns/services", params: { ns } }); crumbs.push({ label: "Use template" }); }
  else if (path.endsWith("/new") && ns) { crumbs.push({ label: "Services", to: "/ns/$ns/services", params: { ns } }); crumbs.push({ label: "New service" }); }
  else if (path.endsWith("/services")) crumbs.push({ label: "Services" });
  else if (path.endsWith("/storage") || path.endsWith("/repositories") || path.endsWith("/volumes")) crumbs.push({ label: "Storage" });
  else if (path.endsWith("/networks")) crumbs.push({ label: "Networks" });
  else if (path.endsWith("/secrets")) crumbs.push({ label: "Secrets" });
  else if (path.endsWith("/activity")) crumbs.push({ label: "Activity" });
  else if (path.endsWith("/members")) crumbs.push({ label: "Members" });
  else if (path.endsWith("/settings")) crumbs.push({ label: "Settings" });
  else if (path === "/account" || path === "/app/account") crumbs.push({ label: "Account" });

  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur">
      {/* Breadcrumbs and actions take equal sides, so the search bar sits in the true center. */}
      <div className="flex min-w-0 flex-1 basis-0 items-center gap-2">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mr-2 data-[orientation=vertical]:h-4" />
      <Breadcrumb className="min-w-0 overflow-hidden">
        <BreadcrumbList className="flex-nowrap whitespace-nowrap">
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
      </div>
      <div className="flex shrink-0 justify-center md:w-[min(36rem,40vw)]"><CommandSearch /></div>
      <div className="flex flex-1 basis-0 items-center justify-end gap-2">
        {creditNs && !onOverview && <CreditBalance ns={creditNs} />}
        <ThemeToggle />
        <AccountMenu />
      </div>
    </header>
  );
}

function AccountMenu() {
  const navigate = useNavigate();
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

const THEME_META = {
  light: { icon: Sun, label: "Light" },
  dark: { icon: Moon, label: "Dark" },
  system: { icon: Monitor, label: "System" },
} as const;

/** A landing-style icon button that cycles Light, Dark and System. */
function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  // The live localStorage choice is the source of truth. useTheme().theme can
  // stay on "dark" after the choice has already become "system", which made
  // the next click call setTheme("system") again and appear stuck.
  const mode = ready ? readThemeChoice() : theme === "dark" || theme === "system" ? theme : "light";
  const next = nextTheme(mode);
  const { icon: Icon, label } = THEME_META[mode];
  const nextLabel = THEME_META[next].label;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Theme: ${label}. Switch to ${nextLabel}`}
          disabled={!ready}
          onClick={() => setTheme(nextTheme(readThemeChoice()))}
        >
          <Icon />
        </Button>
      </TooltipTrigger>
      <TooltipContent>Theme: {label}</TooltipContent>
    </Tooltip>
  );
}
