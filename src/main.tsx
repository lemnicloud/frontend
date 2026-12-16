import { GoogleDriveCallback } from "@/components/backup-providers/google-drive";
import { GitHubCallback, GitHubSetup } from "@/components/github-integration";
import React from "react";
import ReactDOM from "react-dom/client";
import { createQueryClient } from "@/lib/query-client";
import { QueryClientProvider } from "@tanstack/react-query";
import { createRootRoute, createRoute, createRouter, lazyRouteComponent, Outlet, redirect, RouterProvider } from "@tanstack/react-router";
import { ThemeProvider } from "next-themes";
import "@/styles/theme.css";
import { pb, currentUser, type Namespace } from "@/lib/pb";
import { readDemoDraft, takeDemoDraft } from "@/lib/demo-draft";
import { AppSidebar } from "@/components/app-sidebar";
import { SiteHeader } from "@/components/site-header";
import { ApprovalNotice } from "@/components/approval-notice";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { NotFoundPage } from "@/pages/NotFound";
import { Login } from "@/pages/Login";
import { ConfirmVerification } from "@/pages/ConfirmVerification";
import { PagesPage } from "@/pages/Pages";
import { ServicesPage } from "@/pages/Overview";
import { NamespaceOverviewPage } from "@/pages/NamespaceOverview";
import { OAuthConsent } from "@/pages/OAuthConsent";
import type { SecretKind } from "@/lib/pb";

const NewServicePage = lazyRouteComponent(() => import("@/pages/NewService"), "NewServicePage");
const NewFromTemplatePage = lazyRouteComponent(() => import("@/pages/NewFromTemplate"), "NewFromTemplatePage");
const ServicePage = lazyRouteComponent(() => import("@/pages/Service"), "ServicePage");
const ActivityPage = lazyRouteComponent(() => import("@/pages/Namespace"), "ActivityPage");
const MembersPage = lazyRouteComponent(() => import("@/pages/Namespace"), "MembersPage");
const SettingsPage = lazyRouteComponent(() => import("@/pages/Namespace"), "SettingsPage");
const AccountPage = lazyRouteComponent(() => import("@/pages/Account"), "AccountPage");
const NetworksPage = lazyRouteComponent(() => import("@/pages/Networks"), "NetworksPage");
const PagePage = lazyRouteComponent(() => import("@/pages/Page"), "PagePage");
const NewPagePage = lazyRouteComponent(() => import("@/pages/NewPage"), "NewPagePage");
const VolumePage = lazyRouteComponent(() => import("@/pages/Volume"), "VolumePage");
const ScheduleEditorPage = lazyRouteComponent(() => import("@/pages/ScheduleEditor"), "ScheduleEditorPage");
const CronJobsPage = lazyRouteComponent(() => import("@/pages/CronJobs"), "CronJobsPage");
const ScheduledJobPage = lazyRouteComponent(() => import("@/pages/CronJobs"), "ScheduledJobPage");
const StoragePage = lazyRouteComponent(() => import("@/pages/Storage"), "StoragePage");
const IntegrationsPage = lazyRouteComponent(() => import("@/pages/Integrations"), "IntegrationsPage");
const SecretsPage = lazyRouteComponent(() => import("@/pages/Secrets"), "SecretsPage");

