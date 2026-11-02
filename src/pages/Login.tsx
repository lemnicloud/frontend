import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { pb } from "@/lib/pb";
import { toSlug } from "@/lib/format";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

// The rack is the server-rendered block in index.html. The services domain is already written into it.
function LoginRack() {
  const html = document.getElementById("angel-login-rack")?.innerHTML ?? "";
  if (!html.trim()) return null;
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}

export function Login() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "signup">(() => (window.location.hash === "#signup" ? "signup" : "login"));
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
        await pb.collection("users").create({ email, password, passwordConfirm: password, handle });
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

  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <div className="relative hidden flex-col overflow-hidden border-r border-border bg-muted/40 p-10 lg:flex">
        <div aria-hidden className="brand-gradient glow-drift pointer-events-none absolute -bottom-40 -left-32 size-96 opacity-15 blur-3xl" />
        <a href="/" className="relative flex items-center gap-2 text-[15px] font-semibold tracking-tight">
          <Logo />
          angelcloud
        </a>
        <div className="relative my-auto flex max-w-md flex-col gap-10">
          <div className="rise">
            <h1 className="text-4xl leading-tight">Give it code and deploy.</h1>
            <p className="mt-4 text-muted-foreground">A repository in, a URL out.</p>
          </div>
          <div className="rise rise-2">
            <LoginRack />
          </div>
        </div>
      </div>
      <div className="flex flex-col items-center justify-center gap-8 p-6">
        <a href="/" className="flex items-center gap-2 text-[15px] font-semibold tracking-tight lg:hidden">
          <Logo />
          angelcloud
        </a>
        <Card className="rise rise-1 w-full max-w-sm">
          <CardHeader>
            <CardTitle className="text-xl">{mode === "login" ? "Welcome back" : "Create your account"}</CardTitle>
            <CardDescription>{mode === "login" ? "Sign in to your console." : "Your handle is also your personal namespace."}</CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs value={mode} onValueChange={(v) => setMode(v as "login" | "signup")} className="mb-4">
              <TabsList className="w-full">
                <TabsTrigger value="login">Sign in</TabsTrigger>
                <TabsTrigger value="signup">Sign up</TabsTrigger>
              </TabsList>
            </Tabs>
            <form onSubmit={submit} className="flex flex-col gap-4">
              <div className="grid gap-1.5">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              {mode === "signup" && (
                <div className="grid gap-1.5">
                  <Label htmlFor="handle">Handle</Label>
                  <Input id="handle" className="font-mono" required maxLength={24} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={handle} onChange={(e) => setHandle(toSlug(e.target.value))} placeholder="angel" />
                </div>
              )}
              <div className="grid gap-1.5">
                <Label htmlFor="password">Password</Label>
                <Input id="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
              {error && <p className="pixel-corners border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p>}
              <Button type="submit" size="lg" disabled={busy}>
                {busy && <Loader2 className="animate-spin" />}
                {mode === "login" ? "Sign in" : "Create account"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
