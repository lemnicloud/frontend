import { lazy, Suspense } from "react";
import type { CodeEditorProps } from "@/components/code-editor";

const CodeEditor = lazy(() => import("@/components/code-editor"));

/** CodeMirror and its language catalog stay out of the initial console chunk. */
export function LazyCodeEditor(props: CodeEditorProps) {
  return (
    <Suspense fallback={<div className="flex h-80 items-center justify-center border border-input bg-muted/30 text-sm text-muted-foreground">Loading editor…</div>}>
      <CodeEditor {...props} />
    </Suspense>
  );
}
