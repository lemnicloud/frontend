import { ArrowLeft, ArrowRight, House } from "lucide-react";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";

export function NotFoundPage() {
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="flex h-16 items-center border-b px-5 sm:px-8"><a href="/" className="flex items-center gap-2 font-semibold"><Logo className="h-7 w-auto" />angelcloud</a></header>
      <main className="flex flex-1 items-center justify-center px-5 py-16">
        <div className="w-full max-w-xl">
          <p className="font-mono text-xs uppercase tracking-widest text-primary">404 / Page not found</p>
          <div aria-hidden="true" className="my-7 border-y py-6 font-mono text-8xl font-semibold tracking-tighter text-primary/20 sm:text-9xl">404<span className="ml-3 text-brand-turquoise">_</span></div>
          <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">This route goes nowhere.</h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-muted-foreground">The page may have moved, the link may be outdated, or the address may have a typo. Let’s get you back to familiar ground.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild><a href="/app/">Open console<ArrowRight className="size-4" /></a></Button>
            <Button variant="outline" asChild><a href="/"><House className="size-4" />Homepage</a></Button>
            <Button variant="ghost" onClick={() => { if (window.history.length > 1) window.history.back(); else window.location.assign("/"); }}><ArrowLeft className="size-4" />Go back</Button>
          </div>
        </div>
      </main>
    </div>
  );
}
