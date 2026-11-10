import { useEffect, useState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { pb } from "@/lib/pb";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";

type State = "working" | "verified" | "disabled" | "invalid";

/** Opens from the link in the verification email. Signed in or not, it confirms the token. */
export function ConfirmVerification() {
  const token = new URLSearchParams(window.location.search).get("token")?.trim() ?? "";
  const [state, setState] = useState<State>(token ? "working" : "invalid");

  useEffect(() => {
    if (!token) return;
    let cancel = false;
    (async () => {
      try {
        await pb.collection("users").confirmVerification(token);
      } catch {
        if (!cancel) setState("invalid");
        return;
      }
      if (!pb.authStore.isValid) {
        if (!cancel) setState("verified");
        return;
      }
      try {
        const auth = await pb.collection("users").authRefresh();
        if (!cancel) setState(auth.record?.approved ? "verified" : "disabled");
      } catch {
        if (!cancel) setState("verified");
      }
    })();
    return () => {
      cancel = true;
    };
  }, [token]);

  const signedIn = pb.authStore.isValid;
  const title = state === "working" ? "Confirming your email" : state === "verified" ? "Email verified." : state === "disabled" ? "This account is disabled." : "This link doesn't work.";
  const detail =
    state === "working"
      ? "This takes a moment."
      : state === "verified"
        ? signedIn
          ? "You can create and deploy."
          : "Sign in to continue."
        : state === "disabled"
          ? "An administrator has to turn access back on."
          : signedIn
            ? "It may have expired. Send a new verification email from the console."
            : "It may have expired. Sign in and send a new verification email from the console.";

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="flex h-16 shrink-0 items-center border-b px-5 sm:px-8">
        <a href="/" className="flex items-center gap-2 text-base font-semibold"><Logo className="h-7 w-auto" />angelcloud</a>
      </header>
      <main className="flex flex-1 items-center justify-center px-5 py-16">
        <div className="w-full max-w-sm">
          <h1 className="text-3xl font-medium tracking-tight">{title}</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{detail}</p>
          <div className="mt-8">
            {state === "working" ? (
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            ) : (
              <Button asChild><a href={signedIn ? "/app/" : "/app/login"}>{signedIn ? "Open console" : "Sign in"}<ArrowRight className="size-4" /></a></Button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
