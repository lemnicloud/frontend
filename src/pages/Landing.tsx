import type { LucideIcon } from "lucide-react";
import { Copy, GitBranch, Hammer, HardDrive, KeyRound, Network, Package, Rocket, Workflow } from "lucide-react";
import { Logo } from "@/components/logo";
import freebsdLogo from "@/assets/freebsd.svg";
import freebsdLogoOnDark from "@/assets/freebsd-on-dark.svg";

// The landing page around landing.html's header, hero and sizes: LandingLead renders between
// the hero and the sizes, LandingRest after them.

const steps: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: GitBranch, title: "Check out", body: "angelcloud fetches your repository over HTTPS and checks out the branch or tag you choose." },
  { icon: Hammer, title: "Build", body: "Your build script runs if you have one. If it fails, the release that's running keeps serving." },
  { icon: Rocket, title: "Roll out", body: "New copies start on the new release, and each old one stops once its replacement is healthy." },
];

const features: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: KeyRound, title: "Environment variables", body: "Set configuration and secrets in one place. Secret values can't be read back, and saving rolls out a new release." },
  { icon: Copy, title: "Scale out or up", body: "Run more copies of a service, or move it to a bigger size. Traffic is balanced across the copies." },
  { icon: HardDrive, title: "Volumes", body: "Attach a disk at a path like /srv/data. Its data outlives deploys, restarts and the service itself." },
  { icon: Network, title: "Private networks", body: "Services in a network reach each other by name, like api.backend.internal. Nothing outside can." },
  { icon: Workflow, title: "Workers", body: "Leave the port empty and a service runs in the background, with no public URL." },
  { icon: Package, title: "Ready-made apps", body: "Start a database like PostgreSQL without a repository, kept private to its network." },
];

function SectionHeading({ eyebrow, title, children }: { eyebrow: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="max-w-2xl">
      <p className="text-sm font-medium text-primary">{eyebrow}</p>
      <h2 className="mt-2 text-3xl">{title}</h2>
      {children && <p className="mt-3 text-muted-foreground">{children}</p>}
    </div>
  );
}

function IconTile({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="pixel-corners inline-flex size-9 items-center justify-center bg-primary/10 text-primary" aria-hidden>
      <Icon className="size-4.5" />
    </span>
  );
}

export function LandingLead() {
  return (
    <>
      <section id="deploy" className="scroll-mt-14 border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <SectionHeading eyebrow="How it works" title="From a repository to a running service">
            Deploy from the console. Every release is a commit you can see, and the service stays up while it rolls out.
          </SectionHeading>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {steps.map((s) => (
              <article key={s.title} className="pixel-corners border border-border bg-background p-6">
                <IconTile icon={s.icon} />
                <h3 className="mt-5 text-base">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="features" className="scroll-mt-14 border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <SectionHeading eyebrow="Features" title="Everything a service needs" />
          <div className="mt-10 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <article key={f.title}>
                <IconTile icon={f.icon} />
                <h3 className="mt-4 text-base">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="freebsd" className="scroll-mt-14 border-b border-border bg-muted/40">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-20 md:grid-cols-[minmax(0,1fr)_auto]">
          <div className="max-w-2xl">
            <SectionHeading eyebrow="Built on FreeBSD" title="A jail for every service">
              FreeBSD is an operating system made for servers. angelcloud runs each service in its own jail: its own files, its own network address, and limits on how much CPU, memory and disk it can use.
            </SectionHeading>
            <p className="mt-3 text-muted-foreground">
              Your code is read-only inside the jail. A service writes only to the volumes you attach.
            </p>
          </div>
          <a href="https://www.freebsd.org/" aria-label="FreeBSD" className="inline-flex shrink-0 justify-self-start md:justify-self-end">
            <img src={freebsdLogo} alt="" className="h-14 w-auto sm:h-16 dark:hidden" />
            <img src={freebsdLogoOnDark} alt="" className="hidden h-14 w-auto sm:h-16 dark:block" />
          </a>
        </div>
      </section>
    </>
  );
}

export function LandingRest() {
  return (
    <>
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <div className="pixel-corners relative overflow-hidden border border-border bg-background px-8 py-12 sm:px-12">
            <div aria-hidden className="brand-gradient pointer-events-none absolute -right-24 -bottom-24 size-72 opacity-15 blur-3xl" />
            <div className="relative flex flex-col gap-8 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-5">
                <Logo className="hidden h-12 w-auto sm:block" />
                <div>
                  <h2 className="text-3xl">Deploy your first service</h2>
                  <p className="mt-2 text-muted-foreground">Create an account, point it at a repository, and deploy.</p>
                </div>
              </div>
              <a
                className="pixel-corners inline-flex h-10 shrink-0 items-center justify-center bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85"
                href="/app/login#signup"
              >
                Get started
              </a>
            </div>
          </div>
        </div>
      </section>

      <footer>
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <a href="/" className="flex items-center gap-2 font-semibold text-foreground">
            <Logo className="h-4 w-auto" />
            angelcloud
          </a>
          <nav className="flex items-center gap-6" aria-label="Footer">
            <a className="transition-colors hover:text-foreground" href="/app">Sign in</a>
            <a className="transition-colors hover:text-foreground" href="/app/login#signup">Sign up</a>
            <a className="transition-colors hover:text-foreground" href="https://www.freebsd.org/">FreeBSD</a>
          </nav>
        </div>
      </footer>
    </>
  );
}