const rootRoute = createRootRoute({ component: Outlet, notFoundComponent: NotFoundPage });
const loginRoute = createRoute({ getParentRoute: () => rootRoute, path: "/login", component: Login });
const driveCallbackRoute = createRoute({ getParentRoute: () => rootRoute, path: "/google-drive/callback", component: GoogleDriveCallback });
const githubCallbackRoute = createRoute({ getParentRoute: () => rootRoute, path: "/github/callback", component: GitHubCallback });
const githubSetupRoute = createRoute({ getParentRoute: () => rootRoute, path: "/github/setup", component: GitHubSetup });
const confirmRoute = createRoute({ getParentRoute: () => rootRoute, path: "/confirm-verification", component: ConfirmVerification });
const oauthConsentRoute = createRoute({ getParentRoute: () => rootRoute, path: "/consent/$handle", component: OAuthConsent });
const shellRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "shell",
  beforeLoad: ({ location }) => {
    if (!currentUser()) throw redirect({ to: "/login", search: { next: location.href } as any });
  },
  component: () => (
    <SidebarProvider className="console-shell">
      <AppSidebar />
      <SidebarInset>
        <SiteHeader />
        <ApprovalNotice />
        <Outlet />
      </SidebarInset>
    </SidebarProvider>
  ),
});
const personalNamespace = () => pb.collection("namespaces").getFirstListItem<Namespace>(pb.filter("personal_for = {:u}", { u: currentUser()!.id }));
// The landing page's Deploy opens /app/ with a draft in this browser. Signing in or up returns
// here too, and the new-service form opens filled in from it. An approved account takes the draft
// once. One that isn't approved yet can fill in the form but not create it, so the draft stays
// until the service is created: verifying the email and opening the console brings it back.
const indexRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/",
  beforeLoad: async () => {
    const ns = await personalNamespace();
    const draft = currentUser()?.approved ? takeDemoDraft() : readDemoDraft();
    if (draft) throw redirect({ to: "/ns/$ns/new", params: { ns: ns.slug }, state: { demoDraft: draft }, replace: true });
    throw redirect({ to: "/ns/$ns", params: { ns: ns.slug } });
  },
});
const nsRoute = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns", component: NamespaceOverviewPage });
const servicesRoute = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns/services", component: ServicesPage });
const newRoute = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns/new", component: NewServicePage });
const newFromTemplateRoute = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns/new/template", component: NewFromTemplatePage });
const activityRoute = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns/activity", component: ActivityPage });
const volumeRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/ns/$ns/storage/$volume",
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/ns/$ns/storage/$volume/files", params, search: { path: "" } });
  },
});
const volumeFilesRoute = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns/storage/$volume/files", component: VolumePage, validateSearch: (search: Record<string, unknown>) => ({ path: typeof search.path === "string" ? search.path : "" }) });
const volumeS3Route = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns/storage/$volume/s3", component: VolumePage });
const volumeSnapshotsRoute = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns/storage/$volume/snapshots", component: VolumePage });
const volumeSettingsRoute = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns/storage/$volume/settings", component: VolumePage });
const cronJobsRoute = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns/cron", component: CronJobsPage });
const cronJobNewRoute = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns/cron/new", component: ScheduleEditorPage, validateSearch: (search: Record<string, unknown>): { volume?: string } => typeof search.volume === "string" ? { volume: search.volume } : {} });
const cronJobDetailRoute = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns/cron/$job", component: ScheduledJobPage });
const cronJobEditRoute = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns/cron/$job/edit", component: ScheduleEditorPage });
const storageRoute = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns/storage", component: StoragePage });
const repositoriesRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/ns/$ns/repositories",
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/ns/$ns/storage", params });
  },
});
const volumesRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: "/ns/$ns/volumes",
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/ns/$ns/storage", params });
  },
});
const secretsRoute = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns/secrets", component: SecretsPage, validateSearch: (search: Record<string, unknown>): { kind?: SecretKind } => (search.kind === "git_https" || search.kind === "git_ssh" || search.kind === "s3" ? { kind: search.kind } : {}) });
const networksRoute = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns/networks", component: NetworksPage });
const pagesRoute = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns/pages", component: PagesPage });
const pageNewRoute = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns/pages/new", component: NewPagePage });
const pageRoute = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns/pages/$page", component: PagePage });
const pageTabRoute = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns/pages/$page/$tab", component: PagePage });
const membersRoute = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns/members", component: MembersPage });
const settingsRoute = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns/settings", component: SettingsPage });
const integrationsRoute = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns/settings/integrations", component: IntegrationsPage });
const accountRoute = createRoute({ getParentRoute: () => shellRoute, path: "/account", component: AccountPage });
const serviceRoute = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns/services/$service", component: ServicePage });
const serviceTabRoute = createRoute({ getParentRoute: () => shellRoute, path: "/ns/$ns/services/$service/$tab", component: ServicePage });

const router = createRouter({
  routeTree: rootRoute.addChildren([driveCallbackRoute, githubCallbackRoute, githubSetupRoute,
    loginRoute,
    confirmRoute,
    oauthConsentRoute,
    shellRoute.addChildren([indexRoute, nsRoute, servicesRoute, newRoute, newFromTemplateRoute, storageRoute, cronJobsRoute, cronJobNewRoute, cronJobDetailRoute, cronJobEditRoute, volumeRoute, volumeFilesRoute, volumeS3Route, volumeSnapshotsRoute, volumeSettingsRoute, repositoriesRoute, activityRoute, volumesRoute, networksRoute, pagesRoute, pageNewRoute, pageRoute, pageTabRoute, secretsRoute, membersRoute, settingsRoute, integrationsRoute, accountRoute, serviceRoute, serviceTabRoute]),
  ]),
  basepath: "/app",
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

const queryClient = createQueryClient(pb.authStore);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <RouterProvider router={router} />
          <Toaster position="bottom-right" />
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  </React.StrictMode>,
);
