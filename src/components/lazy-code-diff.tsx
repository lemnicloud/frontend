import { lazy, Suspense } from "react";
import type { CodeDiffProps } from "@/components/code-diff";

const CodeDiff = lazy(() => import("@/components/code-diff"));

export function LazyCodeDiff(props: CodeDiffProps) {
  return (
    <Suspense fallback={<div className="flex h-[60vh] items-center justify-center text-sm text-muted-foreground">Loading comparison…</div>}>
      <CodeDiff {...props} />
    </Suspense>
  );
}
