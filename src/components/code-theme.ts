import { EditorView } from "@codemirror/view";
import type { Extension } from "@codemirror/state";
import { foldGutter, HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";

/** VS Code's Light+ and Dark+ syntax colors on the console's own surface, cursor and
 * selection. Every color is a CSS variable from theme.css, so the editor follows the
 * console's light and dark mode on its own. */
const highlight = HighlightStyle.define([
  { tag: [t.comment, t.lineComment, t.blockComment, t.docComment], color: "var(--code-comment)" },
  { tag: [t.keyword, t.modifier, t.definitionKeyword, t.moduleKeyword, t.operatorKeyword, t.meta, t.processingInstruction], color: "var(--code-keyword)" },
  { tag: t.controlKeyword, color: "var(--code-control)" },
  { tag: [t.string, t.special(t.string), t.character, t.docString, t.attributeValue], color: "var(--code-string)" },
  { tag: t.escape, color: "var(--code-escape)" },
  { tag: t.regexp, color: "var(--code-regexp)" },
  { tag: [t.number, t.integer, t.float, t.unit], color: "var(--code-number)" },
  { tag: [t.bool, t.null, t.atom, t.self, t.constant(t.variableName), t.standard(t.variableName)], color: "var(--code-keyword)" },
  { tag: [t.typeName, t.className, t.namespace, t.standard(t.typeName)], color: "var(--code-type)" },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.macroName], color: "var(--code-function)" },
  { tag: [t.variableName, t.definition(t.variableName), t.labelName, t.special(t.variableName)], color: "var(--code-variable)" },
  { tag: [t.propertyName, t.definition(t.propertyName)], color: "var(--code-property)" },
  { tag: t.tagName, color: "var(--code-tag)" },
  { tag: t.attributeName, color: "var(--code-attribute)" },
  { tag: t.heading, color: "var(--code-tag)", fontWeight: "600" },
  { tag: t.strong, fontWeight: "600" },
  { tag: t.emphasis, fontStyle: "italic" },
  { tag: t.strikethrough, textDecoration: "line-through" },
  { tag: [t.link, t.url], color: "var(--code-property)", textDecoration: "underline" },
  { tag: t.inserted, color: "var(--code-string)" },
  { tag: t.deleted, color: "var(--code-invalid)" },
  { tag: t.invalid, color: "var(--code-invalid)" },
]);

const chevron = (open: boolean) => {
  const marker = document.createElement("span");
  marker.className = open ? "cm-foldMarker" : "cm-foldMarker cm-foldMarker-folded";
  marker.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  return marker;
};

