import { useEffect, useRef, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { useTheme } from "next-themes";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Loader2 } from "lucide-react";
import { pb } from "@/lib/pb";
import { captchaHeader, captchaSiteKey, solveCaptcha } from "@/lib/turnstile";
import { toSlug } from "@/lib/format";
import { Logo } from "@/components/logo";
import { HeavenSky } from "@/components/heaven-sky";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

// The console login: a calm heaven, full screen. The landing page's sky, still rays and cloud
// sea behind a plain, centred form. The clouds drift very slowly; nothing else moves. Signing in
// fades the form out as the console opens.

export function loginRedirectHref(next: string | null, origin: string, basepath: string) {
  if (!next || !/^\/(?![\/\\])/.test(next)) return;

  const { pathname, search, hash } = new URL(origin + next);
  const path = pathname === basepath || pathname.startsWith(`${basepath}/`) ? pathname : basepath + pathname;
  return path + search + hash;
}

export function Login() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">(() => (window.location.hash === "#signup" || new URLSearchParams(window.location.search).get("code") ? "signup" : "login"));
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [welcomed, setWelcomed] = useState(false);
  const [handle, setHandle] = useState("");
  const [code, setCode] = useState(() => (new URLSearchParams(window.location.search).get("code") ?? "").trim());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { resolvedTheme } = useTheme();
  const [siteKey, setSiteKey] = useState("");
  const captchaBox = useRef<HTMLDivElement>(null);
  const ready = useRef<{ action: string; at: number; token: Promise<string> } | null>(null);

  useEffect(() => {
    let live = true;
    void captchaSiteKey().then((key) => live && setSiteKey(key));
    return () => {
      live = false;
    };
  }, []);

  // A token for this form, or "" when the captcha is off. Each one is good for a single request.
  function captcha(action: string) {
    if (!siteKey || !captchaBox.current) return Promise.resolve("");
    return solveCaptcha(captchaBox.current, siteKey, action, resolvedTheme === "dark" ? "dark" : "light");
  }

  // Run the form's check while the visitor types, so the button doesn't wait on it.
  function prepare(action: string) {
    if (!siteKey) return;
    const token = captcha(action);
    token.catch(() => {});
    ready.current = { action, at: Date.now(), token };
  }

  // Tokens last five minutes; an older or unused one is replaced.
  function take(action: string) {
    const prepared = ready.current;
    ready.current = null;
    if (prepared?.action === action && Date.now() - prepared.at < 240_000) return prepared.token;
    return captcha(action);
  }

  useEffect(() => {
    prepare(mode === "login" ? "login" : "signup");
  }, [siteKey, mode]);

  const withToken = (token: string) => (token ? { headers: { [captchaHeader]: token } } : undefined);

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
        await pb.collection("users").create(body, withToken(await take("signup")));
      }
      await pb.collection("users").authWithPassword(email, password, withToken(await take("login")));
      setWelcomed(true);
      await new Promise((done) => setTimeout(done, 450));
      const { origin, search } = window.location;
      const href = loginRedirectHref(new URLSearchParams(search).get("next"), origin, router.basepath);
      if (href) router.navigate({ href, replace: true });
      else router.navigate({ to: "/", replace: true });
    } catch (err: any) {
      const data = err?.response?.data ?? {};
      const field = Object.keys(data)[0];
      setError(field ? `${field}: ${data[field].message}` : err?.message ?? "Something went wrong.");
      prepare(mode === "login" ? "login" : "signup");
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
    <div className="heaven-sky calm-sky relative isolate flex min-h-svh flex-col overflow-x-clip">
      <div className="heaven-rays pointer-events-none absolute inset-0 -z-10" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true"><HeavenSky /></div>

      <header className="relative flex h-16 shrink-0 items-center justify-between gap-4 px-5 sm:px-8">
        <a href="/" className="flex items-center gap-2 text-base font-semibold"><Logo halo={false} className="h-5 w-auto" />angelbase</a>
        <a href="/" className="inline-flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5" />Back to website</a>
      </header>

      <main className="relative flex flex-1 flex-col items-center justify-center px-5 py-12 sm:px-8">
        <div className="relative w-full max-w-sm">
          <div className={cn("calm-card relative border bg-card p-6 text-card-foreground shadow-sm transition-opacity duration-300 sm:p-8", welcomed && "opacity-0")}>
            {/*<div className="mb-7 flex border bg-muted/30 p-1" aria-label="Account access">
              <button type="button" aria-pressed={mode === "login"} disabled={busy} className={`flex-1 px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50 ${mode === "login" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`} onClick={() => switchMode("login")}>Sign in</button>
              <button type="button" aria-pressed={mode === "signup"} disabled={busy} className={`flex-1 px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50 ${mode === "signup" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`} onClick={() => switchMode("signup")}>Create account</button>
            </div>*/}
            <div className="mb-7"><h1 className="text-2xl font-medium tracking-tight">{mode === "login" ? "Welcome back!" : "Welcome!"}</h1><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{mode === "login" ? "Sign in to your console." : "Create your account and a personal namespace."}</p></div>
            <form onSubmit={submit}>
              <fieldset disabled={busy} className="flex min-w-0 flex-col gap-5 disabled:opacity-70">
                {mode === "signup" && <div className="grid gap-2"><Label htmlFor="name">Full name</Label><Input id="name" className="h-11" autoComplete="name" placeholder="Your name" required maxLength={255} value={name} onChange={(e) => setName(e.target.value)} /></div>}
                <div className="grid gap-2"><Label htmlFor="email">Email address</Label><Input id="email" type="email" className="h-11" autoComplete="email" placeholder="you@example.com" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
                {mode === "signup" && <div className="grid gap-2"><Label htmlFor="handle">Handle</Label><div className="relative"><span className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-muted-foreground">@</span><Input id="handle" className="h-11 pl-8 font-mono" required maxLength={24} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={handle} onChange={(e) => setHandle(toSlug(e.target.value))} placeholder="your-handle" aria-describedby="handle-help" /></div><p id="handle-help" className="text-xs leading-relaxed text-muted-foreground">Your personal namespace. Up to 24 lowercase letters, digits, and dashes.</p></div>}
                {mode === "signup" && <div className="grid gap-2"><Label htmlFor="code">Redeem code</Label><Input id="code" className="h-11 font-mono" maxLength={32} autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Optional" /></div>}
                <div className="grid gap-2"><Label htmlFor="password">Password</Label><div className="relative"><Input id="password" type={showPassword ? "text" : "password"} className="h-11 pr-12" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby={mode === "signup" ? "password-help" : undefined} /><Button type="button" variant="ghost" size="icon" className="absolute right-1 top-1.5 size-8" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</Button></div>{mode === "signup" && <p id="password-help" className="text-xs text-muted-foreground">Use at least 8 characters.</p>}</div>
                <div ref={captchaBox} className="-mt-5 empty:hidden [&>*]:mt-5" />
                {error && <p role="alert" className="border border-destructive/30 bg-destructive/5 px-3 py-3 text-sm text-destructive">{error}</p>}
                <Button type="submit" size="lg" className="mt-1 h-11 w-full" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : null}{mode === "login" ? "Sign in to console" : "Create account"}{!busy && <ArrowRight className="size-4" />}</Button>
              </fieldset>
            </form>
            <p className="mt-6 text-center text-sm text-muted-foreground">{mode === "login" ? "Starting something new? " : "Already part of angelbase? "}<button type="button" disabled={busy} className="font-medium text-foreground underline-offset-4 hover:underline" onClick={() => switchMode(mode === "login" ? "signup" : "login")}>{mode === "login" ? "Create an account" : "Sign in"}</button></p>
          </div>
          {mode === "signup" && <p className="mt-4 text-center text-xs leading-relaxed text-muted-foreground">By creating an account, you agree to the <a href="/tos" className="text-foreground underline-offset-4 hover:underline">Terms of Service</a> and <a href="/privacy" className="text-foreground underline-offset-4 hover:underline">Privacy Policy</a>.</p>}
          <p className="sr-only" role="status" aria-live="polite">{welcomed ? "Signed in. Opening your console." : ""}</p>
        </div>
      </main>

      <footer className="relative flex shrink-0 items-center justify-center gap-5 px-5 pb-6 text-xs text-muted-foreground">
        <a href="/privacy" className="hover:text-foreground">Privacy</a>
        <a href="/tos" className="hover:text-foreground">Terms</a>
      </footer>
    </div>
  );
}
