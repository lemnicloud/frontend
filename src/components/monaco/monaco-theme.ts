import { useSyncExternalStore } from "react";
import type { editor } from "monaco-editor/editor/editor.api";
import { monaco } from "@/components/monaco/setup";

// Syntax colors follow the service shell's palette in dark mode, with deeper versions of
// the same hues for the white background.
const syntax = {
  dark: { comment: "6e6690", keyword: "c39cff", string: "7fdcae", number: "f2cf87", type: "5fe0cf", tag: "ff7a93", attribute: "f2cf87", constant: "8ea6ff", regexp: "ff9db0", delimiter: "a9a2c0" },
  light: { comment: "8a84a0", keyword: "7a3fd1", string: "1d7a52", number: "9a5b00", type: "0d7c74", tag: "c2365a", attribute: "9a5b00", constant: "3650c4", regexp: "b8325a", delimiter: "6b6680" },
};

function rules(mode: "light" | "dark", foreground: string): editor.ITokenThemeRule[] {
  const c = syntax[mode];
  return [
    { token: "", foreground: foreground.slice(1, 7) },
    { token: "comment", foreground: c.comment, fontStyle: "italic" },
    { token: "keyword", foreground: c.keyword },
    { token: "storage", foreground: c.keyword },
    { token: "string", foreground: c.string },
    { token: "string.escape", foreground: c.type },
    { token: "string.key", foreground: c.constant },
    { token: "string.link", foreground: c.type },
    { token: "number", foreground: c.number },
    { token: "type", foreground: c.type },
    { token: "key", foreground: c.constant },
    { token: "attribute.name", foreground: c.attribute },
    { token: "attribute.value", foreground: c.string },
    { token: "tag", foreground: c.tag },
    { token: "metatag", foreground: c.tag },
    { token: "annotation", foreground: c.type },
    { token: "constant", foreground: c.constant },
    { token: "predefined", foreground: c.constant },
    { token: "variable", foreground: c.constant },
    { token: "variable.predefined", foreground: c.constant },
    { token: "regexp", foreground: c.regexp },
    { token: "delimiter", foreground: c.delimiter },
    { token: "operator", foreground: c.delimiter },
    { token: "strong", fontStyle: "bold" },
    { token: "emphasis", fontStyle: "italic" },
    { token: "invalid", foreground: c.tag },
  ];
}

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

