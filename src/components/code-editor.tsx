import { useEffect, useMemo, useRef, useState } from "react";
import Editor, { type OnMount } from "@monaco-editor/react";
import { GitCompareArrows, Maximize2, Minimize2, Rocket, Save } from "lucide-react";
import { languageFor, monaco } from "@/components/monaco/setup";
import { baseOptions, useMonacoTheme } from "@/components/monaco/monaco-theme";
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

/** A controlled single-file editor. Monaco loads with this chunk; each language's
 * tokenizer is fetched only once a filename picks it. */
export default function CodeEditor({ id, label, filename, value, onChange, height = "24rem", maxBytes = 512000, allowFullscreen = true, dirty, valid = true, saving, onSave, onDeploy, onDiff, diffDisabled }: CodeEditorProps) {
  const theme = useMonacoTheme();
  const language = useMemo(() => languageFor(filename), [filename]);
  const [fullscreen, setFullscreen] = useState(false);
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const bytes = useMemo(() => new TextEncoder().encode(value).length, [value]);
  const actions = useRef({ onSave, onDeploy, dirty, valid, saving });
  actions.current = { onSave, onDeploy, dirty, valid, saving };
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);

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

  // automaticLayout follows the container, but nudge it once the fullscreen frame settles.
  useEffect(() => {
    const frame = requestAnimationFrame(() => editorRef.current?.layout());
    return () => cancelAnimationFrame(frame);
  }, [fullscreen]);

  const mount: OnMount = (editor) => {
    editorRef.current = editor;
    const { KeyMod, KeyCode } = monaco;
    // Actions, unlike addCommand, stay bound to this editor when several are mounted.
    editor.addAction({
      id: "angelcloud.save",
      label: "Save",
      keybindings: [KeyMod.CtrlCmd | KeyCode.KeyS],
      run: () => {
        const a = actions.current;
        if (a.onSave && a.dirty && a.valid && !a.saving) a.onSave();
      },
    });
    editor.addAction({
      id: "angelcloud.deploy",
      label: "Save and deploy",
      keybindings: [KeyMod.CtrlCmd | KeyCode.Enter],
      run: (ed) => {
        const a = actions.current;
        if (!a.onDeploy) return ed.trigger("keyboard", "editor.action.insertLineAfter", null);
        if (a.valid && !a.saving) a.onDeploy();
      },
    });
    editor.onDidChangeCursorPosition(({ position }) => setCursor({ line: position.lineNumber, column: position.column }));
  };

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
      <div className={cn("relative", fullscreen && "min-h-0 flex-1")} style={fullscreen ? undefined : { height }}>
        <Editor
          height="100%"
          value={value}
          language={language.id}
          theme={theme}
          onChange={(next) => onChange(next ?? "")}
          onMount={mount}
          loading={null}
          options={{ ...baseOptions, ariaLabel: label, tabSize: 2, fixedOverflowWidgets: true, contextmenu: true, renderWhitespace: "selection" }}
        />
      </div>
      <div className="flex shrink-0 items-center justify-between gap-4 border-t border-input bg-muted/40 px-3 py-1.5 font-mono text-[11px] text-muted-foreground">
        <span>{language.name} · Ln {cursor.line}, Col {cursor.column}</span>
        <span className={cn(bytes > maxBytes && "text-destructive")}>{bytes.toLocaleString()} / {maxBytes.toLocaleString()} bytes</span>
      </div>
    </div>
  );
}
