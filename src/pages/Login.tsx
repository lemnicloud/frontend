import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, GitBranch, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { pb } from "@/lib/pb";
import { toSlug } from "@/lib/format";
import { CloudSky } from "@/components/cloud-sky";
import { Logo } from "@/components/logo";
import { PixelScene } from "@/components/pixel-scene";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const points: { icon: LucideIcon; text: string }[] = [
  { icon: GitBranch, text: "Deploy any branch or tag from a git repository" },
  { icon: ShieldCheck, text: "HTTPS on every web service" },
  { icon: KeyRound, text: "Environment variables and secrets in one place" },
];

export function Login() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "signup">(() => (window.location.hash === "#signup" || new URLSearchParams(window.location.search).get("code") ? "signup" : "login"));
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  // The mascot shuts its eyes while a password is typed (and peeks if it's shown), shakes its head
  // when signing in fails, and squints happily for a moment when it works.
  const [shakes, setShakes] = useState(0);
  const [welcomed, setWelcomed] = useState(false);
  const eyes = welcomed ? "happy" : passwordFocused && !showPassword ? "shut" : undefined;
  const [handle, setHandle] = useState("");
  const [code, setCode] = useState(() => (new URLSearchParams(window.location.search).get("code") ?? "").trim());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (mode === "signup") {
        const fullName = name.trim();
        if (!fullName) {
          setError("Enter your full name.");
          return;
        }
        const body: Record<string, string> = { email, password, passwordConfirm: password, handle, name: fullName };
        const entered = code.trim();
        if (entered) body.pending_code = entered;
        await pb.collection("users").create(body);
      }
      await pb.collection("users").authWithPassword(email, password);
      setWelcomed(true);
      await new Promise((done) => setTimeout(done, 450));
      navigate({ to: "/" });
    } catch (err: any) {
      const data = err?.response?.data ?? {};
      const field = Object.keys(data)[0];
      setError(field ? `${field}: ${data[field].message}` : err?.message ?? "Something went wrong.");
      setShakes((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }

  function switchMode(next: "login" | "signup") {
    setMode(next);
    setShowPassword(false);
    setError("");
    history.replaceState(null, "", next === "signup" ? "#signup" : window.location.pathname + window.location.search);
  }

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b px-5 sm:px-8">
        <a href="/" className="flex items-center gap-2 text-base font-semibold"><Logo className="h-7 w-auto" />angelcloud</a>
        <a href="/" className="inline-flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5" />Back to website</a>
      </header>
      <main className="grid flex-1 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <section className="relative hidden flex-col justify-center overflow-hidden border-r px-10 py-12 lg:flex xl:px-16">
          <CloudSky />
          <div className="relative z-10 flex w-full max-w-xl flex-col gap-10 self-center">
            <div><h1 className="text-5xl font-medium leading-[1.06] tracking-tight xl:text-6xl"><span className="freebsd-wordmark">FreeBSD</span> platform<br /><span className="text-primary">for your apps.</span></h1><p className="mt-5 max-w-md text-lg leading-relaxed text-muted-foreground">Apps, workers, and databases. One console to deploy your code and keep it running.</p></div>
            <div className="border bg-background p-5">
              <div className="mb-4 flex items-center justify-between gap-3 border-b pb-3"><span className="font-mono text-xs">your-project</span><span className="text-xs text-muted-foreground">Deployment example</span></div>
              <PixelScene cells={["web", "api", "worker", "db"]} caption="main → production" eyes={eyes} shake={shakes} />
            </div>
            <ul className="grid gap-4">{points.map(({ icon: Icon, text }) => <li key={text} className="flex items-center gap-3 text-sm text-muted-foreground"><Icon className="size-4 shrink-0 text-primary" />{text}</li>)}</ul>
          </div>
        </section>
        <section className="flex min-w-0 flex-col items-center justify-center bg-background px-5 py-12 sm:px-8">
          <div className="w-full max-w-sm">
            <div className="mb-8 flex border bg-muted/30 p-1" aria-label="Account access">
              <button type="button" aria-pressed={mode === "login"} disabled={busy} className={`flex-1 px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50 ${mode === "login" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`} onClick={() => switchMode("login")}>Sign in</button>
              <button type="button" aria-pressed={mode === "signup"} disabled={busy} className={`flex-1 px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50 ${mode === "signup" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`} onClick={() => switchMode("signup")}>Create account</button>
            </div>
            <div className="mb-7"><h2 className="text-3xl font-medium tracking-tight">{mode === "login" ? "Welcome back." : "Make yourself at home."}</h2><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{mode === "login" ? "Sign in to your console. Your projects are waiting." : "Create your account and a personal namespace. We'll email you a link to turn on creating and deploying."}</p></div>
            <form onSubmit={submit}>
              <fieldset disabled={busy} className="flex min-w-0 flex-col gap-5 disabled:opacity-70">
                {mode === "signup" && <div className="grid gap-2"><Label htmlFor="name">Full name</Label><Input id="name" className="h-11" autoComplete="name" placeholder="Your name" required maxLength={255} value={name} onChange={(e) => setName(e.target.value)} /></div>}
                <div className="grid gap-2"><Label htmlFor="email">Email address</Label><Input id="email" type="email" className="h-11" autoComplete="email" placeholder="you@example.com" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
                {mode === "signup" && <div className="grid gap-2"><Label htmlFor="handle">Handle</Label><div className="relative"><span className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-muted-foreground">@</span><Input id="handle" className="h-11 pl-8 font-mono" required maxLength={24} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={handle} onChange={(e) => setHandle(toSlug(e.target.value))} placeholder="your-handle" aria-describedby="handle-help" /></div><p id="handle-help" className="text-xs leading-relaxed text-muted-foreground">Your personal namespace. Up to 24 lowercase letters, digits, and dashes.</p></div>}
                {mode === "signup" && <div className="grid gap-2"><Label htmlFor="code">Gift card</Label><Input id="code" className="h-11 font-mono" maxLength={32} autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Optional" /></div>}
                <div className="grid gap-2"><Label htmlFor="password">Password</Label><div className="relative"><Input id="password" type={showPassword ? "text" : "password"} className="h-11 pr-12" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} onFocus={() => setPasswordFocused(true)} onBlur={() => setPasswordFocused(false)} aria-describedby={mode === "signup" ? "password-help" : undefined} /><Button type="button" variant="ghost" size="icon" className="absolute right-1 top-1.5 size-8" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</Button></div>{mode === "signup" && <p id="password-help" className="text-xs text-muted-foreground">Use at least 8 characters.</p>}</div>
                {error && <p role="alert" className="border border-destructive/30 bg-destructive/5 px-3 py-3 text-sm text-destructive">{error}</p>}
                <Button type="submit" size="lg" className="mt-1 h-11 w-full" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : null}{mode === "login" ? "Sign in to console" : "Create account"}{!busy && <ArrowRight className="size-4" />}</Button>
              </fieldset>
            </form>
            <p className="mt-6 text-center text-sm text-muted-foreground">{mode === "login" ? "Starting something new? " : "Already part of angelcloud? "}<button type="button" disabled={busy} className="font-medium text-foreground underline-offset-4 hover:underline" onClick={() => switchMode(mode === "login" ? "signup" : "login")}>{mode === "login" ? "Create an account" : "Sign in"}</button></p>
          </div>
        </section>
      </main>
    </div>
  );
}
