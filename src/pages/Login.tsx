import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { ArrowRight, GitBranch, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { pb } from "@/lib/pb";
import { toSlug } from "@/lib/format";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const points: { icon: LucideIcon; text: string }[] = [
  { icon: GitBranch, text: "Deploy any branch or tag from a git repository" },
  { icon: ShieldCheck, text: "HTTPS on every web service" },
  { icon: KeyRound, text: "Environment variables and secrets in one place" },
];

// The faint grid behind both halves, fading out from the top.
const grid =
  "pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:radial-gradient(ellipse_80%_60%_at_50%_0%,black,transparent)]";

// The rack is the server-rendered block in index.html. The services domain is already written into it.
function LoginRack() {
  const html = document.getElementById("angel-login-rack")?.innerHTML ?? "";
  if (!html.trim()) return null;
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}

export function Login() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "signup">(() => (window.location.hash === "#signup" ? "signup" : "login"));
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [handle, setHandle] = useState("");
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
        await pb.collection("users").create({ email, password, passwordConfirm: password, handle, name: fullName });
      }
      await pb.collection("users").authWithPassword(email, password);
      navigate({ to: "/" });
    } catch (err: any) {
      const data = err?.response?.data ?? {};
      const field = Object.keys(data)[0];
      setError(field ? `${field}: ${data[field].message}` : err?.message ?? "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  function switchMode(next: "login" | "signup") {
    setMode(next);
    setError("");
    history.replaceState(null, "", next === "signup" ? "#signup" : window.location.pathname + window.location.search);
  }

  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <div className="relative hidden flex-col overflow-hidden border-r border-border bg-muted/40 p-10 lg:flex">
        <div aria-hidden className={grid} />
        <div aria-hidden className="brand-gradient glow-drift pointer-events-none absolute -bottom-48 -left-40 size-[32rem] opacity-25 blur-3xl" />
        <a href="/" className="relative flex items-center gap-2 text-[15px] font-semibold tracking-tight">
          <Logo />
          angelcloud
        </a>
        <div className="relative my-auto flex max-w-md flex-col gap-10">
          <div className="rise">
            <h1 className="text-5xl leading-[1.05]">Give it code and deploy.</h1>
            <p className="mt-4 text-lg text-muted-foreground">A repository in, a URL out.</p>
          </div>
          <div className="rise rise-2">
            <LoginRack />
          </div>
          <ul className="rise rise-3 grid gap-3 text-sm text-muted-foreground">
            {points.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <span className="inline-flex size-7 shrink-0 items-center justify-center bg-primary/10 text-primary" aria-hidden>
                  <Icon className="size-3.5" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="relative flex flex-col items-center justify-center gap-8 overflow-hidden p-6">
        <div aria-hidden className={grid + " lg:hidden"} />
        <div aria-hidden className="brand-gradient pointer-events-none absolute top-1/2 left-1/2 size-[28rem] -translate-1/2 opacity-15 blur-3xl" />
        <a href="/" className="relative flex items-center gap-2 text-[15px] font-semibold tracking-tight lg:hidden">
          <Logo />
          angelcloud
        </a>
        <div className="rise rise-1 relative flex w-full max-w-[400px] flex-col gap-5">
          <Card className="gap-6 py-8 shadow-lg">
            <div aria-hidden className="brand-gradient absolute inset-x-0 top-0 h-0.5" />
            <CardHeader className="px-8">
              <CardTitle className="text-2xl">{mode === "login" ? "Welcome back" : "Create your account"}</CardTitle>
              <CardDescription>{mode === "login" ? "Sign in to your console." : "Your handle is also your personal namespace."}</CardDescription>
            </CardHeader>
            <CardContent className="px-8">
              <form onSubmit={submit} className="flex flex-col gap-4">
                {mode === "signup" && (
                  <div className="grid gap-1.5">
                    <Label htmlFor="name">Full name</Label>
                    <Input id="name" className="h-10" autoComplete="name" placeholder="Kawaii Angel" required maxLength={255} value={name} onChange={(e) => setName(e.target.value)} />
                  </div>
                )}
                <div className="grid gap-1.5">
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" type="email" className="h-10" autoComplete="email" placeholder="angelkawaii@example.com" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                {mode === "signup" && (
                  <div className="grid gap-1.5">
                    <Label htmlFor="handle">Handle</Label>
                    <Input id="handle" className="h-10 font-mono" required maxLength={24} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={handle} onChange={(e) => setHandle(toSlug(e.target.value))} placeholder="angel" />
                  </div>
                )}
                <div className="grid gap-1.5">
                  <Label htmlFor="password">Password</Label>
                  <Input id="password" type="password" className="h-10" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
                {error && <p className="border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p>}
                <Button type="submit" size="lg" className="mt-2 h-10" disabled={busy}>
                  {busy ? <Loader2 className="animate-spin" /> : null}
                  {mode === "login" ? "Sign in" : "Create account"}
                  {!busy && <ArrowRight />}
                </Button>
              </form>
            </CardContent>
          </Card>
          <p className="text-center text-sm text-muted-foreground">
            {mode === "login" ? "New to angelcloud? " : "Already have an account? "}
            <button type="button" className="font-medium text-foreground underline-offset-4 hover:underline" onClick={() => switchMode(mode === "login" ? "signup" : "login")}>
              {mode === "login" ? "Create an account" : "Sign in"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
