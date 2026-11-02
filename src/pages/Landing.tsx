import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import freebsdLogo from "@/assets/freebsd.svg";
import freebsdLogoOnDark from "@/assets/freebsd-on-dark.svg";

const ready: { title: string; body: ReactNode }[] = [
  {
    title: "Environment variables",
    body: "Configuration is a set of variables the app reads when it starts. Mark one as a secret and the console shows a mask. Its value cannot be read back. Saving the set rolls out a new release of the same commit.",
  },
  {
    title: "Workers",
    body: "Leave the port empty and the service is a worker. It keeps running, and it has no public URL.",
  },
  {
    title: "More copies, or a larger size",
    body: "Each running copy is a cell. Add cells, or move the service to a larger size. The old copies stay up until the new ones are healthy.",
  },
  {
    title: "Disks",
    body: "A volume is a disk you attach at a path such as /srv/data. The service can write there. The disk outlives the service, and a service with a disk runs as one cell. Replacing that cell stops the old one first, so there is a short gap.",
  },
  {
    title: "Private networks",
    body: "Services reach each other only on a private network you create. They use a name such as api.backend.internal. Names from outside that network do not resolve.",
  },
  {
    title: "Ready-made apps",
    body: "Some runtimes are applications, such as PostgreSQL. They have no git repository. A private one is reachable only from its network, and its data lives on a disk.",
  },
  {
    title: "Your namespace",
    body: (
      <>
        Signing up creates a namespace for your services. A web service's public name joins the service and the namespace, as in <span className="whitespace-nowrap font-mono">my-app--ada</span>.
      </>
    ),
  },
  {
    title: "Already running stays up",
    body: "A deploy needs the console. A service that is already running keeps serving if the console is down.",
  },
];

const later = [
  {
    title: "A domain you own",
    body: "A web service is reached on the platform's domain. Attaching your own domain comes later.",
  },
  {
    title: "Git push and a command line",
    body: "You deploy from the console today. A push webhook and a command line come later. A private repository can already use an access token in its https address.",
  },
  {
    title: "Logs and charts",
    body: "Searching logs, a live tail, and usage charts come later.",
  },
  {
    title: "More than one machine",
    body: "A service runs on one machine, and so does any disk attached to it. Spreading a service across machines comes later.",
  },
  {
    title: "Wake on the first request",
    body: "A stopped service stays stopped until you start it. Waking it when traffic arrives comes later.",
  },
  {
    title: "Scheduled jobs",
    body: "A service that starts on a schedule, then exits when the job is done, comes later.",
  },
  {
    title: "Managing members",
    body: "Adding and removing people in a namespace comes later.",
  },
];

