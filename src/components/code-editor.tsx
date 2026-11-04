import { useEffect, useMemo, useState } from "react";
import CodeMirror, { EditorView, type Extension } from "@uiw/react-codemirror";
import { LanguageDescription } from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import { useTheme } from "next-themes";

export interface CodeEditorProps {
  id: string;
  label: string;
  filename: string;
  value: string;
  onChange: (value: string) => void;
  height?: string;
}

/** A controlled single-file editor. Language packages are loaded only after the filename
 * identifies one, keeping the service forms lighter than an eager all-language bundle. */
export default function CodeEditor({ id, label, filename, value, onChange, height = "24rem" }: CodeEditorProps) {
  const { resolvedTheme } = useTheme();
  const [language, setLanguage] = useState<Extension | null>(null);
  const [languageName, setLanguageName] = useState("Plain text");

  useEffect(() => {
    let current = true;
    const description = LanguageDescription.matchFilename(languages, filename.trim().toLowerCase());
    setLanguage(null);
    setLanguageName(description?.name ?? "Plain text");
    if (description) {
      void description.load().then((support) => {
        if (current) setLanguage(() => support);
      }).catch(() => {
        if (current) setLanguageName("Plain text");
      });
    }
    return () => {
      current = false;
    };
  }, [filename]);

  const extensions = useMemo(
    () => [EditorView.contentAttributes.of({ "aria-label": label }), ...(language ? [language] : [])],
    [label, language],
  );

  return (
    <div id={id} className="code-editor">
      <CodeMirror
        value={value}
        height={height}
        theme={resolvedTheme === "dark" ? "dark" : "light"}
        extensions={extensions}
        onChange={onChange}
        basicSetup={{
          lineNumbers: true,
          highlightActiveLineGutter: true,
          foldGutter: true,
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
      <div className="flex items-center justify-between gap-4 border-t border-input bg-muted/40 px-3 py-1.5 font-mono text-[11px] text-muted-foreground">
        <span>{languageName}</span>
        <span>{value.length.toLocaleString()} characters</span>
      </div>
    </div>
  );
}
