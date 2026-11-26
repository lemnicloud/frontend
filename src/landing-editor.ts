// The landing demo's editor. The backend sends the code in a textarea (#demo-code, see
// backend/internal/platform/demo.go); this puts CodeMirror in its place as soon as it loads.
// The textarea stays in the form, hidden, and always holds the editor's text, so Deploy keeps
// what's on screen. Only JavaScript and TypeScript are loaded, not the console's language list.
import { Compartment, EditorState } from "@codemirror/state";
import { drawSelection, EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { bracketMatching, indentOnInput } from "@codemirror/language";
import { javascript } from "@codemirror/lang-javascript";
import { codeTheme } from "@/components/code-theme";

/** JavaScript, with TypeScript and JSX turned on by the file's extension. */
export function demoLanguage(filename: string) {
  const ext = filename.toLowerCase().split(".").pop() ?? "";
  return javascript({ typescript: ["ts", "mts", "cts", "tsx"].includes(ext), jsx: ["tsx", "jsx"].includes(ext) });
}

const isDark = () => document.documentElement.classList.contains("dark");

export function mountDemoEditor() {
  const textarea = document.getElementById("demo-code");
  const form = document.getElementById("demo");
  if (!(textarea instanceof HTMLTextAreaElement) || !(form instanceof HTMLFormElement) || textarea.dataset.editor) return;
  textarea.dataset.editor = "on";

  // Whatever was typed before the editor loaded is kept, and so are the focus and selection.
  const focused = document.activeElement === textarea;
  const cursor = document.getElementById("demo-cursor");
  const showCursor = (state: EditorState) => {
    if (!cursor) return;
    const head = state.selection.main.head;
    const line = state.doc.lineAt(head);
    cursor.textContent = `Ln ${line.number}, Col ${head - line.from + 1}`;
  };
  const theme = new Compartment();
  const view = new EditorView({
    state: EditorState.create({
      doc: textarea.value,
      selection: { anchor: textarea.selectionStart, head: textarea.selectionEnd },
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        history(),
        drawSelection(),
        indentOnInput(),
        bracketMatching(),
        highlightActiveLine(),
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        demoLanguage(textarea.dataset.filename ?? ""),
        theme.of(codeTheme(isDark())),
        EditorView.contentAttributes.of({ "aria-label": textarea.getAttribute("aria-label") ?? "Code" }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) textarea.value = update.state.doc.toString();
          if (update.docChanged || update.selectionSet) showCursor(update.state);
        }),
      ],
    }),
  });
  textarea.after(view.dom);
  textarea.hidden = true;
  // CodeMirror has its own line numbers now.
  textarea.parentElement?.querySelector(".demo-gutter")?.remove();
  showCursor(view.state);
  if (focused) view.focus();

  // The theme button switches the class on <html>; CodeMirror's own defaults follow it.
  new MutationObserver(() => view.dispatch({ effects: theme.reconfigure(codeTheme(isDark())) })).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
}
