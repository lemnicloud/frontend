import { useSyncExternalStore } from "react";
import type { editor } from "monaco-editor/editor/editor.api";
import { monaco } from "@/components/monaco/setup";

let canvas: CanvasRenderingContext2D | null = null;

/** Resolves a theme variable (oklch in theme.css) to #rrggbb[aa], which Monaco needs. */
function cssVar(probe: HTMLElement, name: string) {
  probe.style.color = `var(${name})`;
  const value = getComputedStyle(probe).color;
  canvas ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!canvas) return "#000000";
  canvas.clearRect(0, 0, 1, 1);
  canvas.fillStyle = "#000";
  canvas.fillStyle = value;
  canvas.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
  const hex = (n: number) => n.toString(16).padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(b)}${a === 255 ? "" : hex(a)}`;
}

function alpha(color: string, amount: number) {
  return color.slice(0, 7) + Math.round(amount * 255).toString(16).padStart(2, "0");
}

type Mode = "light" | "dark";

function currentMode(): Mode {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

/** VS Code's Light+/Dark+ look, sitting on the console background with the console's
 * cursor and selection colors. Everything else (syntax, widgets, menus, diff) is Monaco's. */
function defineTheme(mode: Mode) {
  const probe = document.createElement("span");
  probe.style.display = "none";
  document.body.append(probe);
  const background = cssVar(probe, "--background");
  const primary = cssVar(probe, "--primary");
  const ring = cssVar(probe, "--ring");
  probe.remove();
  const dark = mode === "dark";

  monaco.editor.defineTheme(`angelcloud-${mode}`, {
    base: dark ? "vs-dark" : "vs",
    inherit: true,
    rules: [],
    colors: {
      "editor.background": background,
      "editorGutter.background": background,
      "editorCursor.foreground": ring,
      "editor.selectionBackground": alpha(primary, dark ? 0.38 : 0.22),
      "editor.inactiveSelectionBackground": alpha(primary, dark ? 0.22 : 0.12),
    },
  });
  return `angelcloud-${mode}`;
}

// The theme follows the `dark` class next-themes puts on <html> and is rebuilt from the
// live CSS variables whenever that class changes.
let themeName = defineTheme(currentMode());
monaco.editor.setTheme(themeName);
const listeners = new Set<() => void>();
new MutationObserver(() => {
  const name = `angelcloud-${currentMode()}`;
  if (name === themeName) return;
  themeName = defineTheme(currentMode());
  monaco.editor.setTheme(themeName);
  listeners.forEach((listener) => listener());
}).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

export function useMonacoTheme() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => themeName,
  );
}

/** Options the editor and the diff share. VS Code defaults, except no minimap and no
 * suggestions or hints, since the editor is highlighting only. */
export const baseOptions: editor.IEditorOptions = {
  fontFamily: '"Geist Mono", monospace',
  fontSize: 14,
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  scrollbar: { alwaysConsumeMouseWheel: false },
  padding: { top: 8, bottom: 8 },
  stickyScroll: { enabled: false },
  automaticLayout: true,
  quickSuggestions: false,
  suggestOnTriggerCharacters: false,
  parameterHints: { enabled: false },
  // The context menu renders in a shadow root by default, where the bundled menu CSS
  // never reaches, so it showed up unstyled. Keep it in the page instead.
  useShadowDOM: false,
};
