import { useEffect, useMemo, useRef } from "react";
import { DiffEditor, type DiffOnMount } from "@monaco-editor/react";
import { languageFor } from "@/components/monaco/setup";
import { baseOptions, useMonacoTheme } from "@/components/monaco/monaco-theme";

export interface CodeDiffProps {
  filename: string;
  original: string;
  value: string;
}

/** A read-only, single-column comparison with unchanged stretches folded away. */
export default function CodeDiff({ filename, original, value }: CodeDiffProps) {
  const theme = useMonacoTheme();
  const language = useMemo(() => languageFor(filename), [filename]);
  const diffRef = useRef<Parameters<DiffOnMount>[0] | null>(null);

  // @monaco-editor/react disposes the models before detaching them, which makes Monaco
  // throw on unmount. Keep the models and release them here in the right order instead.
  useEffect(() => () => {
    const diff = diffRef.current;
    const models = diff?.getModel();
    diff?.setModel(null);
    models?.original.dispose();
    models?.modified.dispose();
  }, []);

  return (
    <div className="code-diff" style={{ height: "calc(90vh - 7rem)" }}>
      <DiffEditor
        height="100%"
        original={original}
        modified={value}
        language={language.id}
        theme={theme}
        loading={null}
        keepCurrentOriginalModel
        keepCurrentModifiedModel
        onMount={(diff) => { diffRef.current = diff; }}
        options={{
          ...baseOptions,
          readOnly: true,
          originalEditable: false,
          domReadOnly: true,
          renderSideBySide: false,
          useInlineViewWhenSpaceIsLimited: false,
          renderOverviewRuler: false,
          ignoreTrimWhitespace: false,
          renderLineHighlight: "none",
          hideUnchangedRegions: { enabled: true, contextLineCount: 3, minimumLineCount: 6, revealLineCount: 20 },
          originalAriaLabel: `Deployed ${filename}`,
          modifiedAriaLabel: `Changes to ${filename}`,
          // The dialog is transformed, which breaks position: fixed widgets.
          fixedOverflowWidgets: false,
        }}
      />
    </div>
  );
}
