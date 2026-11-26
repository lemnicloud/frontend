import { useEffect, useMemo, useRef, useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { EditorView, type ViewUpdate } from "@codemirror/view";
import { useTheme } from "next-themes";
import { GitCompareArrows, Maximize2, Minimize2, Rocket, Save } from "lucide-react";
import { useCodeLanguage } from "@/components/code-language";
import { codeTheme } from "@/components/code-theme";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface CodeEditorProps {
  id: string;
  label: string;
  filename: string;
  value: string;
  onChange: (value: string) => void;
  height?: string;
  maxBytes?: number;
  allowFullscreen?: boolean;
  dirty?: boolean;
  valid?: boolean;
  saving?: boolean;
  onSave?: () => void;
  onDeploy?: () => void;
  onDiff?: () => void;
  diffDisabled?: boolean;
}

/** A controlled single-file editor. Language packages are loaded only after the filename
 * identifies one, keeping the service forms lighter than an eager all-language bundle. */
export default function CodeEditor({ id, label, filename, value, onChange, height = "24rem", maxBytes = 512000, allowFullscreen = true, dirty, valid = true, saving, onSave, onDeploy, onDiff, diffDisabled }: CodeEditorProps) {
  const { resolvedTheme } = useTheme();
  const language = useCodeLanguage(filename);
  const dark = resolvedTheme === "dark";
  const theme = useMemo(() => codeTheme(dark), [dark]);
  const [fullscreen, setFullscreen] = useState(false);
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const bytes = useMemo(() => new TextEncoder().encode(value).length, [value]);
  const actions = useRef({ onSave, onDeploy, dirty, valid, saving });
  actions.current = { onSave, onDeploy, dirty, valid, saving };

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      const editor = document.getElementById(id);
      if (event.key === "F11" && allowFullscreen && (fullscreen || !!editor?.contains(document.activeElement))) {
        event.preventDefault();
        setFullscreen((open) => !open);
      } else if (event.key === "Escape" && fullscreen) {
        setFullscreen(false);
      }
    };
    window.addEventListener("keydown", keydown);
    if (fullscreen) document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", keydown);
      if (fullscreen) document.body.style.overflow = "";
    };
  }, [fullscreen, id, allowFullscreen]);

  const updateCursor = (update: ViewUpdate) => {
    if (!update.selectionSet && !update.docChanged) return;
    const head = update.state.selection.main.head;
    const line = update.state.doc.lineAt(head);
    setCursor({ line: line.number, column: head - line.from + 1 });
  };

  const extensions = useMemo(
    () => [
      EditorView.contentAttributes.of({ "aria-label": label }),
      EditorView.domEventHandlers({
        keydown: (event) => {
          const modifier = event.metaKey || event.ctrlKey;
          if (modifier && event.key.toLowerCase() === "s" && actions.current.onSave) {
            event.preventDefault();
            if (actions.current.dirty && actions.current.valid && !actions.current.saving) actions.current.onSave();
            return true;
          }
          if (modifier && event.key === "Enter" && actions.current.onDeploy) {
            event.preventDefault();
            if (actions.current.valid && !actions.current.saving) actions.current.onDeploy();
            return true;
          }
          return false;
        },
      }),
      ...(language.extension ? [language.extension] : []),
    ],
    [label, language.extension],
  );

  return (
    <div id={id} className={cn("code-editor", fullscreen && "fixed inset-0 z-[100] flex flex-col bg-background")}>
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-input bg-muted/40 px-2">
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">{filename || "Untitled"}</span>
        {dirty && <span className="text-xs text-warning">Unsaved</span>}
        {onDiff && <Button type="button" variant="ghost" size="icon-sm" title="Compare with deployed release" aria-label="Compare with deployed release" disabled={diffDisabled} onClick={onDiff}><GitCompareArrows /></Button>}
        {fullscreen && onSave && <Button type="button" variant="outline" size="sm" disabled={!dirty || !valid || saving} onClick={onSave}><Save /> Save</Button>}
        {fullscreen && onDeploy && <Button type="button" size="sm" disabled={!valid || saving} onClick={onDeploy}><Rocket /> Save & deploy</Button>}
        {allowFullscreen && <Button type="button" variant="ghost" size="icon-sm" title={fullscreen ? "Exit fullscreen (F11)" : "Fullscreen (F11)"} aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"} onClick={() => setFullscreen((open) => !open)}>
          {fullscreen ? <Minimize2 /> : <Maximize2 />}
        </Button>}
      </div>
      <CodeMirror
        value={value}
        height={fullscreen ? "calc(100vh - 4.5rem)" : height}
        theme={theme}
        extensions={extensions}
        onChange={onChange}
        onUpdate={updateCursor}
        basicSetup={{
          lineNumbers: true,
          highlightActiveLineGutter: true,
          foldGutter: false,
          allowMultipleSelections: true,
          indentOnInput: true,
          bracketMatching: true,
          closeBrackets: true,
          autocompletion: true,
          rectangularSelection: true,
          highlightActiveLine: true,
          highlightSelectionMatches: true,
          searchKeymap: true,
          foldKeymap: true,
          completionKeymap: true,
          lintKeymap: true,
        }}
      />
      <div className="flex shrink-0 items-center justify-between gap-4 border-t border-input bg-muted/40 px-3 py-1.5 font-mono text-[11px] text-muted-foreground">
        <span>{language.name} · Ln {cursor.line}, Col {cursor.column}</span>
        <span className={cn(bytes > maxBytes && "text-destructive")}>{bytes.toLocaleString()} / {maxBytes.toLocaleString()} bytes</span>
      </div>
    </div>
  );
}
