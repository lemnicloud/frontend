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

export interface DemoRoute {
  method: string;
  path: string;
}

// The same expression as the backend's demoRouteRe (internal/platform/demo.go), which renders
// the Routes panel before the editor loads.
const routePattern = /\.(get|post|put|patch|delete|all)\(\s*["'`]([^"'`\n]{1,80})["'`]/g;

/** The first eight routes the code declares, such as `.get("/")`, in order. */
export function demoRoutes(code: string): DemoRoute[] {
  const out: DemoRoute[] = [];
  for (const m of code.matchAll(routePattern)) {
    const method = m[1].toUpperCase();
    out.push({ method: method === "ALL" ? "ANY" : method, path: m[2] });
    if (out.length === 8) break;
  }
  return out;
}

/** Redraws the Routes panel with the markup the server writes. */
function showRoutes(list: HTMLElement, routes: DemoRoute[]) {
  const items = routes.map((r) => {
    const li = document.createElement("li");
    li.className = "flex min-w-0 gap-3";
    const method = document.createElement("span");
    method.className = `demo-method demo-method-${r.method} w-12 shrink-0`;
    method.textContent = r.method;
    const path = document.createElement("span");
    path.className = "truncate text-foreground";
    path.textContent = r.path;
    li.append(method, path);
    return li;
  });
  if (!items.length) {
    const li = document.createElement("li");
    li.className = "text-muted-foreground";
    li.textContent = "No routes yet";
    items.push(li);
  }
  list.replaceChildren(...items);
}

export function mountDemoEditor() {
  const textarea = document.getElementById("demo-code");
  const form = document.getElementById("demo");
  if (!(textarea instanceof HTMLTextAreaElement) || !(form instanceof HTMLFormElement) || textarea.dataset.editor) return;
  textarea.dataset.editor = "on";

  // Whatever was typed before the editor loaded is kept, and so are the focus and selection.
  const focused = document.activeElement === textarea;
  const cursor = document.getElementById("demo-cursor");
  const routeList = document.getElementById("demo-routes");
  let routeTimer: ReturnType<typeof setTimeout> | undefined;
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
          if (update.docChanged) {
            textarea.value = update.state.doc.toString();
            if (routeList) {
              clearTimeout(routeTimer);
              routeTimer = setTimeout(() => showRoutes(routeList, demoRoutes(textarea.value)), 150);
            }
          }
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