function defineTheme(mode: Mode) {
  const probe = document.createElement("span");
  probe.style.display = "none";
  document.body.append(probe);
  const v = (name: string) => cssVar(probe, `--${name}`);
  const background = v("background");
  const foreground = v("foreground");
  const muted = v("muted");
  const mutedForeground = v("muted-foreground");
  const popover = v("popover");
  const popoverForeground = v("popover-foreground");
  const accent = v("accent");
  const accentForeground = v("accent-foreground");
  const primary = v("primary");
  const ring = v("ring");
  const border = v("border");
  const input = v("input");
  const success = v("success");
  const destructive = v("destructive");
  probe.remove();
  const dark = mode === "dark";
  const none = "#00000000";

  monaco.editor.defineTheme(`angelcloud-${mode}`, {
    base: dark ? "vs-dark" : "vs",
    // Not inherited: the built-in themes carry per-language overrides (JSON keys, YAML
    // keys, flow keywords) that would win over this palette.
    inherit: false,
    rules: rules(mode, foreground),
    colors: {
      "editor.background": background,
      "editor.foreground": foreground,
      "editorGutter.background": background,
      "editorLineNumber.foreground": alpha(mutedForeground, 0.7),
      "editorLineNumber.activeForeground": foreground,
      "editorCursor.foreground": ring,
      "editor.selectionBackground": alpha(primary, dark ? 0.38 : 0.22),
      "editor.inactiveSelectionBackground": alpha(primary, dark ? 0.22 : 0.12),
      "editor.selectionHighlightBackground": alpha(primary, dark ? 0.16 : 0.1),
      "editor.findMatchBackground": alpha(ring, dark ? 0.45 : 0.4),
      "editor.findMatchHighlightBackground": alpha(ring, 0.2),
      "editor.findRangeHighlightBackground": alpha(primary, 0.08),
      "editor.lineHighlightBackground": dark ? alpha(muted, 0.55) : muted,
      "editor.lineHighlightBorder": none,
      "editor.foldBackground": alpha(primary, 0.08),
      "editorIndentGuide.background1": border,
      "editorIndentGuide.activeBackground1": input,
      "editorWhitespace.foreground": alpha(mutedForeground, 0.35),
      // Standalone Monaco keeps bracket-pair colors on despite the editor option, so the
      // pool is painted in the delimiter color: brackets read as plain punctuation.
      ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`editorBracketHighlight.foreground${n}`, `#${syntax[mode].delimiter}`])),
      "editorBracketHighlight.unexpectedBracket.foreground": `#${syntax[mode].tag}`,
      "editorBracketMatch.background": alpha(ring, 0.15),
      "editorBracketMatch.border": alpha(ring, 0.6),
      "editorGutter.foldingControlForeground": mutedForeground,
      "editorLink.activeForeground": ring,
      "editorOverviewRuler.border": none,
      "editorWidget.background": popover,
      "editorWidget.foreground": popoverForeground,
      "editorWidget.border": border,
      "editorWidget.resizeBorder": ring,
      "editorHoverWidget.background": popover,
      "editorHoverWidget.foreground": popoverForeground,
      "editorHoverWidget.border": border,
      "widget.shadow": dark ? "#00000066" : "#0000001f",
      "widget.border": border,
      "input.background": background,
      "input.foreground": foreground,
      "input.border": input,
      "input.placeholderForeground": mutedForeground,
      "inputOption.activeBorder": ring,
      "inputOption.activeBackground": alpha(ring, 0.2),
      "inputOption.activeForeground": foreground,
      "focusBorder": ring,
      "toolbar.hoverBackground": accent,
      "icon.foreground": mutedForeground,
      "scrollbar.shadow": none,
      "scrollbarSlider.background": alpha(mutedForeground, 0.2),
      "scrollbarSlider.hoverBackground": alpha(mutedForeground, 0.35),
      "scrollbarSlider.activeBackground": alpha(mutedForeground, 0.5),
      "menu.background": popover,
      "menu.foreground": popoverForeground,
      "menu.border": border,
      "menu.selectionBackground": accent,
      "menu.selectionForeground": accentForeground,
      "menu.separatorBackground": border,
      "list.hoverBackground": accent,
      "diffEditor.insertedTextBackground": alpha(success, dark ? 0.28 : 0.22),
      "diffEditor.insertedLineBackground": alpha(success, dark ? 0.12 : 0.1),
      "diffEditor.removedTextBackground": alpha(destructive, dark ? 0.28 : 0.2),
      "diffEditor.removedLineBackground": alpha(destructive, dark ? 0.12 : 0.08),
      "diffEditorGutter.insertedLineBackground": alpha(success, 0.2),
      "diffEditorGutter.removedLineBackground": alpha(destructive, 0.18),
      "diffEditor.unchangedRegionBackground": muted,
      "diffEditor.unchangedRegionForeground": mutedForeground,
      "diffEditor.unchangedCodeBackground": none,
      "diffEditor.border": border,
      "diffEditor.diagonalFill": alpha(border, 0.5),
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

/** Options the editor and the diff share. Highlighting only: no suggestions or hints. */
export const baseOptions: editor.IEditorOptions = {
  fontFamily: '"Geist Mono", monospace',
  fontSize: 14,
  lineHeight: 1.6,
  fontLigatures: false,
  minimap: { enabled: false },
  lineNumbers: "on",
  folding: true,
  showFoldingControls: "mouseover",
  bracketPairColorization: { enabled: false },
  guides: { indentation: true, bracketPairs: false },
  renderLineHighlight: "line",
  scrollBeyondLastLine: false,
  scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10, useShadows: false, alwaysConsumeMouseWheel: false },
  smoothScrolling: true,
  padding: { top: 8, bottom: 8 },
  stickyScroll: { enabled: false },
  overviewRulerBorder: false,
  overviewRulerLanes: 0,
  hideCursorInOverviewRuler: true,
  roundedSelection: false,
  automaticLayout: true,
  quickSuggestions: false,
  suggestOnTriggerCharacters: false,
  parameterHints: { enabled: false },
  links: false,
  colorDecorators: false,
};