const surface = EditorView.theme({
  "&": {
    color: "var(--code-text)",
    backgroundColor: "var(--background)",
    fontSize: "0.875rem",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    fontFamily: "var(--font-mono)",
    lineHeight: "1.6",
    scrollbarWidth: "thin",
    scrollbarColor: "var(--border) transparent",
  },
  ".cm-content": { padding: "8px 0", caretColor: "var(--ring)" },
  ".cm-line": { padding: "0 16px 0 8px" },
  ".cm-cursor, .cm-dropCursor": { borderLeft: "2px solid var(--ring)" },
  ".cm-selectionBackground": { background: "var(--code-selection-inactive)" },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-content ::selection": {
    background: "var(--code-selection)",
  },
  ".cm-activeLine": { backgroundColor: "var(--code-active-line)" },
  ".cm-selectionMatch": { backgroundColor: "var(--code-selection-match)" },
  "&.cm-focused .cm-matchingBracket": {
    backgroundColor: "var(--code-bracket)",
    outline: "1px solid var(--code-bracket-border)",
  },
  "&.cm-focused .cm-nonmatchingBracket": { backgroundColor: "transparent", color: "var(--code-invalid)" },
  ".cm-searchMatch": { backgroundColor: "var(--code-find-match)" },
  ".cm-searchMatch.cm-searchMatch-selected": {
    backgroundColor: "var(--code-find-current)",
    outline: "1px solid var(--code-find-current-border)",
  },

  ".cm-gutters": {
    backgroundColor: "var(--background)",
    color: "var(--code-line-number)",
    border: "none",
  },
  ".cm-lineNumbers .cm-gutterElement": { padding: "0 8px 0 16px", minWidth: "40px" },
  ".cm-activeLineGutter": { backgroundColor: "transparent", color: "var(--code-line-number-active)" },
  ".cm-foldGutter .cm-gutterElement": { display: "flex", alignItems: "center", justifyContent: "center", width: "16px", cursor: "pointer" },
  ".cm-foldMarker": {
    display: "flex",
    color: "var(--muted-foreground)",
    opacity: "0",
    transition: "opacity 150ms",
  },
  ".cm-gutters:hover .cm-foldMarker, .cm-foldMarker-folded": { opacity: "1" },
  ".cm-foldMarker-folded svg": { transform: "rotate(-90deg)" },
  ".cm-foldPlaceholder": {
    margin: "0 4px",
    padding: "0 6px",
    border: "none",
    borderRadius: "0",
    backgroundColor: "var(--muted)",
    color: "var(--muted-foreground)",
  },

  ".cm-tooltip": {
    border: "1px solid var(--border)",
    borderRadius: "0",
    backgroundColor: "var(--popover)",
    color: "var(--popover-foreground)",
    boxShadow: "0 4px 12px rgb(0 0 0 / 0.08)",
  },
  ".cm-tooltip.cm-tooltip-autocomplete > ul": { fontFamily: "var(--font-mono)", padding: "4px" },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li": { padding: "2px 8px" },
  ".cm-tooltip-autocomplete ul li[aria-selected]": {
    backgroundColor: "var(--accent)",
    color: "var(--accent-foreground)",
  },
  ".cm-completionMatchedText": { textDecoration: "none", fontWeight: "600", color: "var(--primary)" },

  ".cm-panels": {
    backgroundColor: "var(--muted)",
    color: "var(--foreground)",
    fontFamily: "var(--font-sans)",
  },
  ".cm-panels.cm-panels-top": { borderBottom: "1px solid var(--border)" },
  ".cm-panels.cm-panels-bottom": { borderTop: "1px solid var(--border)" },
  ".cm-panel.cm-search": {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "6px",
    padding: "8px 36px 8px 8px",
    fontSize: "0.75rem",
  },
  ".cm-panel.cm-search br": { display: "none" },
  ".cm-panel.cm-search label": { display: "inline-flex", alignItems: "center", gap: "4px", margin: "0 4px", fontSize: "0.75rem", color: "var(--muted-foreground)" },
  ".cm-panel.cm-search input[type=checkbox]": { margin: "0", accentColor: "var(--primary)" },
  ".cm-textfield": {
    height: "28px",
    margin: "0",
    padding: "0 8px",
    border: "1px solid var(--input)",
    borderRadius: "0",
    backgroundColor: "var(--background)",
    color: "var(--foreground)",
    fontFamily: "var(--font-mono)",
    fontSize: "0.75rem",
    outline: "none",
  },
  ".cm-textfield:focus": {
    borderColor: "var(--ring)",
    boxShadow: "0 0 0 3px color-mix(in oklab, var(--ring) 50%, transparent)",
  },
  ".cm-button": {
    height: "28px",
    margin: "0",
    padding: "0 10px",
    border: "1px solid var(--input)",
    borderRadius: "0",
    backgroundColor: "var(--background)",
    backgroundImage: "none",
    color: "var(--foreground)",
    fontSize: "0.75rem",
    textTransform: "none",
    cursor: "pointer",
  },
  ".cm-button:hover": { backgroundColor: "var(--accent)" },
  ".cm-button:active": { backgroundColor: "var(--accent)", backgroundImage: "none" },
  ".cm-panel.cm-search [name=close]": {
    top: "50%",
    right: "8px",
    transform: "translateY(-50%)",
    width: "24px",
    height: "24px",
    padding: "0",
    color: "var(--muted-foreground)",
    fontSize: "1.125rem",
    lineHeight: "1",
    cursor: "pointer",
  },
  ".cm-panel.cm-search [name=close]:hover": { color: "var(--foreground)", backgroundColor: "var(--accent)" },

  // The unified diff, in VS Code's diff colors.
  "&.cm-merge-b .cm-changedLine": { backgroundColor: "var(--code-diff-inserted-line)" },
  "&.cm-merge-b .cm-changedText": { background: "var(--code-diff-inserted-text)" },
  ".cm-deletedChunk": { backgroundColor: "var(--code-diff-removed-line)", paddingLeft: "8px" },
  ".cm-deletedChunk .cm-deletedText, &.cm-merge-b .cm-deletedText": { background: "var(--code-diff-removed-text)" },
  ".cm-changeGutter": { width: "3px", paddingLeft: "0" },
  "&.cm-merge-b .cm-changedLineGutter": { background: "var(--code-diff-inserted-gutter)" },
  ".cm-deletedLineGutter": { background: "var(--code-diff-removed-gutter)" },
  ".cm-collapsedLines": {
    padding: "4px 16px",
    background: "var(--muted)",
    color: "var(--muted-foreground)",
    fontFamily: "var(--font-sans)",
    fontSize: "0.75rem",
  },
  ".cm-collapsedLines:hover": { color: "var(--foreground)" },
  ".cm-collapsedLines:before, .cm-collapsedLines:after": { content: "none" },
});

/** The editor's look. Pass `dark` so CodeMirror's own defaults, which this theme does
 * not override, pick their dark variants. */
export function codeTheme(dark: boolean): Extension {
  return [
    surface,
    dark ? EditorView.darkTheme.of(true) : [],
    syntaxHighlighting(highlight),
    foldGutter({ markerDOM: chevron }),
  ];
}