export function LandingLead() {
  return (
    <>
      <header className="sticky top-0 z-10 border-b border-border bg-background">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-6 px-6">
          <a href="/" className="flex items-center gap-2 font-mono text-sm font-semibold">
            <span className="brand-gradient inline-block size-5" aria-hidden />
            angelcloud
          </a>
          <nav className="hidden items-center gap-4 text-sm text-muted-foreground sm:flex" aria-label="Page">
            <a className="hover:text-foreground" href="#deploy">Deploy</a>
            <a className="hover:text-foreground" href="#freebsd">FreeBSD</a>
            <a className="hover:text-foreground" href="#sizes">Sizes</a>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Button variant="ghost" asChild>
              <a href="/app/login">Sign in</a>
            </Button>
            <Button asChild>
              <a href="/app/login#signup">Sign up</a>
            </Button>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden border-b border-white/10 bg-zinc-950 text-white">
          <div className="brand-gradient pointer-events-none absolute -top-1/3 -right-1/4 size-[60%] opacity-30 blur-3xl" aria-hidden />
          <div className="relative mx-auto max-w-5xl px-6 py-20 sm:py-28">
            <p className="font-mono text-xs tracking-wide text-zinc-400">FreeBSD hosting</p>
            <h1 className="mt-3 max-w-2xl text-4xl leading-tight sm:text-5xl">Run your app on FreeBSD.</h1>
            <p className="mt-5 max-w-xl text-lg text-zinc-300">Give it code and deploy.</p>
            <p className="mt-6 font-mono text-sm text-zinc-400">https://my-app--ada.example</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button size="lg" asChild>
                <a href="/app/login#signup">Sign up</a>
              </Button>
              <Button size="lg" variant="outline" className="border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white" asChild>
                <a href="#deploy">How a deploy works</a>
              </Button>
            </div>
          </div>
        </section>

        <section id="deploy" className="scroll-mt-14 border-b border-border">
          <div className="mx-auto max-w-5xl px-6 py-16">
            <h2 className="text-2xl">How a deploy works</h2>
            <p className="mt-3 max-w-2xl text-muted-foreground">
              You deploy from the console. angelcloud fetches the repository over https and checks out the branch, tag, or commit you name. New cells start on that release. An old cell stops after its replacement is healthy. A service with a disk stops the old cell first, so there is a short gap.
            </p>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              <article className="border border-border p-5">
                <h3 className="text-base">Checkout</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  The address has to be https. A private repository can put an access token in that address. The console shows the host and the path, and hides the token.
                </p>
              </article>
              <article className="border border-border p-5">
                <h3 className="text-base">Build, when you set one</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  An optional build command runs after the checkout, in the working directory, with the service's variables. The first failing command fails the deploy, and the current release keeps running.
                </p>
              </article>
              <article className="border border-border p-5">
                <h3 className="text-base">The start command</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  The command runs exactly as you write it, for example <span className="font-mono text-foreground">node server.js</span>. The runtime is what is already installed, such as Node.js, or a minimal FreeBSD system when the repository already contains the program. A port makes the service a web service.
                </p>
              </article>
            </div>
          </div>
        </section>

        <section id="freebsd" className="scroll-mt-14 border-b border-border bg-muted/40">
          <div className="mx-auto flex max-w-5xl flex-col gap-10 px-6 py-16 md:flex-row md:items-center md:justify-between">
            <div className="max-w-2xl">
              <h2 className="text-2xl">Hosted on FreeBSD</h2>
              <p className="mt-3 text-muted-foreground">
                FreeBSD is an operating system built for servers. angelcloud runs every service on it. Each service gets its own jail, which is FreeBSD's way of keeping one program apart from the others on the same machine.
              </p>
              <p className="mt-3 text-muted-foreground">
                The jail has its own files and its own network address. The copy of your repository is read-only. The service writes only to disks you attach.
              </p>
            </div>
            <a href="https://www.freebsd.org/" aria-label="FreeBSD" className="inline-flex shrink-0">
              <img src={freebsdLogo} alt="" className="h-16 w-auto sm:h-20 dark:hidden" />
              <img src={freebsdLogoOnDark} alt="" className="hidden h-16 w-auto sm:h-20 dark:block" />
            </a>
          </div>
        </section>

        <section className="border-b border-border">
          <div className="mx-auto max-w-5xl px-6 py-16">
            <h2 className="text-2xl">What you can do</h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              {ready.map((item) => (
                <article key={item.title} className="border border-border p-5">
                  <h3 className="text-base">{item.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{item.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
    </>
  );
}

export function LandingRest() {
  return (
    <>
        <section id="later" className="scroll-mt-14 border-b border-border">
          <div className="mx-auto max-w-5xl px-6 py-16">
            <h2 className="text-2xl">Not ready yet</h2>
            <p className="mt-3 max-w-2xl text-muted-foreground">
              These are part of the plan. The label means they are not available yet.
            </p>
            <ul className="mt-8 border-t border-border">
              {later.map((item) => (
                <li key={item.title} className="border-b border-border py-4">
                  <div className="flex items-baseline justify-between gap-4">
                    <h3 className="text-base">{item.title}</h3>
                    <span className="shrink-0 font-mono text-xs text-muted-foreground">Not ready</span>
                  </div>
                  <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{item.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="bg-zinc-950 text-white">
          <div className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-16 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-2xl">Run it on FreeBSD.</h2>
              <p className="mt-2 text-zinc-400">Create an account, point it at a repository, and deploy.</p>
            </div>
            <Button size="lg" asChild>
              <a href="/app/login#signup">Sign up</a>
            </Button>
          </div>
        </section>
    </>
  );
}
