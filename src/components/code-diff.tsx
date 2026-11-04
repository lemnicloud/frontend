import { useMemo } from "react";
import CodeMirror, { EditorView } from "@uiw/react-codemirror";
import { unifiedMergeView } from "@codemirror/merge";
import { useTheme } from "next-themes";
import { useCodeLanguage } from "@/components/code-language";

export interface CodeDiffProps {
  filename: string;
  original: string;
  value: string;
}

export default function CodeDiff({ filename, original, value }: CodeDiffProps) {
  const { resolvedTheme } = useTheme();
  const language = useCodeLanguage(filename);
  const extensions = useMemo(() => [
    unifiedMergeView({ original, highlightChanges: true, gutter: true, allowInlineDiffs: true, mergeControls: false, collapseUnchanged: { margin: 3, minSize: 6 } }),
    EditorView.contentAttributes.of({ "aria-label": `Changes to ${filename}` }),
    ...(language.extension ? [language.extension] : []),
  ], [filename, original, language.extension]);

  return (
    <CodeMirror
      value={value}
      height="calc(90vh - 7rem)"
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      extensions={extensions}
      readOnly
      editable={false}
      basicSetup={{ lineNumbers: true, foldGutter: true, highlightActiveLine: false, highlightActiveLineGutter: false, searchKeymap: true }}
    />
  );
}
