import { Button } from "@/components/ui/button";
import freebsdLogo from "@/assets/freebsd.svg";
import freebsdLogoOnDark from "@/assets/freebsd-on-dark.svg";

const ready: { title: string; body: string }[] = [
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
];

export function LandingLead() {
  return (
    <>
        <section id="deploy" className="scroll-mt-14 border-b border-border">
          <div className="mx-auto max-w-5xl px-6 py-16">
            <h2 className="text-2xl">How a deploy works</h2>
            <p className="mt-3 max-w-2xl text-muted-foreground">
              You deploy from the console. angelcloud fetches the repository over https and checks out the branch or tag you name. New cells start on that release. An old cell stops after its replacement is healthy. A service with a disk stops the old cell first, so there is a short gap.
            </p>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              <article className="pixel-corners border border-border p-5">
                <h3 className="text-base">Checkout</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  A git repo. It checks out the branch or tag you name.
                </p>
              </article>
              <article className="pixel-corners border border-border p-5">
                <h3 className="text-base">Build</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  Optional. It runs after checkout. If it fails, the current release stays up.
                </p>
              </article>
              <article className="pixel-corners border border-border p-5">
                <h3 className="text-base">Start</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  Runs as written, for example <span className="font-mono text-foreground">node server.js</span>. A port makes it a web service.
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
                <article key={item.title} className="pixel-corners border border-border p-5">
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
        <section>
          <div className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-16 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-2xl">Run it on FreeBSD.</h2>
              <p className="mt-2 text-muted-foreground">Create an account, point it at a repository, and deploy.</p>
            </div>
            <Button size="lg" asChild>
              <a href="/app/login#signup">Sign up</a>
            </Button>
          </div>
        </section>
    </>
  );
}
